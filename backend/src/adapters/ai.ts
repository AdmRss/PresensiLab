import { z } from 'zod';

// Leave analysis (LEA-002, BR-012, D-028). Supporting information only: the result never
// changes a leave decision. The gateway advertises OpenAI-compatible endpoints
// (`GET /models` verified; `POST /chat/completions` not yet answered successfully, so this
// integration stays unverified until it is). Only the reason text is sent, never a name or NIM.

export const LEAVE_CATEGORIES = ['sakit', 'keluarga', 'akademik', 'transportasi', 'lainnya'] as const;
export const LEAVE_SENTIMENTS = ['positif', 'netral', 'negatif'] as const;
export type LeaveAnalysis = { category: (typeof LEAVE_CATEGORIES)[number]; sentiment: (typeof LEAVE_SENTIMENTS)[number] };

export interface LeaveAnalyzer {
  readonly model: string;
  analyze(reason: string): Promise<LeaveAnalysis>;
}

export type AnalyzerFailure = 'TIMEOUT' | 'UNAVAILABLE' | 'BAD_OUTPUT';
export class AnalyzerError extends Error {
  constructor(readonly code: AnalyzerFailure) {
    super(`AI analysis failed: ${code}`);
    this.name = 'AnalyzerError';
  }
}

export const analysisSchema = z.strictObject({ category: z.enum(LEAVE_CATEGORIES), sentiment: z.enum(LEAVE_SENTIMENTS) });

const SYSTEM_PROMPT = `Kamu mengklasifikasikan alasan izin praktikum mahasiswa.
Balas HANYA dengan satu objek JSON: {"category": <kategori>, "sentiment": <sentimen>}.
category salah satu dari: ${LEAVE_CATEGORIES.join(', ')}.
sentiment salah satu dari: ${LEAVE_SENTIMENTS.join(', ')} (nada tulisan alasan).
Jangan menambahkan teks lain.`;

// Parses a chat-completions reply into a validated analysis, or throws BAD_OUTPUT.
export function parseCompletion(body: unknown): LeaveAnalysis {
  const content = (body as { choices?: { message?: { content?: unknown } }[] })?.choices?.[0]?.message?.content;
  if (typeof content !== 'string') throw new AnalyzerError('BAD_OUTPUT');
  let parsed: unknown;
  try {
    parsed = JSON.parse(content.trim());
  } catch {
    throw new AnalyzerError('BAD_OUTPUT');
  }
  const result = analysisSchema.safeParse(parsed);
  if (!result.success) throw new AnalyzerError('BAD_OUTPUT');
  return result.data;
}

export const DEFAULT_AI_MODEL = 'gpt-5.4-mini'; // provisional (D-028): no model verified yet
export const AI_TIMEOUT_MS = 15_000;

export function openAiCompatibleAnalyzer(options: {
  baseUrl: string;
  apiKey: string;
  model?: string;
  timeoutMs?: number;
  fetchImpl?: typeof fetch;
}): LeaveAnalyzer {
  const model = options.model ?? DEFAULT_AI_MODEL;
  const base = options.baseUrl.replace(/\/+$/, '');
  const doFetch = options.fetchImpl ?? fetch;
  return {
    model,
    async analyze(reason) {
      let res: Response;
      try {
        res = await doFetch(`${base}/chat/completions`, {
          method: 'POST',
          headers: { authorization: `Bearer ${options.apiKey}`, 'content-type': 'application/json' },
          body: JSON.stringify({
            model,
            messages: [
              { role: 'system', content: SYSTEM_PROMPT },
              { role: 'user', content: reason },
            ],
            response_format: { type: 'json_object' },
          }),
          signal: AbortSignal.timeout(options.timeoutMs ?? AI_TIMEOUT_MS),
        });
      } catch (error) {
        const name = (error as { name?: string })?.name;
        throw new AnalyzerError(name === 'TimeoutError' || name === 'AbortError' ? 'TIMEOUT' : 'UNAVAILABLE');
      }
      if (!res.ok) throw new AnalyzerError('UNAVAILABLE');
      const body = await res.json().catch(() => null);
      return parseCompletion(body);
    },
  };
}

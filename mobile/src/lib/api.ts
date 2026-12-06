import { readEnv } from './env';
import { getFirebase } from './firebase';

// Client for the Express API (docs/API_CONTRACTS.md). Every command carries a fresh Firebase
// ID token. Only the backend's committed result counts as success; there is no optimistic
// success and no retry that could duplicate a command (commands are idempotent server-side).

export const SLOW_AFTER_MS = 5_000; // the local backend or its ngrok tunnel may be slow to answer
export const TIMEOUT_MS = 60_000;

export class ApiError extends Error {
  constructor(
    readonly code: string,
    readonly status: number,
    readonly fieldErrors?: Record<string, string[]>,
  ) {
    super(code);
    this.name = 'ApiError';
  }

  // Worth offering "Coba lagi": the request may not have reached or finished on the server.
  get retryable() {
    return this.code === 'TIMEOUT' || this.code === 'NETWORK' || this.status >= 500;
  }
}

export type CommandOptions = { onSlow?: () => void };

type Method = 'POST' | 'PATCH' | 'PUT' | 'DELETE';

export async function apiCommand<T>(
  method: Method,
  path: string,
  body: unknown,
  options: CommandOptions = {},
): Promise<T> {
  const user = getFirebase().auth.currentUser;
  if (!user) throw new ApiError('UNAUTHENTICATED', 401);
  const token = await user.getIdToken();

  const controller = new AbortController();
  const slowTimer = setTimeout(() => options.onSlow?.(), SLOW_AFTER_MS);
  const timeoutTimer = setTimeout(() => controller.abort(), TIMEOUT_MS);
  const base = readEnv().apiBaseUrl.replace(/\/+$/, '');

  try {
    const res = await fetch(`${base}/api/v1${path}`, {
      method,
      headers: {
        Authorization: `Bearer ${token}`,
        'Content-Type': 'application/json',
        // The backend is exposed through an ngrok static domain (D-027); skip its browser interstitial.
        'ngrok-skip-browser-warning': 'true',
      },
      body: JSON.stringify(body ?? {}),
      signal: controller.signal,
    });
    const json = (await res.json().catch(() => null)) as {
      data?: T;
      error?: { code?: string; fieldErrors?: Record<string, string[]> };
    } | null;
    if (!res.ok) {
      throw new ApiError(
        json?.error?.code ?? (res.status >= 500 ? 'INTERNAL' : 'UNKNOWN'),
        res.status,
        json?.error?.fieldErrors,
      );
    }
    return json?.data as T;
  } catch (error) {
    if (error instanceof ApiError) throw error;
    if (controller.signal.aborted) throw new ApiError('TIMEOUT', 0);
    throw new ApiError('NETWORK', 0);
  } finally {
    clearTimeout(slowTimer);
    clearTimeout(timeoutTimer);
  }
}

import { createHash } from 'node:crypto';

import { describe, expect, it, vi } from 'vitest';

import { AnalyzerError, openAiCompatibleAnalyzer, parseCompletion } from '../../src/adapters/ai';
import {
  callbackSignature,
  createInvoiceSignature,
  duitkuGateway,
  GatewayRejected,
  GatewayUnknown,
  statusSignature,
} from '../../src/adapters/duitku';

// Adapter parsing and signatures with fake transports (test-only; these never count as
// integration evidence for V-002/V-003).

const md5 = (s: string) => createHash('md5').update(s).digest('hex');
const sha256 = (s: string) => createHash('sha256').update(s).digest('hex');
const completion = (content: unknown) => ({ choices: [{ message: { content } }] });
const json = (status: number, body: unknown) => new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json' } });

describe('AI adapter', () => {
  it('accepts exactly the agreed labels', () => {
    expect(parseCompletion(completion('{"category":"sakit","sentiment":"negatif"}'))).toEqual({ category: 'sakit', sentiment: 'negatif' });
    expect(parseCompletion(completion(' {"category":"lainnya","sentiment":"netral"}\n'))).toEqual({ category: 'lainnya', sentiment: 'netral' });
  });

  it.each([
    ['unknown label', completion('{"category":"liburan","sentiment":"netral"}')],
    ['extra field', completion('{"category":"sakit","sentiment":"netral","decision":"approve"}')],
    ['not JSON', completion('Kategori: sakit')],
    ['no content', { choices: [] }],
    ['null body', null],
  ])('rejects %s as BAD_OUTPUT', (_name, body) => {
    expect(() => parseCompletion(body)).toThrowError(expect.objectContaining({ code: 'BAD_OUTPUT' }));
  });

  it('maps HTTP errors and timeouts to analyzer errors', async () => {
    const failing = openAiCompatibleAnalyzer({ baseUrl: 'https://ai.test/v1', apiKey: 'k', fetchImpl: vi.fn(async () => json(503, {})) });
    await expect(failing.analyze('x')).rejects.toMatchObject({ code: 'UNAVAILABLE' });

    const slow = openAiCompatibleAnalyzer({
      baseUrl: 'https://ai.test/v1',
      apiKey: 'k',
      timeoutMs: 20,
      fetchImpl: ((_url: string, init: RequestInit) =>
        new Promise((_resolve, reject) => init.signal?.addEventListener('abort', () => reject(init.signal?.reason)))) as typeof fetch,
    });
    await expect(slow.analyze('x')).rejects.toBeInstanceOf(AnalyzerError);
    await expect(slow.analyze('x')).rejects.toMatchObject({ code: 'TIMEOUT' });
  });

  it('posts to /chat/completions with the bearer key and the configured model', async () => {
    const fetchImpl = vi.fn(async () => json(200, completion('{"category":"transportasi","sentiment":"netral"}')));
    const analyzer = openAiCompatibleAnalyzer({ baseUrl: 'https://ai.test/v1/', apiKey: 'k', model: 'm-1', fetchImpl });
    await expect(analyzer.analyze('Ban motor bocor')).resolves.toEqual({ category: 'transportasi', sentiment: 'netral' });
    const [url, init] = fetchImpl.mock.calls[0] as unknown as [string, RequestInit];
    expect(url).toBe('https://ai.test/v1/chat/completions');
    expect((init.headers as Record<string, string>).authorization).toBe('Bearer k');
    expect(JSON.parse(String(init.body)).model).toBe('m-1');
  });
});

describe('Duitku adapter (D-029 formulas)', () => {
  const merchantCode = 'DXXXX';
  const apiKey = 'test-key';

  it('signature formulas match the official library', () => {
    expect(createInvoiceSignature(merchantCode, 1700000000000, apiKey)).toBe(sha256(`${merchantCode}1700000000000${apiKey}`));
    expect(statusSignature(merchantCode, 'PL1', apiKey)).toBe(md5(`${merchantCode}PL1${apiKey}`));
    expect(callbackSignature(merchantCode, '5000', 'PL1', apiKey)).toBe(md5(`${merchantCode}5000PL1${apiKey}`));
  });

  const callback = (over: Record<string, string> = {}) => ({
    merchantCode,
    amount: '5000',
    merchantOrderId: 'PL1',
    resultCode: '00',
    reference: 'REF1',
    signature: md5(`${merchantCode}5000PL1${apiKey}`),
    ...over,
  });

  it('verifies a signed callback and rejects tampering', () => {
    const gateway = duitkuGateway({ merchantCode, apiKey, fetchImpl: vi.fn() });
    expect(gateway.verifyCallback(callback())).toEqual({ orderId: 'PL1', amountIdr: 5000, resultCode: '00', reference: 'REF1' });
    expect(gateway.verifyCallback(callback({ amount: '1' }))).toBeNull();
    expect(gateway.verifyCallback(callback({ signature: 'deadbeef' }))).toBeNull();
    expect(gateway.verifyCallback(callback({ merchantCode: 'OTHER' }))).toBeNull();
    expect(gateway.verifyCallback({})).toBeNull();
  });

  it('creates an invoice with the documented headers, and classifies failures', async () => {
    const fetchImpl = vi.fn(async () =>
      json(200, { merchantCode, reference: 'REF1', paymentUrl: 'https://sandbox.duitku.com/topup/x', amount: '5000', statusCode: '00', statusMessage: 'SUCCESS' }),
    );
    const gateway = duitkuGateway({ merchantCode, apiKey, fetchImpl, now: () => 1700000000000 });
    const input = {
      orderId: 'PL1',
      amountIdr: 5000,
      productDetails: 'Denda',
      email: 'a@b.c',
      customerName: 'Nama Praktikan Yang Sangat Panjang',
      callbackUrl: 'https://x/cb',
      returnUrl: 'https://x/ret',
    };
    await expect(gateway.createCheckout(input)).resolves.toEqual({ reference: 'REF1', paymentUrl: 'https://sandbox.duitku.com/topup/x' });
    const [url, init] = fetchImpl.mock.calls[0] as unknown as [string, RequestInit];
    expect(url).toBe('https://api-sandbox.duitku.com/api/merchant/createInvoice');
    const headers = init.headers as Record<string, string>;
    expect(headers['x-duitku-signature']).toBe(sha256(`${merchantCode}1700000000000${apiKey}`));
    expect(headers['x-duitku-timestamp']).toBe('1700000000000');
    const body = JSON.parse(String(init.body));
    expect(body.paymentMethod).toBeUndefined();
    expect(body.customerVaName).toHaveLength(20);

    const rejected = duitkuGateway({ merchantCode, apiKey, fetchImpl: vi.fn(async () => json(400, { statusCode: '01', statusMessage: 'x' })) });
    await expect(rejected.createCheckout(input)).rejects.toBeInstanceOf(GatewayRejected);
    const down = duitkuGateway({ merchantCode, apiKey, fetchImpl: vi.fn(async () => json(502, {})) });
    await expect(down.createCheckout(input)).rejects.toBeInstanceOf(GatewayUnknown);
    const offline = duitkuGateway({ merchantCode, apiKey, fetchImpl: vi.fn(async () => Promise.reject(new TypeError('fetch failed'))) });
    await expect(offline.createCheckout(input)).rejects.toMatchObject({ reason: 'NETWORK' });
  });

  it('parses transaction status, including "not found" before a channel is chosen', async () => {
    const status = (res: Response) => duitkuGateway({ merchantCode, apiKey, fetchImpl: vi.fn(async () => res) }).queryStatus('PL1');
    await expect(status(json(200, { merchantOrderId: 'PL1', reference: 'R', amount: '5000', statusCode: '00' }))).resolves.toMatchObject({ kind: 'success', amountIdr: 5000 });
    await expect(status(json(200, { merchantOrderId: 'PL1', reference: 'R', amount: '5000', statusCode: '01' }))).resolves.toMatchObject({ kind: 'pending' });
    await expect(status(json(200, { merchantOrderId: 'PL1', reference: 'R', amount: '5000', statusCode: '02' }))).resolves.toMatchObject({ kind: 'failed' });
    await expect(status(new Response('{"Message":"Transaction not found."}', { status: 400 }))).resolves.toMatchObject({ kind: 'not_found' });
    await expect(status(json(200, { merchantOrderId: 'OTHER', statusCode: '00' }))).rejects.toBeInstanceOf(GatewayUnknown);
    await expect(status(json(500, {}))).rejects.toBeInstanceOf(GatewayUnknown);
  });
});

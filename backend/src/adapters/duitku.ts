import { createHash, timingSafeEqual } from 'node:crypto';

// Duitku Sandbox, POP hosted payment page (D-029). Source: Duitku's official library
// github.com/duitkupg/duitku-php (Pop.php, Config.php, Sanitizer.php) plus verified sandbox
// calls. No `paymentMethod` is sent: the customer chooses the channel on Duitku's page.
// Credentials stay server-side; nothing here logs request bodies, signatures or keys.

export const DUITKU_SANDBOX_BASE = 'https://api-sandbox.duitku.com';
export const CHECKOUT_TIMEOUT_MS = 20_000;
export const EXPIRY_MINUTES = 60; // BR-013: request 60 minutes; the provider's expiry is authoritative

// Field limits from the official library's Sanitizer.php.
export const LIMITS = { merchantOrderId: 50, productDetails: 255, customerVaName: 20, itemName: 50 } as const;

const md5 = (s: string) => createHash('md5').update(s).digest('hex');
const sha256 = (s: string) => createHash('sha256').update(s).digest('hex');

// createInvoice header signature: SHA-256(merchantCode + timestamp(ms) + apiKey).
export const createInvoiceSignature = (merchantCode: string, timestamp: number, apiKey: string) =>
  sha256(`${merchantCode}${timestamp}${apiKey}`);
// transactionStatus body signature: MD5(merchantCode + merchantOrderId + apiKey).
export const statusSignature = (merchantCode: string, orderId: string, apiKey: string) => md5(`${merchantCode}${orderId}${apiKey}`);
// Callback signature: MD5(merchantCode + amount + merchantOrderId + apiKey).
export const callbackSignature = (merchantCode: string, amount: string, orderId: string, apiKey: string) =>
  md5(`${merchantCode}${amount}${orderId}${apiKey}`);

export type CheckoutInput = {
  orderId: string;
  amountIdr: number;
  productDetails: string;
  email: string;
  customerName: string;
  callbackUrl: string;
  returnUrl: string;
};
export type CheckoutResult = { reference: string; paymentUrl: string };

// Provider status (transactionStatus): 00 success, 01 pending, anything else failed or
// expired; HTTP 400 "Transaction not found" = no channel chosen yet (D-029/D-030).
export type ProviderStatus =
  | { kind: 'success' | 'pending' | 'failed'; statusCode: string; amountIdr: number | null; reference: string | null }
  | { kind: 'not_found'; statusCode: 'NOT_FOUND' };

export type VerifiedCallback = { orderId: string; amountIdr: number; resultCode: string; reference: string | null };

// "Rejected" = the provider answered and refused; "Unknown" = timeout or network error,
// so the attempt may or may not exist (stays `creating`, A-019).
export class GatewayRejected extends Error {
  constructor(readonly statusCode: string) {
    super(`Duitku rejected the request (${statusCode})`);
    this.name = 'GatewayRejected';
  }
}
export class GatewayUnknown extends Error {
  constructor(readonly reason: 'TIMEOUT' | 'NETWORK' | 'BAD_RESPONSE') {
    super(`Duitku result unknown (${reason})`);
    this.name = 'GatewayUnknown';
  }
}

export interface PaymentGateway {
  createCheckout(input: CheckoutInput): Promise<CheckoutResult>;
  queryStatus(orderId: string): Promise<ProviderStatus>;
  // Returns null when the callback is not authentic (signature or merchant code).
  verifyCallback(fields: Record<string, unknown>): VerifiedCallback | null;
}

const safeEqual = (a: string, b: string) => {
  const x = Buffer.from(a);
  const y = Buffer.from(b);
  return x.length === y.length && timingSafeEqual(x, y);
};
const str = (v: unknown) => (typeof v === 'string' ? v : typeof v === 'number' ? String(v) : null);
const clip = (s: string, max: number) => s.slice(0, max);

export function duitkuGateway(options: {
  merchantCode: string;
  apiKey: string;
  baseUrl?: string;
  fetchImpl?: typeof fetch;
  now?: () => number;
}): PaymentGateway {
  const base = (options.baseUrl ?? DUITKU_SANDBOX_BASE).replace(/\/+$/, '');
  const doFetch = options.fetchImpl ?? fetch;
  const now = options.now ?? Date.now;
  const { merchantCode, apiKey } = options;

  async function post(path: string, body: unknown, headers: Record<string, string> = {}) {
    try {
      return await doFetch(`${base}${path}`, {
        method: 'POST',
        headers: { 'content-type': 'application/json', ...headers },
        body: JSON.stringify(body),
        signal: AbortSignal.timeout(CHECKOUT_TIMEOUT_MS),
      });
    } catch (error) {
      const name = (error as { name?: string })?.name;
      throw new GatewayUnknown(name === 'TimeoutError' || name === 'AbortError' ? 'TIMEOUT' : 'NETWORK');
    }
  }

  return {
    async createCheckout(input) {
      const timestamp = now();
      const res = await post(
        '/api/merchant/createInvoice',
        {
          paymentAmount: input.amountIdr,
          merchantOrderId: clip(input.orderId, LIMITS.merchantOrderId),
          productDetails: clip(input.productDetails, LIMITS.productDetails),
          email: input.email,
          customerVaName: clip(input.customerName, LIMITS.customerVaName),
          itemDetails: [{ name: clip(input.productDetails, LIMITS.itemName), price: input.amountIdr, quantity: 1 }],
          callbackUrl: input.callbackUrl,
          returnUrl: input.returnUrl,
          expiryPeriod: EXPIRY_MINUTES,
        },
        {
          'x-duitku-signature': createInvoiceSignature(merchantCode, timestamp, apiKey),
          'x-duitku-timestamp': String(timestamp),
          'x-duitku-merchantcode': merchantCode,
        },
      );
      const body = (await res.json().catch(() => null)) as Record<string, unknown> | null;
      if (res.status >= 500) throw new GatewayUnknown('BAD_RESPONSE');
      if (!res.ok || !body || body.statusCode !== '00') throw new GatewayRejected(str(body?.statusCode) ?? `HTTP_${res.status}`);
      const reference = str(body.reference);
      const paymentUrl = str(body.paymentUrl);
      if (!reference || !paymentUrl || !paymentUrl.startsWith('https://')) throw new GatewayUnknown('BAD_RESPONSE');
      return { reference, paymentUrl };
    },

    async queryStatus(orderId) {
      const res = await post('/api/merchant/transactionStatus', {
        merchantCode,
        merchantOrderId: orderId,
        signature: statusSignature(merchantCode, orderId, apiKey),
      });
      const text = await res.text().catch(() => '');
      if (res.status === 400 && /transaction not found/i.test(text)) return { kind: 'not_found', statusCode: 'NOT_FOUND' };
      if (!res.ok) throw new GatewayUnknown('BAD_RESPONSE');
      let body: Record<string, unknown>;
      try {
        body = JSON.parse(text) as Record<string, unknown>;
      } catch {
        throw new GatewayUnknown('BAD_RESPONSE');
      }
      const statusCode = str(body.statusCode);
      if (!statusCode || str(body.merchantOrderId) !== orderId) throw new GatewayUnknown('BAD_RESPONSE');
      const amount = Number(str(body.amount));
      return {
        kind: statusCode === '00' ? 'success' : statusCode === '01' ? 'pending' : 'failed',
        statusCode,
        amountIdr: Number.isFinite(amount) ? amount : null,
        reference: str(body.reference),
      };
    },

    verifyCallback(fields) {
      const mc = str(fields.merchantCode);
      const amount = str(fields.amount);
      const orderId = str(fields.merchantOrderId);
      const signature = str(fields.signature);
      const resultCode = str(fields.resultCode);
      if (!mc || !amount || !orderId || !signature || !resultCode) return null;
      if (!safeEqual(mc, merchantCode)) return null;
      if (!safeEqual(signature.toLowerCase(), callbackSignature(mc, amount, orderId, apiKey))) return null;
      const amountIdr = Number(amount);
      if (!Number.isFinite(amountIdr)) return null;
      return { orderId, amountIdr, resultCode, reference: str(fields.reference) };
    },
  };
}

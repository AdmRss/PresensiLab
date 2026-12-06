import type { Fine } from '@/features/sessions/types';

import { canPay, paymentHistory, reusableUrl, type Payment } from './types';

const at = (iso: string) => new Date(iso);
const fine = (o: Partial<Fine> = {}): Fine => ({
  id: 's1_u1', sessionId: 's1', courseId: 'c1', labId: 'l1', name: 'Ani', nim: 'P001', amountIdr: 10000,
  status: 'unpaid', activeAttemptId: null, paidAt: null, sessionTitle: 'Modul 3',
  sessionStartAt: at('2026-12-07T01:00:00Z'), createdAt: at('2026-12-07T01:20:00Z'), ...o,
});
const payment = (o: Partial<Payment> = {}): Payment => ({
  id: 'PL1', fineId: 's1_u1', uid: 'u1', amountIdr: 10000, state: 'pending', checkoutUrl: 'https://pay.test/x',
  expiresAt: at('2026-12-07T03:00:00Z'), verifiedAt: null, createdAt: at('2026-12-07T02:00:00Z'), ...o,
});

describe('paymentHistory', () => {
  it('joins the fine for session and bill date; success uses the verified time; newest first', () => {
    const rows = paymentHistory(
      [
        payment({ id: 'A', state: 'expired', createdAt: at('2026-12-07T02:00:00Z') }),
        payment({ id: 'B', state: 'success', createdAt: at('2026-12-07T04:00:00Z'), verifiedAt: at('2026-12-07T04:05:00Z') }),
        payment({ id: 'C', fineId: 'unknown', state: 'failed', createdAt: at('2026-12-07T03:00:00Z') }),
      ],
      [fine()],
    );
    expect(rows.map((r) => r.id)).toEqual(['B', 'C', 'A']);
    expect(rows[0]).toMatchObject({ sessionTitle: 'Modul 3', transactionAt: at('2026-12-07T04:05:00Z'), billDate: at('2026-12-07T01:20:00Z') });
    expect(rows[1]).toMatchObject({ sessionTitle: 'Denda keterlambatan', billDate: null });
  });
});

describe('canPay / reusableUrl', () => {
  const now = at('2026-12-07T02:30:00Z');
  it('no payment for a paid fine or while an attempt is being created', () => {
    expect(canPay(fine(), null)).toBe(true);
    expect(canPay(fine(), payment({ state: 'failed' }))).toBe(true);
    expect(canPay(fine(), payment({ state: 'creating' }))).toBe(false);
    expect(canPay(fine({ status: 'paid' }), null)).toBe(false);
  });
  it('reopens only a pending, unexpired link', () => {
    expect(reusableUrl(payment(), now)).toBe('https://pay.test/x');
    expect(reusableUrl(payment({ expiresAt: at('2026-12-07T02:30:00Z') }), now)).toBeNull();
    expect(reusableUrl(payment({ state: 'creating', checkoutUrl: null }), now)).toBeNull();
    expect(reusableUrl(null, now)).toBeNull();
  });
});

import { apiCommand, type CommandOptions } from '@/lib/api';

import type { PaymentView } from './types';

// Payment commands (docs/API_CONTRACTS.md). The client sends only the fine ID; the server
// derives the amount and owner, and only a verified Duitku result settles a fine.
const enc = encodeURIComponent;

export const checkoutFine = (options: CommandOptions, fineId: string) =>
  apiCommand<PaymentView>('POST', `/fines/${enc(fineId)}/checkout`, {}, options);

export const checkFineStatus = (options: CommandOptions, fineId: string) =>
  apiCommand<PaymentView>('POST', `/fines/${enc(fineId)}/check-status`, {}, options);

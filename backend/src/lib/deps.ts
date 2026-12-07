import type { Auth } from 'firebase-admin/auth';
import type { Firestore } from 'firebase-admin/firestore';

import type { LeaveAnalyzer } from '../adapters/ai';
import type { PaymentGateway } from '../adapters/duitku';
import type { PushGateway } from '../adapters/fcm';
import type { Background } from './background';
import type { Clock } from './clock';
import type { DomainEvents } from './events';

// Dependencies shared by routes. Getters are lazy so the app can start (and /healthz can
// answer) before Firebase is touched; tests inject emulator-backed instances and test-only
// adapter mocks. `null` adapters mean "not configured": leave AI then records `failed`, and
// payment commands answer PAYMENT_UNAVAILABLE.
export type AppDeps = {
  db: () => Firestore;
  auth: () => Auth;
  clock: Clock;
  events: DomainEvents;
  analyzer: () => LeaveAnalyzer | null;
  payments: () => PaymentGateway | null;
  // FCM; null on the emulators (there is no FCM emulator) or without Admin credentials.
  push: () => PushGateway | null;
  background: Background;
  // Public HTTPS base for Duitku callback/return URLs (D-027); null when not configured.
  publicBaseUrl: string | null;
};

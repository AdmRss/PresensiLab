import type { Auth } from 'firebase-admin/auth';
import type { Firestore } from 'firebase-admin/firestore';

import type { Clock } from './clock';
import type { DomainEvents } from './events';

// Dependencies shared by routes. Getters are lazy so the app can start (and /healthz can
// answer) before Firebase is touched; tests inject emulator-backed instances.
export type AppDeps = {
  db: () => Firestore;
  auth: () => Auth;
  clock: Clock;
  events: DomainEvents;
};

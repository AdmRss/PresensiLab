import { cert, getApps, initializeApp, type App, type AppOptions } from 'firebase-admin/app';
import { getAuth, type Auth } from 'firebase-admin/auth';
import { getFirestore, type Firestore } from 'firebase-admin/firestore';
import { getMessaging, type Messaging } from 'firebase-admin/messaging';

import type { Config } from './config';

// Firebase Admin SDK. Credentials come only from environment variables
// (FIREBASE_PROJECT_ID, FIREBASE_CLIENT_EMAIL, FIREBASE_PRIVATE_KEY); never commit or read a
// service-account JSON file from the repository. The Admin SDK bypasses Security Rules, so
// every route must check the caller's scope itself.

export type AdminClients = { app: App; auth: Auth; db: Firestore; messaging: Messaging };

let clients: AdminClients | undefined;

export function adminAppOptions(config: Config): AppOptions {
  const projectId = config.FIREBASE_PROJECT_ID;

  if (config.FIRESTORE_EMULATOR_HOST || config.FIREBASE_AUTH_EMULATOR_HOST) {
    if (!projectId) throw new Error('FIREBASE_PROJECT_ID is required when using the Firebase emulators.');
    return { projectId };
  }

  const clientEmail = config.FIREBASE_CLIENT_EMAIL;
  const privateKey = config.FIREBASE_PRIVATE_KEY;
  if (!projectId || !clientEmail || !privateKey) {
    throw new Error(
      'Firebase Admin credentials missing: set FIREBASE_PROJECT_ID, FIREBASE_CLIENT_EMAIL and FIREBASE_PRIVATE_KEY (see backend/.env.example).',
    );
  }
  return {
    projectId,
    // Hosting dashboards store the key on one line with literal \n sequences.
    credential: cert({ projectId, clientEmail, privateKey: privateKey.replace(/\\n/g, '\n') }),
  };
}

export function getAdmin(config: Config): AdminClients {
  if (clients) return clients;
  const app = getApps()[0] ?? initializeApp(adminAppOptions(config));
  clients = { app, auth: getAuth(app), db: getFirestore(app), messaging: getMessaging(app) };
  return clients;
}

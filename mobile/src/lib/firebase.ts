import AsyncStorage from '@react-native-async-storage/async-storage';
import { getApp, getApps, initializeApp, type FirebaseApp } from 'firebase/app';
import {
  connectAuthEmulator,
  getAuth,
  getReactNativePersistence,
  initializeAuth,
  type Auth,
} from 'firebase/auth';
import { connectFirestoreEmulator, getFirestore, type Firestore } from 'firebase/firestore';

import { readEnv } from './env';

// Firebase JS SDK clients (A-003). The app uses Auth directly (sign up, sign in, sign out)
// and Firestore for scoped reads and listeners only. Every domain write goes through the
// Express API with the user's ID token; never write domain documents from the client.

export type FirebaseClients = { app: FirebaseApp; auth: Auth; db: Firestore };

let clients: FirebaseClients | undefined;

export function getFirebase(): FirebaseClients {
  if (clients) return clients;

  const env = readEnv();
  // getApps() survives Fast Refresh; initializeAuth may only run once per app.
  const alreadyInitialized = getApps().length > 0;
  const app = alreadyInitialized ? getApp() : initializeApp(env.firebase);
  const auth = alreadyInitialized
    ? getAuth(app)
    : initializeAuth(app, { persistence: getReactNativePersistence(AsyncStorage) });
  const db = getFirestore(app);

  if (env.useEmulators && !alreadyInitialized) {
    connectAuthEmulator(auth, `http://${env.emulatorHost}:9099`, { disableWarnings: true });
    connectFirestoreEmulator(db, env.emulatorHost, 8080);
  }

  clients = { app, auth, db };
  return clients;
}

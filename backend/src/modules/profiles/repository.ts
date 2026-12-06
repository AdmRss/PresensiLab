import type { Firestore } from 'firebase-admin/firestore';

export const userRef = (db: Firestore, uid: string) => db.doc(`users/${uid}`);
export const nimIndexRef = (db: Firestore, nim: string) => db.doc(`nim_index/${nim}`);

export type Profile = { uid: string; nim: string; name: string; email: string | null };

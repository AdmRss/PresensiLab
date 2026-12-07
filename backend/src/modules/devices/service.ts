import { FieldValue, type Firestore } from 'firebase-admin/firestore';

import type { Actor } from '../../middleware/auth';
import { deviceTokenRef } from './repository';

// NOT-003-AC02, DATA_MODEL: a token belongs to the account that last signed in on the device,
// so registering re-assigns it to the caller (account switch on a shared phone).
export async function registerToken(db: Firestore, actor: Actor, token: string, platform: 'android') {
  await deviceTokenRef(db, token).set({ uid: actor.uid, platform, updatedAt: FieldValue.serverTimestamp() });
}

// Logout: removes the token only if the caller owns it. Someone else's token is left alone and
// the answer is the same either way, so the route reveals nothing about other accounts.
export async function removeToken(db: Firestore, actor: Actor, token: string) {
  const ref = deviceTokenRef(db, token);
  await db.runTransaction(async (tx) => {
    const snap = await tx.get(ref);
    if (snap.exists && snap.get('uid') === actor.uid) tx.delete(ref);
  });
}

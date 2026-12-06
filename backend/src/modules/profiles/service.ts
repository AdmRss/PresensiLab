import { FieldValue, type Firestore } from 'firebase-admin/firestore';

import type { Actor } from '../../middleware/auth';
import { conflict } from '../../lib/errors';
import { nimIndexRef, userRef, type Profile } from './repository';
import type { InitializeProfileInput } from './schemas';

// AUTH-001/003: creates users/{uid} and nim_index/{nim} together (DATA_MODEL §4).
// The profile grants no privileges. Repeating the same request returns the existing profile.
export async function initializeProfile(db: Firestore, actor: Actor, input: InitializeProfileInput): Promise<Profile> {
  const uRef = userRef(db, actor.uid);
  const nRef = nimIndexRef(db, input.nim);

  return db.runTransaction(async (tx) => {
    const [user, nimDoc] = await Promise.all([tx.get(uRef), tx.get(nRef)]);

    if (user.exists) {
      if (user.get('nim') !== input.nim) throw conflict('PROFILE_EXISTS', 'Profile already initialized with another NIM');
      return { uid: actor.uid, nim: user.get('nim'), name: user.get('name'), email: user.get('email') ?? null };
    }
    if (nimDoc.exists && nimDoc.get('uid') !== actor.uid) throw conflict('NIM_TAKEN', 'NIM already registered');

    const now = FieldValue.serverTimestamp();
    tx.create(uRef, { nim: input.nim, name: input.name, email: actor.email, createdAt: now, updatedAt: now });
    tx.set(nRef, { uid: actor.uid, createdAt: now });
    return { uid: actor.uid, nim: input.nim, name: input.name, email: actor.email };
  });
}

import type { Firestore } from 'firebase-admin/firestore';

// device_tokens/{token}: { uid, platform, updatedAt }. Backend only (no client access in
// firestore.rules). Tokens are never logged or returned.
export const DEVICE_TOKENS = 'device_tokens';
export const deviceTokenRef = (db: Firestore, token: string) => db.collection(DEVICE_TOKENS).doc(token);

// Firestore `in` accepts at most 30 values per query.
const IN_LIMIT = 30;

export async function tokensForUids(db: Firestore, uids: string[]): Promise<string[]> {
  const unique = [...new Set(uids)];
  const tokens: string[] = [];
  for (let i = 0; i < unique.length; i += IN_LIMIT) {
    const snap = await db.collection(DEVICE_TOKENS).where('uid', 'in', unique.slice(i, i + IN_LIMIT)).get();
    for (const doc of snap.docs) tokens.push(doc.id);
  }
  return tokens;
}

export async function removeTokens(db: Firestore, tokens: string[]) {
  if (!tokens.length) return;
  const batch = db.batch();
  for (const token of tokens) batch.delete(deviceTokenRef(db, token));
  await batch.commit();
}

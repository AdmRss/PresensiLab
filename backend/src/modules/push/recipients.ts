import type { Firestore } from 'firebase-admin/firestore';

// BR-014: recipients come from authoritative documents, never from the request. Session
// events go to the lab's CURRENT Praktikan (active memberships); leave, fine and payment
// events go to the record's owner only.
export async function labStudentUids(db: Firestore, labId: string): Promise<string[]> {
  const snap = await db.collection('student_memberships').where('labId', '==', labId).where('active', '==', true).get();
  return snap.docs.map((doc) => doc.get('uid') as string).filter((uid) => typeof uid === 'string' && uid.length > 0);
}

import type { DocumentSnapshot, Firestore } from 'firebase-admin/firestore';

export const labRef = (db: Firestore, labId: string) => db.doc(`labs/${labId}`);
export const labCodeIndexRef = (db: Firestore, code: string) => db.doc(`lab_code_index/${code}`);
export const courseRef = (db: Firestore, courseId: string) => db.doc(`courses/${courseId}`);

export type Lab = {
  id: string;
  courseId: string;
  code: string;
  name: string;
  locationLabel: string;
  latitude: number;
  longitude: number;
  radiusM: number;
  gracePeriodMin: number;
  fineAmountIdr: number;
  archived: boolean;
};

export function toLab(snap: DocumentSnapshot): Lab {
  const d = snap.data() ?? {};
  return {
    id: snap.id,
    courseId: d.courseId,
    code: d.code,
    name: d.name,
    locationLabel: d.locationLabel,
    latitude: d.latitude,
    longitude: d.longitude,
    radiusM: d.radiusM,
    gracePeriodMin: d.gracePeriodMin,
    fineAmountIdr: d.fineAmountIdr,
    archived: d.archived === true,
  };
}

import {
  collection,
  doc,
  onSnapshot,
  query,
  where,
  type DocumentData,
  type DocumentSnapshot,
} from 'firebase/firestore';

import { getFirebase } from '@/lib/firebase';
import { useLive, type Live } from '@/lib/useLive';

import type { Lab, Member } from './types';

// Scoped Firestore listeners (reads only). Each query matches a rule in firestore.rules; the
// Aslab roster queries always filter on courseId so the rule can be proven. Listeners detach on
// unmount. Results are sorted in the app, so no composite index is needed.

const NO_LABS: Lab[] = [];
const NO_MEMBERS: Member[] = [];
const NO_LAB_MAP: Record<string, Lab> = {};

const toLab = (snap: DocumentSnapshot<DocumentData>): Lab => {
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
};

export type { Live };

export function useCourseName(courseId: string | null): string | null {
  return useLive<string | null>(courseId, null, (next, fail) =>
    onSnapshot(
      doc(getFirebase().db, 'courses', courseId!),
      (snap) => next((snap.get('name') as string | undefined) ?? null),
      fail,
    ),
  ).data;
}

// Several labs by ID (e.g. the Asprak's assigned labs), keyed by lab ID.
export function useLabsById(labIds: string[]): Live<Record<string, Lab>> {
  const ids = [...new Set(labIds)].sort();
  return useLive(ids.length ? `labs:${ids.join(',')}` : null, NO_LAB_MAP, (next, fail) => {
    const found = new Map<string, Lab | null>();
    const emit = () => {
      if (found.size < ids.length) return; // wait for every lab's first snapshot
      const labs: Record<string, Lab> = {};
      for (const [id, lab] of found) if (lab) labs[id] = lab;
      next(labs);
    };
    const unsubscribes = ids.map((id) =>
      onSnapshot(
        doc(getFirebase().db, 'labs', id),
        (snap) => {
          found.set(id, snap.exists() ? toLab(snap) : null);
          emit();
        },
        fail,
      ),
    );
    return () => unsubscribes.forEach((u) => u());
  });
}

export function useCourseLabs(courseId: string | null): Live<Lab[]> {
  return useLive(courseId, NO_LABS, (next, fail) =>
    onSnapshot(
      query(collection(getFirebase().db, 'labs'), where('courseId', '==', courseId)),
      (snap) => next(snap.docs.map(toLab).sort((a, b) => a.code.localeCompare(b.code))),
      fail,
    ),
  );
}

export function useLab(labId: string | undefined): Live<Lab | null> {
  return useLive<Lab | null>(labId ?? null, null, (next, fail) =>
    onSnapshot(
      doc(getFirebase().db, 'labs', labId!),
      (snap) => next(snap.exists() ? toLab(snap) : null),
      fail,
    ),
  );
}

export function useLabRoster(
  kind: 'student_memberships' | 'assistant_assignments',
  courseId: string | undefined,
  labId: string | undefined,
): Live<Member[]> {
  const key = courseId && labId ? `${kind}/${courseId}/${labId}` : null;
  return useLive(key, NO_MEMBERS, (next, fail) =>
    onSnapshot(
      query(
        collection(getFirebase().db, kind),
        where('courseId', '==', courseId),
        where('labId', '==', labId),
        where('active', '==', true),
      ),
      (snap) =>
        next(
          snap.docs
            .map((d) => ({
              id: d.id,
              uid: d.get('uid'),
              name: d.get('name'),
              nim: d.get('nim'),
              labId: d.get('labId'),
              courseId: d.get('courseId'),
            }))
            .sort((a, b) => a.name.localeCompare(b.name, 'id')),
        ),
      fail,
    ),
  );
}

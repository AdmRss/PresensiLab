import {
  collection,
  doc,
  onSnapshot,
  query,
  where,
  type DocumentData,
  type DocumentSnapshot,
} from 'firebase/firestore';
import { useEffect, useState } from 'react';

import { getFirebase } from '@/lib/firebase';

import type { Lab, Member } from './types';

// Scoped Firestore listeners (reads only). Each query matches a rule in firestore.rules; the
// Aslab roster queries always filter on courseId so the rule can be proven. Listeners detach on
// unmount. Results are sorted in the app, so no composite index is needed.

export type Live<T> = { data: T; loading: boolean; error: boolean };

type Subscribe<T> = (next: (data: T) => void, fail: () => void) => () => void;

// State is tagged with the key it belongs to, so a changed key reads as "loading" without
// resetting state inside the effect.
function useLive<T>(key: string | null, empty: T, subscribe: Subscribe<T>): Live<T> {
  const [state, setState] = useState<{
    key: string | null;
    data: T;
    error: boolean;
  }>({ key: null, data: empty, error: false });
  useEffect(() => {
    if (!key) return;
    return subscribe(
      (data) => setState({ key, data, error: false }),
      () => setState({ key, data: empty, error: true }),
    );
    // `key` encodes every input of `subscribe`; `empty` is a module constant.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key]);
  const current = key !== null && state.key === key;
  return {
    data: current ? state.data : empty,
    loading: key !== null && !current,
    error: current && state.error,
  };
}

const NO_LABS: Lab[] = [];
const NO_MEMBERS: Member[] = [];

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

export function useCourseName(courseId: string | null): string | null {
  return useLive<string | null>(courseId, null, (next, fail) =>
    onSnapshot(
      doc(getFirebase().db, 'courses', courseId!),
      (snap) => next((snap.get('name') as string | undefined) ?? null),
      fail,
    ),
  ).data;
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

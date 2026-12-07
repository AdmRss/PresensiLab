import { collection, onSnapshot, query, where } from 'firebase/firestore';

import type { Lab } from '@/features/labs/types';
import { toSession } from '@/features/sessions/hooks';
import type { Session } from '@/features/sessions/types';
import { getFirebase } from '@/lib/firebase';
import { useLive, type Live } from '@/lib/useLive';

// Map reads (A-011, DATA_MODEL §3 "Map"): labs and sessions are readable by any signed-in user
// and hold no private data. Each listener runs only while `active` (the Peta screen is
// focused): tabs stay mounted, so unmounting alone would leave them attached (MAP-001-AC04).

const NO_LABS: Lab[] = [];
const NO_SESSIONS: Session[] = [];
const db = () => getFirebase().db;

export function useMapLabs(active: boolean): Live<Lab[]> {
  return useLive(active ? 'map:labs' : null, NO_LABS, (next, fail) =>
    onSnapshot(
      query(collection(db(), 'labs'), where('archived', '==', false)),
      (snap) =>
        next(
          snap.docs
            .map((d) => {
              const x = d.data();
              return {
                id: d.id,
                courseId: x.courseId,
                code: x.code,
                name: x.name,
                locationLabel: x.locationLabel,
                latitude: x.latitude,
                longitude: x.longitude,
                radiusM: x.radiusM,
                gracePeriodMin: x.gracePeriodMin,
                fineAmountIdr: x.fineAmountIdr,
                archived: false,
              } satisfies Lab;
            })
            .sort((a, b) => a.name.localeCompare(b.name, 'id')),
        ),
      fail,
    ),
  );
}

// Today's sessions in every lab, by the WIB local date the backend stores on each session.
export function useDaySessions(localDate: string | null): Live<Session[]> {
  return useLive(localDate ? `map:sessions:${localDate}` : null, NO_SESSIONS, (next, fail) =>
    onSnapshot(
      query(
        collection(db(), 'sessions'),
        where('localDate', '==', localDate),
        where('archived', '==', false),
      ),
      (snap) => next(snap.docs.map(toSession)),
      fail,
    ),
  );
}

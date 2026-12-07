import type { LngLatBounds } from '@maplibre/maplibre-react-native';

import type { Lab } from '@/features/labs/types';
import type { Session } from '@/features/sessions/types';

// MAP-002: what a lab is doing today. Pure, so it is unit-tested and recomputed on every
// listener update (a changed schedule or opening shows without restarting the screen).

export type LabActivity = {
  // Open sessions (also past their end while still open), and scheduled ones whose time has
  // come but that the Asprak has not opened yet.
  current: Session[];
  // The earliest scheduled session later today.
  next: Session | null;
};

const byStart = (a: Session, b: Session) => a.startAt.getTime() - b.startAt.getTime();

export function labActivity(sessions: Session[], labId: string, now: Date): LabActivity {
  const t = now.getTime();
  const mine = sessions.filter((s) => s.labId === labId && !s.archived).sort(byStart);
  const current = mine.filter(
    (s) =>
      s.status === 'open' ||
      (s.status === 'scheduled' && s.startAt.getTime() <= t && t < s.endAt.getTime()),
  );
  const next = mine.find((s) => s.status === 'scheduled' && s.startAt.getTime() > t) ?? null;
  return { current, next };
}

export const hasActivity = (a: LabActivity) => a.current.length > 0 || a.next !== null;

// Initial camera: one lab is centred at street level; several are fitted with a margin.
export type MapView =
  | { kind: 'center'; center: [number, number]; zoom: number }
  | { kind: 'bounds'; bounds: LngLatBounds };

export const SINGLE_LAB_ZOOM = 16;
const MIN_SPAN_DEG = 0.004; // ~450 m: labs on one campus still get some context around them

export function initialView(labs: Pick<Lab, 'latitude' | 'longitude'>[]): MapView | null {
  const valid = labs.filter((l) => Number.isFinite(l.latitude) && Number.isFinite(l.longitude));
  if (!valid.length) return null;
  if (valid.length === 1) {
    const [lab] = valid;
    return { kind: 'center', center: [lab!.longitude, lab!.latitude], zoom: SINGLE_LAB_ZOOM };
  }
  let west = Infinity;
  let south = Infinity;
  let east = -Infinity;
  let north = -Infinity;
  for (const l of valid) {
    west = Math.min(west, l.longitude);
    east = Math.max(east, l.longitude);
    south = Math.min(south, l.latitude);
    north = Math.max(north, l.latitude);
  }
  const padLng = Math.max(0, (MIN_SPAN_DEG - (east - west)) / 2);
  const padLat = Math.max(0, (MIN_SPAN_DEG - (north - south)) / 2);
  return { kind: 'bounds', bounds: [west - padLng, south - padLat, east + padLng, north + padLat] };
}

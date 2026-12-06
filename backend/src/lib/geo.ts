// Great-circle distance in metres (BR-009 Haversine). Mean Earth radius per IUGG.
const EARTH_RADIUS_M = 6_371_008.8;
const rad = (deg: number) => (deg * Math.PI) / 180;

export function haversineM(lat1: number, lon1: number, lat2: number, lon2: number): number {
  const dLat = rad(lat2 - lat1);
  const dLon = rad(lon2 - lon1);
  const a = Math.sin(dLat / 2) ** 2 + Math.cos(rad(lat1)) * Math.cos(rad(lat2)) * Math.sin(dLon / 2) ** 2;
  return 2 * EARTH_RADIUS_M * Math.asin(Math.min(1, Math.sqrt(a)));
}

// Equality passes (BR-009, ATT-003-AC01). No accuracy expansion or contraction.
export const isWithinRadius = (distanceM: number, radiusM: number) => distanceM <= radiusM;

// Asia/Jakarta (WIB) is UTC+7 all year (no DST), so a fixed offset is exact. Stored times are
// UTC Timestamps; the local date only drives "same day" rules and day-scoped queries.
const WIB_OFFSET_MS = 7 * 60 * 60 * 1000;

export const MINUTE_MS = 60 * 1000;

// YYYY-MM-DD of the instant in Asia/Jakarta.
export const jakartaDate = (instant: Date): string => new Date(instant.getTime() + WIB_OFFSET_MS).toISOString().slice(0, 10);

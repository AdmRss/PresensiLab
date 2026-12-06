// Server time is authoritative (BR-005). Injected so tests can use fixed clocks.
export interface Clock {
  now(): Date;
}

export const systemClock: Clock = { now: () => new Date() };

import { apiCommand, type CommandOptions } from '@/lib/api';
import type { LocationFix } from '@/features/location/fix';

// Session and attendance commands (docs/API_CONTRACTS.md §2). The backend derives the actor,
// time, course and status; the client sends only the fields below.

export type SessionFields = {
  title: string;
  classLabel: string;
  pertemuan: number | null;
  startAt: string; // UTC ISO
  endAt: string;
};

type SessionResult = { id: string; status: string };

const path = (sessionId: string, action = '') =>
  `/sessions/${encodeURIComponent(sessionId)}${action}`;

export const createSession = (options: CommandOptions, labId: string, fields: SessionFields) =>
  apiCommand<SessionResult>(
    'POST',
    '/sessions',
    { labId, ...fields, pertemuan: fields.pertemuan ?? undefined },
    options,
  );

export const updateSession = (options: CommandOptions, sessionId: string, fields: SessionFields) =>
  apiCommand<SessionResult>('PATCH', path(sessionId), fields, options);

export const archiveSession = (options: CommandOptions, sessionId: string, reason: string) =>
  apiCommand<SessionResult>('POST', path(sessionId, '/archive'), { reason }, options);

export const openSession = (options: CommandOptions, sessionId: string) =>
  apiCommand<SessionResult>('POST', path(sessionId, '/open'), {}, options);

export const closeSession = (options: CommandOptions, sessionId: string) =>
  apiCommand<SessionResult>('POST', path(sessionId, '/close'), {}, options);

export const reopenSession = (options: CommandOptions, sessionId: string, reason: string) =>
  apiCommand<SessionResult>('POST', path(sessionId, '/reopen'), { reason }, options);

export type CheckInResult = {
  attendance: {
    id: string;
    status: 'on_time' | 'late';
    checkedInAt: string;
    distanceM: number;
    accuracyM: number;
    fineId: string | null;
  };
  fine: { id: string; amountIdr: number; status: 'unpaid' } | null;
};

// The server records the time; capturedAt is only a freshness check (D-013).
export const checkIn = (options: CommandOptions, sessionId: string, fix: LocationFix) =>
  apiCommand<CheckInResult>(
    'POST',
    path(sessionId, '/attendance'),
    {
      location: {
        latitude: fix.latitude,
        longitude: fix.longitude,
        accuracyM: fix.accuracyM,
        capturedAt: fix.capturedAt,
        mocked: fix.mocked,
      },
    },
    options,
  );

// Where a tapped notification leads (NOT-001/002). The backend sends only `kind` and, for
// session events, `sessionId` (backend/src/modules/push/messages.ts). Pure for unit tests.

export type PushHref =
  | { pathname: '/presensi/[sessionId]'; params: { sessionId: string } }
  | '/izin'
  | '/tagihan';

type RequestLike = {
  content: { data?: unknown };
  trigger?: unknown;
};

const asStringRecord = (value: unknown): Record<string, string> => {
  if (!value || typeof value !== 'object') return {};
  const out: Record<string, string> = {};
  for (const [k, v] of Object.entries(value as Record<string, unknown>)) {
    if (typeof v === 'string') out[k] = v;
  }
  return out;
};

// FCM `data` reaches expo-notifications either as content.data or, for a notification message
// on Android, on the trigger's remoteMessage. Prefer whichever carries our `kind`.
export function pushData(request: RequestLike): Record<string, string> {
  const content = asStringRecord(request.content.data);
  if (content.kind) return content;
  const trigger = request.trigger as { remoteMessage?: { data?: unknown } } | null | undefined;
  return asStringRecord(trigger?.remoteMessage?.data);
}

const SESSION_ID = /^[A-Za-z0-9]{1,64}$/;

export function pushTarget(data: Record<string, string>): PushHref | null {
  switch (data.kind) {
    case 'session':
      return data.sessionId && SESSION_ID.test(data.sessionId)
        ? { pathname: '/presensi/[sessionId]', params: { sessionId: data.sessionId } }
        : null;
    case 'leave':
      return '/izin';
    case 'fine':
      return '/tagihan';
    default:
      return null;
  }
}

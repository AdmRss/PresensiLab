# PresensiLab — Backend API contracts

Version 0.2 (deadline profile) | 2026-12-05. These are the app's own contracts, not the Duitku or lecturer AI contracts. Prefix `/api/v1`, JSON over HTTPS; the Duitku callback uses whatever encoding the verified Duitku docs specify. App requests send `Authorization: Bearer <Firebase ID token>`. The backend verifies the token, current scope and target relationship on every request. Actor, role, amount, time and decision authority are never accepted from the request body. All inputs are validated with Zod; unknown fields are rejected.

## 1. Conventions

- Success: `{ "data": {...} }`. Error: `{ "error": { "code": "...", "message": "...", "fieldErrors": {...} } }`. The app maps `code` to Indonesian messages.
- Status codes: 400 invalid shape, 401 invalid token, 403 out of scope, 404 not found, 409 invalid state or conflict, 422 failed domain rule, 503 dependency unavailable.
- Idempotency comes from deterministic document IDs (`{sessionId}_{uid}` for attendance, leave and fines; `{labId}_{uid}` and `{courseId}_{uid}` for memberships). Repeating the same command returns the existing result instead of a duplicate. No separate receipt store (A-019).
- Never report uncommitted attendance or an unverified payment as success.
- No secrets, tokens or private payloads in logs or error messages.

## 2. Routes

| Method / route | Caller | Input → result | Requirement |
|---|---|---|---|
| GET /healthz (no prefix) | Public | Liveness only | ENV-001 |
| POST /profiles/initialize | Signed-in user | nim, name → profile; 409 if NIM taken | AUTH-001/003 |
| PATCH /me/profile | Owner | name only | AUTH-002 |
| POST /labs | Aslab of course | courseId, code, name, locationLabel, latitude, longitude, radiusM (≥ 50), gracePeriodMin (0–60), fineAmountIdr → lab | LAB-001/005/006 |
| PATCH /labs/:labId | Aslab of course | Same fields; affects sessions not yet opened | LAB-001/005/006 |
| POST /labs/:labId/archive | Aslab of course | reason | LAB-001, DATA-002 |
| POST /labs/:labId/students | Aslab of course | nim, update (bool) → membership, or 409 `CONFLICT_OTHER_LAB` / 422 `ACCOUNT_NOT_FOUND` | LAB-002 |
| POST /labs/:labId/assistants | Aslab of course | nim, update → assignment (grants Asprak scope for that lab) | LAB-002, AUTH-003 |
| POST /memberships/:membershipId/transfer | Aslab of course | targetLabId, reason; same course only | LAB-003 |
| POST /assignments/:assignmentId/transfer | Aslab of course | targetLabId, reason; same course only; ends the source assignment and creates/reactivates `{targetLabId}_{uid}`; 409 `ASPRAK_HAS_FUTURE_SESSIONS` while the Asprak is listed on an unfinished, non-archived session of the old lab, 409 `ALREADY_ASSIGNED` | LAB-004, D-037 |
| POST /imports | Aslab of course | type, courseId, labId?, filename, rows (parsed in app) → jobId, validated rows | IMP-001/002/003 |
| PATCH /imports/:jobId/rows/:rowId | Job owner | edited fields, selected, action → revalidated row | IMP-002 |
| POST /imports/:jobId/recheck | Job owner | rowIds? → revalidated waiting rows | IMP-004 |
| POST /imports/:jobId/commit | Job owner | rowIds? → per-row result and summary | IMP-003/004 |
| POST /sessions | Asprak of lab | labId, title, classLabel, startAt, endAt (UTC ISO) → session | SCH-002 |
| PATCH /sessions/:sessionId | Assigned Asprak | Editable fields; only before first opening; triggers schedule-change push | SCH-002, NOT-001 |
| POST /sessions/:sessionId/archive | Assigned Asprak | reason; only if no attendance/leave/fines | SCH-002 |
| POST /sessions/:sessionId/open | Assigned Asprak | → status, policySnapshot; first opening sends push | SES-001, NOT-001 |
| POST /sessions/:sessionId/close | Assigned Asprak | → status | SES-001 |
| POST /sessions/:sessionId/reopen | Assigned Asprak | reason; same day, before end | SES-002 |
| POST /sessions/:sessionId/attendance | Praktikan member | location → attendance, fineId? | ATT-001–004/008, FIN-001 |
| POST /sessions/:sessionId/leave | Praktikan member | reason → leave request with aiStatus | LEA-001/002 |
| POST /leave/:requestId/decision | Assigned Asprak | decision (approved/rejected) | LEA-003/004 |
| POST /leave/:requestId/analyze | Assigned Asprak | Retry AI when aiStatus is failed | LEA-002 |
| POST /fines/:fineId/checkout | Fine owner | channel? → merchantOrderId, state, checkoutUrl?, expiresAt? | PAY-001/002 |
| POST /fines/:fineId/check-status | Fine owner | → current attempt state after querying Duitku | PAY-003/005 |
| POST /webhooks/duitku | Duitku | Verified callback; format per V-003 | PAY-003 |
| PUT /devices/token | Owner | token, platform | NOT-003 |
| DELETE /devices/token | Owner | token | NOT-003 |

Not built in this release: QR token, semester session import, manual attendance, dashboard aggregation endpoint (the app aggregates scoped queries), operator reconciliation route. CSV templates are static files in the app.

## 3. Key payloads and behaviour

### Check-in

```json
{"location":{"latitude":-7.05,"longitude":110.44,"accuracyM":20,"capturedAt":"2026-12-07T01:00:00.000Z","mocked":false}}
```

Values are illustrative. `mocked` may be missing on some platforms; explicit `true` fails. Missing or non-finite accuracy fails. The server checks membership, session open and before scheduled end, no approved leave, no existing attendance, reading age ≤ 30 s and future skew ≤ 5 s by server time, accuracy ≤ 50 m, Haversine distance ≤ snapshot radius. Server time decides on time vs late. Attendance, pending-leave withdrawal and fine are one transaction. A repeated request returns the existing attendance with `ALREADY_ATTENDED`. A failed request changes nothing.

Error codes: `SESSION_NOT_OPEN`, `SESSION_ENDED`, `NOT_MEMBER`, `APPROVED_LEAVE`, `ALREADY_ATTENDED`, `LOCATION_STALE`, `LOCATION_INACCURATE`, `LOCATION_MOCKED`, `OUTSIDE_RADIUS`, `INVALID_COORDINATES`.

### Leave

Saved first with `aiStatus = pending`, then the AI adapter is called with a timeout; the result or `failed` is written separately. One request per student per session, only before the scheduled start. No resubmission after rejection or withdrawal. Approval writes an `excused` attendance in the same transaction and is refused if attendance exists. Error codes: `LEAVE_CUTOFF`, `LEAVE_ALREADY_EXISTS`, `LEAVE_NOT_PENDING`, `ATTENDANCE_EXISTS`.

### Checkout and status

The client sends only the fine ID (in the path) and an optional channel, never an amount or status. The server verifies ownership and an unpaid fine, reuses a pending unexpired attempt, otherwise creates a new attempt in a transaction and calls Duitku afterwards. On timeout the attempt stays `creating`; `check-status` queries Duitku before anything else happens. Error codes: `FINE_ALREADY_PAID`, `PAYMENT_IN_PROGRESS`, `CHANNEL_NOT_SUPPORTED`, `AMOUNT_NOT_SUPPORTED`. Returning from the browser does not settle anything; the app listens to the payment document.

### Duitku callback

Verify the signature exactly as documented for the merchant's API version (V-003; nothing guessed), check merchant code, order ID and stored amount, then update the payment and fine in one transaction. A payment already in a final state is acknowledged with no changes. A verified success after `expired` is accepted. Respond with the acknowledgement Duitku requires, only after the write commits.

## 4. Adapters (internal interfaces)

```ts
interface PaymentGateway {
  createCheckout(input: { orderId: string; amountIdr: number; channel?: string; expiryMinutes: number }): Promise<CheckoutResult>;
  queryStatus(orderId: string): Promise<ProviderStatus>;
  verifyCallback(raw: RawCallback): Promise<VerifiedCallback>;
}
interface LeaveAnalyzer {
  analyze(reason: string): Promise<{ category: string; sentiment: string }>;
}
interface PushGateway {
  send(input: { tokens: string[]; title: string; body: string; data: Record<string, string> }): Promise<void>;
}
```

Each adapter has a mock used only in automated tests, selected explicitly by configuration. The demo build must fail to start if a mock payment or AI adapter is configured. Mocks never count as integration evidence.

## 5. Tests to run before the demo

- Wrong role, wrong course, wrong owner and tampered amount on each mutating route.
- Two simultaneous check-ins by the same student; check-in vs leave approval at the same time.
- Two simultaneous checkout taps; duplicate callback; callback after expiry; invalid signature.
- Import with valid, invalid, duplicate and unregistered rows; retry of a failed commit.
- Rules Emulator tests for every client query in DATA_MODEL §3.

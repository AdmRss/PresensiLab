# PresensiLab — Firestore data model

Version 0.2 (deadline profile) | 2026-12-05. Checked against Phase 1 rc.2. Not yet deployed; validate with Emulator tests. Firebase UID is the person's identity. All times are Firestore Timestamps in UTC, shown in Asia/Jakarta. Money is integer IDR. No raw CSV, secrets or location history in Firestore.

## 1. Collections

All writes go through the backend. Composite document IDs use `{a}_{b}` with components that cannot contain `_` (UIDs, generated IDs, normalized codes). Every document has `createdAt`, `updatedAt` where relevant.

| Collection / document ID | Key fields | Purpose and readers |
|---|---|---|
| users/{uid} | nim, name, email | Own profile only. No role field. |
| nim_index/{nim} | uid | Backend only. NIM stored as text (leading zeros kept). Created in the same transaction as the profile. |
| courses/{courseId} | code, name, archived | Seeded by operator script. Readable by signed-in users. |
| course_managers/{courseId}_{uid} | courseId, uid, active | Aslab scope. Seeded by operator. Own read; used by Rules. |
| labs/{labId} | courseId, code, name, locationLabel, latitude, longitude, radiusM, gracePeriodMin, fineAmountIdr, archived | Readable by all signed-in users (no private data). Code unique via `lab_code_index`. |
| lab_code_index/{code} | labId | Backend only. |
| student_memberships/{courseId}_{uid} | courseId, labId, uid, active, name, nim | One active lab per course per student. Own read; Asprak of that lab and Aslab of that course read. |
| assistant_assignments/{labId}_{uid} | courseId, labId, uid, active, name, nim | Asprak scope, granted by Aslab. Own read; Aslab of that course read. |
| sessions/{sessionId} | courseId, labId, classLabel, title, pertemuan? (positive integer), startAt, endAt, localDate (derived Asia/Jakarta YYYY-MM-DD of startAt), assignedAsprakUids (small array), status (scheduled/open/closed), firstOpenedAt?, closedAt?, policySnapshot?, archived | Readable by all signed-in users. Used for schedules and the map. `policySnapshot` = original start/end, lat/lng, radius, grace, fine amount, lab and course labels; frozen at first opening. |
| attendance/{sessionId}_{uid} | sessionId, courseId, labId, uid, name, nim (snapshots at check-in), status (on_time/late/excused), checkedInAt?, distanceM?, accuracyM?, capturedAt?, fineId?, sessionTitle, sessionStartAt | One outcome per student per session. Own read; Asprak of that lab and Aslab of that course read. |
| leave_requests/{sessionId}_{uid} | sessionId, courseId, labId, uid, reason, status (pending/approved/rejected/withdrawn), submittedAt, decidedAt?, decidedBy?, aiStatus (pending/completed/failed), category?, sentiment?, aiModel?, analyzedAt?, sessionTitle, sessionStartAt | Own read; Asprak of that lab read. Not readable by Aslab. |
| fines/{sessionId}_{uid} | sessionId, courseId, labId, uid, name, nim (snapshots copied from the attendance at creation), attendanceId, amountIdr, status (unpaid/paid), activeAttemptId?, paidAt?, sessionTitle, sessionStartAt | One per late attendance. Own read; Aslab of that course read. |
| payments/{merchantOrderId} | fineId, uid, courseId, labId, amountIdr, state (creating/pending/success/failed/expired), checkoutUrl?, expiresAt?, verifiedAt?, providerReference?, providerStatus? (last Duitku statusCode/resultCode) | Payment attempts. Owner read only. No secrets. |
| import_jobs/{jobId} | ownerUid, courseId, labId?, type (labs/students/assistants), filename, state (open/partial/completed), counts | Aslab of that course read. |
| import_jobs/{jobId}/rows/{rowNumber} | fields, validationStatus, selected, action (insert/update/deny), commitStatus, errorCode?, targetId? | Same scope as parent job. |
| device_tokens/{token} | uid, platform, updatedAt | Backend only. Re-assigned to the latest UID on login; removed on logout. |
| audit_logs/{autoId} | actorUid, action, targetId, reason?, timestamp | Backend only, append only. Written for Asprak assignment, import commit, transfer, reopen and leave decision. |

## 2. Relationships

```mermaid
erDiagram
  USERS ||--o{ STUDENT_MEMBERSHIPS : joins
  USERS ||--o{ ASSISTANT_ASSIGNMENTS : operates
  USERS ||--o{ COURSE_MANAGERS : manages
  COURSES ||--o{ LABS : contains
  LABS ||--o{ STUDENT_MEMBERSHIPS : enrolls
  LABS ||--o{ ASSISTANT_ASSIGNMENTS : assigns
  LABS ||--o{ SESSIONS : schedules
  SESSIONS ||--o{ ATTENDANCE : records
  SESSIONS ||--o{ LEAVE_REQUESTS : receives
  ATTENDANCE ||--o| FINES : incurs
  FINES ||--o{ PAYMENTS : attempts
```

Firestore has no joins or foreign keys; the backend validates relationships. Attendance, leave and fines copy `sessionTitle` and `sessionStartAt` so history screens don't need extra reads and old records don't change when a lab or session is renamed.

**Roster without freezing (A-016):** a session's roster is the current active `student_memberships` of its lab, plus anyone with an attendance or leave record for that session. A student transferred after a session still appears in that session's roster through their record. A student transferred away before a session never appears in it.

## 3. Queries (each must be tested against Rules)

Rules are not filters: every client query must match exactly what the Rules allow. If a query can't be proven safe, move it to an API endpoint instead of widening the Rules.

| View | Query |
|---|---|
| My scopes | student_memberships, assistant_assignments, course_managers where uid == me and active == true |
| Praktikan schedule | sessions where labId == my lab and startAt in date range, archived == false |
| Asprak schedule | sessions where labId == assigned lab and startAt in date range |
| Session roster | student_memberships where labId == X and active == true; attendance where sessionId == S; leave_requests where sessionId == S |
| My history | attendance / leave_requests / fines / payments where uid == me, ordered by time, paginated |
| Leave queue | leave_requests where labId == assigned lab and status == pending |
| Map | labs where archived == false; sessions where startAt in today's range |
| Aslab dashboard | labs where courseId == managed; sessions where courseId == managed and startAt in range; fines where courseId == managed and paidAt in range |
| Import review | import_jobs/{jobId}/rows, paginated |

Candidate composite indexes: sessions (labId, startAt), sessions (courseId, startAt), attendance (uid, checkedInAt), leave_requests (labId, status), leave_requests (uid, submittedAt), fines (uid, createdAt), fines (courseId, paidAt), payments (uid, createdAt). Add others only when the Emulator or console reports a missing index.

## 4. Transactions

- **Profile init:** create `users/{uid}` and `nim_index/{nim}` together; fail if the NIM is taken.
- **Membership insert or transfer:** check scope, existing membership and account; write membership and audit log together.
- **Session save:** overlap query, then write (not serialized; A-018).
- **Open:** set status, `firstOpenedAt`, `policySnapshot` together. Reopen keeps the snapshot.
- **Check-in:** read session, membership, attendance and leave; write attendance, withdraw pending leave, and create the fine if late, all in one transaction.
- **Leave decision:** read leave and attendance; write decision, and an `excused` attendance if approved, in one transaction.
- **Checkout:** create the payment attempt and set `fine.activeAttemptId` in one transaction; call Duitku afterwards.
- **Settlement:** update the payment and the fine in one transaction; a final-state payment is not changed again.
- **Import commit:** one transaction per row (target write + row status), so a failed row never blocks the others and a retried row is idempotent through its deterministic target ID.

## 5. Privacy and limits

Rules deny by default. No client domain writes. No user directory reads by clients. Store distance and accuracy for each check-in, not location tracks. Detach listeners when leaving a screen. Paginate history. Archive labs and sessions with records instead of deleting them. Spark quotas are checked with demo data during the build.

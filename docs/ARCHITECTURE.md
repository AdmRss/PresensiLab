# PresensiLab — System architecture

Version: 0.2 (approved for build, deadline profile) | 2026-12-05
Baseline: PRD v0.2 and Phase 1 v1.0-rc.2, checked against the rc.2 files. The original Sprint 1–4 PDF stays authoritative for grading. Do not renumber requirements.

## 0. Delivery context (owner inputs, resolved)

| Input | Decision |
|---|---|
| Project | Fresh repository `PresensiLab`. No migration from the earlier Sprint 1–3 code. |
| Team | Solo developer working with AI coding assistants. |
| Deadline | Wednesday 9 December 2026 (exact submission time to be confirmed). |
| Interface language | Indonesian, with role terms Praktikan, Asprak, Aslab, izin, presensi. |

Because the deadline is four days away and the build is solo, this version applies a **deadline profile**: every PDF-graded behaviour is kept, but several v0.1 mechanisms are replaced by simpler ones (A-016 to A-021 in ARCHITECTURE_DECISIONS.md). The replaced mechanisms are listed in §6 and can return after submission. The rules they protected (one attendance per session, one fine per late event, verified payments, scoped access) are still enforced, mostly through deterministic document IDs and single Firestore transactions.

## 1. Architecture and constraints

Feature-based modular monolith: Expo Android app, one Node/Express TypeScript service, Firebase Auth/Firestore/FCM on the Spark plan, MapLibre and Expo Location, Duitku Sandbox and the lecturer's AI API. Express runs locally on the developer laptop and is exposed through an ngrok static HTTPS domain (D-027; Render was dropped). The same domain receives Duitku callbacks, so the laptop must be running for demos. No Cloud Functions, Firebase Storage, real payments, scheduled jobs, web admin or microservices. Server credentials are never bundled into the app. Manual GPS override is not built (blocked on V-001). AI integration is mandatory but blocked on V-002 until the contract arrives.

```mermaid
flowchart LR
  M[Expo Android app] --> A[Firebase Auth]
  M -->|ID token + HTTPS commands| B[Express API]
  M -->|Scoped reads and listeners| F[Cloud Firestore]
  B -->|Verify token| A
  B -->|Admin SDK / transactions| F
  B --> P[Duitku Sandbox]
  P -->|Public verified callback| B
  B --> I[Lecturer AI API]
  B -->|Admin SDK messaging| N[FCM]
  N --> M
  M --> L[MapLibre + Expo Location]
```

**Client SDK choice (A-003, revised):** Firebase JS SDK for Auth and Firestore (Auth persistence via AsyncStorage), and `expo-notifications` to obtain the native FCM device token on Android; the backend sends pushes through the Admin SDK. This avoids the React Native Firebase native modules and their build configuration. An Expo development build is still required for MapLibre. Spike 0 confirms the FCM token path; if it fails, switch to React Native Firebase messaging only, and keep the JS SDK for Auth and Firestore. [Medium confidence: verify in Spike 0.]

Other client choices: Expo Router, TypeScript strict mode, Zod for runtime validation, Papa Parse for CSV, system browser for checkout. No global state library: feature hooks, a context for identity and the active role/course, Firestore listeners for server data, and API responses for command results. Cached or optimistic UI never counts as successful attendance or payment.

## 2. Trust boundaries

The app signs in with Firebase Auth and sends a fresh ID token as `Authorization: Bearer` on every API command. The backend verifies the token and derives the UID; it never trusts an actor ID, role, amount or time from the request body. Critical writes re-read the authoritative scope documents inside the transaction.

Roles are scoped documents, not a global role field: `course_managers` (Aslab, seeded by an operator script) and `assistant_assignments` (Asprak, granted by an Aslab within their course). A person can hold different roles in different courses. Choosing a role in the UI is not a grant. Self-registration creates a profile with no privileges. For the demo, the trust basis for privileged assignment is the Aslab assigning a registered NIM (BR-001); roster or institutional-email verification is deferred.

Firestore Rules deny by default and allow only scoped reads. All domain writes go through Express, including profile initialization and device tokens. Firebase Auth sign-up, login and logout happen directly in the app. The Admin SDK bypasses Rules, so every endpoint checks the actor's scope and the target relationship itself.

| Actor | Direct reads | Backend commands |
|---|---|---|
| Praktikan | Own profile, memberships, attendance, leave, fines, payments; all labs and sessions (non-private, used for schedule and map) | Initialize profile, check in, submit leave, checkout, check payment status, device token |
| Asprak | Assigned labs' rosters, attendance and leave (with AI result); all labs and sessions | Session create/edit/archive, open/close/reopen, leave decision, retry AI analysis, device token |
| Aslab | Managed courses: labs, memberships, assignments, attendance (read-only), fines, import jobs; all labs and sessions | Lab create/edit, single and bulk insert, Praktikan transfer, device token |
| Operator | Outside the app | Seed courses and Aslab scope with a script |
| Duitku | None | Verified callback only |

`labs` and `sessions` hold no private data (name, location, class, time, status, assigned Asprak UIDs), so any signed-in user may read them. This replaces the separate map projection collections (A-017). Leave reasons, attendance, fines and payments stay scoped. Aslab cannot read leave reasons.

## 3. Repository layout

```text
PresensiLab/
  mobile/                     # Expo project
    app/                      # Expo Router routes and role-aware layouts
    src/features/             # auth, labs, imports, sessions, attendance, maps,
                              # leave, fines, payments, notifications, dashboard
    src/components/           # shared UI components
    src/theme/                # one theme file: colors, spacing, typography
    src/lib/                  # Firebase, API client, env
  backend/
    src/modules/              # one folder per domain: route, service, repository
    src/adapters/             # duitku, ai, fcm (each with a test mock)
    src/middleware/           # auth, validation, errors
    src/lib/                  # Admin SDK, config, clock
    scripts/                  # seed operator data
    tests/
  docs/                       # Phase 1–3 documents
  firebase.json
  firestore.rules
  firestore.indexes.json
  .env.example                # placeholders only
  .gitignore
  README.md
  CLAUDE.md                   # short rules for AI coding agents
```

Two npm projects, no monorepo tooling. Routes validate request shape, services enforce rules and run transactions, repositories hold queries. No external call, FCM send or random ID generation inside a transaction callback.

`CLAUDE.md` must state at least: read `docs/` before changing behaviour; never add Cloud Functions, Storage or client-side domain writes; never trust client role, amount or time; never mark attendance or payment successful without a committed backend result; never fabricate Duitku or AI response formats.

## 4. Core flows

### A. Sessions (SCH, SES)

One `sessions` document per scheduled occurrence. Assigned Asprak creates, edits and archives future sessions. Before saving, the backend runs one overlap query on the same lab and on the same Asprak within that day and rejects intersecting `[start, end)` intervals. A concurrent race is accepted as a known limitation (A-018). Each lab is treated as one physical room.

Open, close and reopen are backend commands. Opening is allowed from 15 minutes before the scheduled start until the scheduled end (A-020). Opening atomically sets `status = open`, `firstOpenedAt`, and a `policySnapshot` (original start/end, lab coordinates, radius, grace period, fine amount, lab and course labels). Opening through the backend also wakes the Render server before check-ins. Reopen: assigned Asprak only, same local day, strictly before the scheduled end, reason required, snapshot unchanged, no repeated opening push, written to `audit_logs`. Check-in requires `status = open` and server time strictly before the scheduled end. There is no auto-close job; the UI shows "waktu habis" for an open session past its end so the Asprak can close it.

Attendance eligibility uses the student's current membership at check-in time (A-016). Transfers are prospective. Historical attendance, leave and fines keep their own `labId` and `sessionId`. A transfer is refused while the student has a pending or approved leave request for a future session in the old lab.

### B. Attendance, leave and fines (ATT, LEA, FIN)

```mermaid
flowchart TD
  A[Check-in request + GPS] --> B[Verify identity, membership, session open and before end, snapshot, GPS, no duplicate]
  B -->|Invalid| X[Reject without writes]
  B --> C{Approved leave?}
  C -->|Yes| X
  C -->|No| D[Create attendance and withdraw pending leave]
  D --> E{Server time after start + grace?}
  E -->|Yes| F[Create one fine]
  E -->|No| G[No fine]
  F --> H[Commit, then push]
  G --> H
```

Steps D to F are one Firestore transaction. Attendance, leave and fine use deterministic IDs (`{sessionId}_{uid}`), which makes duplicates impossible without a separate receipt store. Leave approval reads the same attendance and leave documents in its own transaction, so attendance and approval cannot both win. Approved leave writes an `excused` attendance outcome and no fine. Existing attendance blocks approval. Rejected and withdrawn requests are final. A pending request can still be decided after the session closes. Absence is derived at read time: a member with no attendance record after the session closes is absent; no absence fine.

GPS rules follow BR-009: accuracy ≤ 50 m, reading age ≤ 30 s, future skew ≤ 5 s, explicit mock flag rejected, Haversine distance ≤ snapshot radius. Server receive time decides lateness. No offline check-in.

Leave submission is saved first with `aiStatus = pending`. The backend then calls the AI adapter with a bounded timeout and updates `aiStatus` to `completed` or `failed`. AI output never changes the decision. The assigned Asprak can retry analysis.

### C. Payments (PAY, FIN)

```mermaid
stateDiagram-v2
  [*] --> creating
  creating --> pending: checkout URL received
  creating --> failed: provider rejected creation
  pending --> success: verified callback or status query
  pending --> failed: verified failure
  pending --> expired: past expiry, confirmed by status query
  expired --> success: verified late success
```

Checkout: verify the owner and an unpaid fine; in a transaction, create the attempt with a new `merchantOrderId` and set `fine.activeAttemptId`; then call Duitku outside the transaction. If the call times out, the attempt stays `creating` and the student uses "Cek status", which queries Duitku before any new attempt is allowed (A-019). A pending attempt that hasn't expired is reused. The callback is verified with the scheme from the actual Duitku docs (V-003), checked against the stored order and amount, and applied idempotently: an attempt already in a final state is acknowledged without changes. A verified success settles the attempt and the fine in one transaction. Payment never changes attendance. Paid fines cannot start a new attempt.

### D. Notifications, maps, dashboard

After a committed event, the backend sends FCM to recipients derived from current memberships: session first opening and schedule change go to the lab's Praktikan; leave decision, new fine and payment result go to the owner. Sending happens after commit; failures are logged and never roll back data. No delivery guarantee. Push payloads contain no leave reason or payment data.

The map reads `labs` and `sessions` directly and computes current and next practicum at read time. Location is watched only while the map screen is open and is never stored.

The Aslab dashboard queries managed labs, sessions and fines with date bounds and aggregates in the app (A-021). Day, week and month filters use Asia/Jakarta boundaries, with weeks starting Monday. Collected revenue counts each paid fine once.

## 5. Build plan (deadline profile)

| Day | Work |
|---|---|
| Sat 5 Dec | Repo, Expo dev build, Firebase project, Rules deny-all, Express `/healthz` reachable through the ngrok static domain (D-027). Duitku sandbox account. Spike 0 (FCM token) and Spike 1 (Duitku callback reaches Render). Send lecturer questions. |
| Sun 6 Dec | Auth + profile init + NIM index, seed script (course, Aslab), labs CRUD with radius/grace/fine, Asprak assignment, sessions CRUD, open/close/reopen, check-in transaction with GPS, lateness and fine. Praktikan schedule and attendance screens. |
| Mon 7 Dec | Map screen. Leave + AI adapter + Asprak decision. Duitku checkout, callback, "Cek status", fines and payment history screens. FCM for all required events. |
| Tue 8 Dec | Three CSV imports with templates, review list, re-check accounts, partial commit. Praktikan transfer. Aslab dashboard with filters. Theme and UI polish pass. |
| Wed 9 Dec | Run every demo chain on a real device, fix defects, build APK, start the backend and ngrok, check `/healthz` over HTTPS, rehearse. |

Phase 4 (UX/UI) is reduced to one theme file plus the Tuesday polish pass. If the plan slips, cut in this order: reopen (SES-002), Aslab attendance drill-down (ATT-005), dashboard detail beyond the PDF minimum. Never cut a P0 requirement silently; record it as incomplete.

## 6. Deferred until after submission

QR attendance (ATT-006), Asprak transfer (LAB-004), semester session import (SCH-003), manual GPS override (ATT-007), frozen session roster, schedule guard documents, operation receipts, separate map projections, private payment metadata collection, notification outbox and delivery records, server-side dashboard aggregation, staging retention automation, identity verification beyond the Aslab's NIM assignment.

## References checked 2026-12-05

- https://docs.expo.dev/guides/using-firebase/ — native Firebase modules need a development build; the JS SDK does not.
- https://docs.expo.dev/guides/using-push-notifications-services/ — direct FCM is possible from Expo.
- https://maplibre.org/maplibre-react-native/docs/setup/expo/ — MapLibre needs a development build.
- https://firebase.google.com/docs/firestore/security/rules-query — Rules are not filters; server libraries bypass Rules.
- https://render.com/docs/free — idle free services spin down.

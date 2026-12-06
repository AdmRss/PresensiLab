# PresensiLab — Business rules

**Baseline:** 1.0-rc.2 · 2026-12-05. Rules tagged `[P2]` are refinements built only after all P0/P1 requirements pass; until then the simpler behaviour stated beside them applies. Project policies supplement, not replace, the instructor's requirements. See DECISIONS.md for remaining gates.

## BR-001 — Identity and privileged role provisioning

- Firebase UID is identity; NIM is normalized text with a unique index. Verify the account/NIM/email association before granting membership; self-asserted identity alone is not proof. The trusted operator verifies Aslab identity and seeds accounts/authority using a one-time Admin SDK operation. No in-app superadmin role is required.
- Normal self-registration grants no privileged permissions. Aslab can grant an eligible existing user's Asprak assignment through single/bulk insert only within the Aslab's managed course/lab scope. It must not grant Aslab authority or global access. No Praktikan membership in the same course may conflict with the Asprak assignment. Cross-course roles may coexist; access is evaluated in the relevant assignment context. This scoped interpretation is a proposed security refinement.
- Privileged authority, NIM uniqueness and membership changes are protected from direct self-service edits. Use trusted backend authorization and Security Rules for client reads; Admin SDK operations themselves must verify the actor and scope. Removing an assignment revokes that scope, without deleting historical identity.
- `[P2]` Registration verification procedure (department roster or verified institutional email plus authorized matching) must be finalized before deployment. Until then, the Aslab's assignment of a registered NIM is the trust basis for the demo. Waiting-registration rows never grant access.

## BR-002 — Permission matrix

R = read; W = authorized mutation; — = denied. All scopes are enforced server-side, not simply through UI.

| Resource/action | Praktikan | Asprak | Aslab |
|---|---|---|---|
| Own profile/account | R/W permitted profile fields | R/W permitted profile fields | R/W permitted profile fields |
| Schedule/session | R assigned | R/W assigned, see BR-007 | R managed |
| Open/close/reopen | — | W assigned | — |
| Attendance | R own; submit via backend | R assigned; operational management, no unrestricted edit | R managed |
| Manual override | — | W assigned, conditional BR-011 | — |
| Leave | R own; submit | R/W decision assigned | — (no private leave-reason access by default) |
| AI analysis | Own request status, no decision authority | R assigned analysis | — |
| Lab map/activity | R shared permitted map data | R shared permitted map data | R shared permitted map data |
| Lab configuration | — | R assigned | R/W managed |
| Membership/import/transfer | — | R assigned roster | R/W managed |
| Fine/payment | R own; request checkout/check status | No payment mutations | R managed financial history |
| Provider status mutation | — | — | — (trusted backend only) |
| Dashboard | Own relevant data | Assigned operational data | Managed labs and financial history |

## BR-003 — Aslab oversight

Aslab can read individual attendance in managed labs and see aggregate operational and financial information; no attendance editing, leave approval, session operation or schedule editing. Audit data access is limited to legitimate operational need.

## BR-004 — Laboratory membership and history

- A lab is associated with a course; stable lab code is unique in its agreed namespace. Use globally unique lab codes for the initial CSV design. One Praktikan membership per course; a person may participate in multiple courses. Asprak may have multiple assigned labs if authorized and no scheduling conflict arises.
- Transfers occur through an explicit authorized operation, not through duplicate bulk insertion. Apply transfers prospectively; do not move schedule records, historical attendance, leave, fine or payment records. Preserve session-specific historical eligibility so transfers do not rewrite rosters. Asprak transfer is the chosen interpretation of the ambiguous PDF wording; confirm with lecturer if grading depends on it.
- Referenced labs/sessions are archived rather than destructively deleted. No ordinary user can delete financial history or audit logs.

## BR-005 — Session policy, grace period and fine amount

- Aslab sets lab location/radius, grace period and integer IDR fine amount. Suggested initial grace period 10 minutes is not an instructor mandate. Require nonnegative whole-minute grace duration within a defined allowed range; proposed range 0–60 minutes, not exceeding session duration when applied. Require positive integer fine amount accepted by enabled sandbox channel(s). Exact allowed range/default amount pending sandbox verification; do not assume Rp2,000.
- At first open, freeze original scheduled start/end, lab coordinates, radius, grace and fine amount for that session. Changes to lab policy affect future unopened sessions only. Reopen never resets these values. Prevent opening if required policy is missing or incompatible.
- Use trusted server receipt/validation time for lateness, not client GPS capture time. At or before start + grace is on time; after is late. Client location timestamps are freshness checks only. Capture before cutoff but arrival at backend after cutoff is late under this policy. Cold start is mitigated by BR-008: opening a session is a backend command, so the server is awake before any check-in. Residual risk: if the server sleeps again during a long open session (no requests for ~15 min), the first later check-in may be delayed; accepted, since late check-ins in that window are already past most grace periods. Use UTC-based timestamps, display Asia/Jakarta.
- A qualifying late event creates one fine atomically with attendance; persist the amount in the fine. No fine for on-time, unexcused absence or excused absence. Payment does not change attendance classification.

## BR-006 — CSV import and single insert

Three independent workflows for Aslab, with downloadable CSV templates:

```csv
kode_mk,kode_lab,nama_lab,lokasi,latitude,longitude,radius_m,grace_period_min,fine_amount_idr
```
```csv
nim,nama,email,kode_lab
```
The second header is used by two separate templates: Praktikan and Asprak. `fine_amount_idr` is a proposed addition required by the approved configurable-fine policy; no fixed sample amount until verified.

- Parse on client; accept comma/semicolon delimiter, strip UTF-8 BOM, preserve NIM leading zeros. Decimal comma requires quoted field or semicolon-delimited file. Normalize coordinates, trim fields, validate exact template header and required types/ranges. Never store raw file in Firebase Storage.
- Stage structured rows with import job owner, filename, timestamps, type, managed scope and counts. Read/write only by authorized Aslab within scope (backend controls privileged writes). Preview scrollable rows, accept/deny/edit/fill missing values. Revalidate after edit and at commit. Single insert follows equivalent validation.
- Stable keys: lab code (also flag duplicate course/name); UID/NIM account index; scoped membership key (course + UID for Praktikan; lab + UID for Asprak). Within-file duplicates: first retained, later flagged. Existing records require explicit update, never silent overwrite. Wrong-role conflicts or course conflicts must not be bypassed.
- Row states: valid (default accepted), warning (optional omission), error (must correct), duplicate_in_file (deny by default), already_exists (deny or explicit update), conflict_other_lab (use transfer), waiting_registration (recheck), committed, failed, denied. Eligible Asprak assignment grants scoped authority through backend; a prior global Asprak role is not required.
- Unregistered rows wait; other accepted rows proceed. Recheck account button revalidates identity and membership. Commit small chunks with atomic related writes, idempotent row keys and retryable errors. Partial success retained; summarize inserted/updated/failed/waiting/denied. Complete only after no pending rows. `[P2]` Archive or delete staging under a documented retention policy (duration TBD); preserve operational audit evidence. Do not assume a specific Firestore batch limit without SDK/version verification.

## BR-007 — Scheduling and semester import

Assigned Asprak manages schedules and imports department-provided semester sessions within assigned resources. Aslab monitors. Proposed policy resolves Sprint 2/Sprint 4 ambiguity. Validate start < end, lab/class association, dates, duplicate rows, same-lab and assigned-Asprak resource overlaps; adjacent sessions may touch at boundary. Protect past/started sessions from destructive edits. Schedule changes affecting enrolled users emit targeted notifications. `[P2]` Semester import (SCH-003) uses its own template, separate from the three Aslab templates:

```csv
kode_lab,pertemuan,tanggal,jam_mulai,jam_selesai,kelas
```

`tanggal` = YYYY-MM-DD, `jam_mulai`/`jam_selesai` = HH:mm in Asia/Jakarta, `pertemuan` = positive integer, unique per lab. It reuses the BR-006 parsing, preview, row states and partial-commit rules; key = `kode_lab + pertemuan`. Only labs the importing Asprak is assigned to are accepted. Until built, sessions are created by single insert (SCH-002). Cancellation/rescheduling workflow and exceptional conflict handling are technical/design follow-ups; no additional department role is implied.

## BR-008 — Session lifecycle and reopening

- Scheduled → open → closed. Closed → open is allowed only for assigned Asprak, on the original scheduled local day and strictly before scheduled end, with required reason and immutable actor/time audit. Preserve first-open time and original cutoff; no new on-time window.
- Opening/closing/reopening use backend commands. Duplicate commands are idempotent. Reject conflicting open sessions using shared resources. Proposed safeguard: no attendance after scheduled end even if Asprak forgets to close; UI marks the session no longer eligible and Asprak may finalize closure. Any exceptional extension requires separately approved policy.
- Send initial opening push once; reopen changes real-time status but does not resend opening push. Preserve prior attendance and bills. Session roster shows not-yet-attended while open, unexcused absence at closure when no valid attendance or approved leave; pending leave remains reviewable.

## BR-009 — GPS attendance

- Require active authenticated enrolled Praktikan, open eligible session, no existing attendance and no approved leave. Collect coordinates with high accuracy for up to ~10 seconds, stop early at <=20 m accuracy, otherwise best acceptable reading. Proposed minimum radius 50 m; maximum reported accuracy 50 m; max age 30 s. Reject missing/nonfinite/out-of-range values, future timestamps beyond allowed skew (proposed 5 s), explicit mock flag, unreliable accuracy or stale position. Validate distance by Haversine against frozen lab radius; equality passes. No accuracy expansion/contraction.
- Server recomputes checks; store trusted attendance time, reported capture time, distance, accuracy and exception/source indicators, not unnecessary continuous location history. Client cannot write attendance directly. GPS acquisition denied/disabled/timeout/outside radius/network error shows clear recovery; no optimistic successful attendance. Retry only after revalidation. Test thresholds on campus; reported coordinates are not proof of physical presence, especially for nearby rooms or compromised devices.
- Emulator mock testing must use isolated development configuration; release must not expose bypass. No GPS workaround via QR. Mock flag absence is not evidence of authenticity.

## BR-010 — QR extension (selected optional)

Implement after mandatory requirements. Assigned Asprak displays a short-lived server-signed token scoped to session; rotate approximately every 30–60 seconds (proposed default 45). Verify signature, expiry, scope, current session eligibility and GPS, and prevent duplicate attendance. Use server time for token validation. Do not expose signing secret. QR sharing within the token window remains possible; GPS and membership checks remain mandatory. Normal GPS attendance stays available.

## BR-011 — Manual GPS override (conditional)

User selected design inclusion, but Sprint 3 prohibits successful attendance when location requirements fail. Document this exception; disabled by default and excluded from mandatory demo until lecturer explicitly approves. No implementation should enable it without recorded approval. If authorized: assigned Asprak only, open session, within original grace window, required reason (device/GPS error), one record per student/session, no approved leave, immutable actor/student/session/server time/reason audit and explicit override flag. Normal check-in applies after cutoff. This exception is a GPS bypass, not a second unrestricted attendance path.

## BR-012 — Leave and AI

- One request per enrolled Praktikan/session before scheduled start; nonempty reason. No late submission, including emergencies after start, and no resubmission after rejection or withdrawal. This is an approved restrictive project policy, not PDF wording. Pending remains reviewable after session ends. Human Asprak decision only; AI classification and sentiment are independent supporting output, with pending/completed/failed status. AI failure never blocks submission or review. Actual labels and API output contract TBD.
- On approval, record excused absence, never hadir, no fine. Reject approval if attendance already recorded. Approved leave blocks check-in. Rejected leave follows normal attendance. Pending leave is automatically withdrawn only when attendance successfully commits. Check-in (including conditional override), withdrawal and late fine creation share a transaction; approval checks the same authoritative records transactionally. Race: only attendance+withdrawal OR approval+excused absence wins. Failed check-in leaves pending request unchanged. No ordinary state permits a valid approved leave and an existing paid fine; legacy/corrupt exceptions are flagged for operator reconciliation, never silently refund or alter history.

## BR-013 — Payments and reconciliation

- Duitku Sandbox only; Express creates transactions with server secrets and stored nominal amount; user can pay only own unpaid fine. Separate fine (unpaid/paid) and payment attempt (creating/pending/success/failed/expired plus unresolved/reconciliation flags). One active attempt reserved atomically before external call, unique merchant order ID; request timeout/unknown creation result remains unresolved until provider query, not blind retry. External creation is not inside a retried Firestore transaction.
- Request 60-minute expiry where supported; actual channel/provider expiry authoritative. Store provider/local expiry and query before retry. Local timeout is provisional; do not create another payable attempt while old attempt could still settle. Reopen active checkout; retries use new ID after verified nonpayable terminal outcome. No scheduled Functions; reconcile lazily on fine open/check-status/retry or manually through authorized operator workflow. Paid fine cannot initiate payment.
- Verify callback per selected API version (signature, merchant/order, stored amount, status); do not trust redirect/client, unknown order or mismatched amount. Query provider when state ambiguous. Update attempt and bill atomically; verified success after local expiry is reconciled, not ignored. Duplicate event idempotent. `[P2]` Two distinct successful attempts flag reconciliation with both payments retained; never claim external double charge impossible. (P0/P1 prevents this case through the single-active-attempt rule.) Return provider-required acknowledgement after durable processing. Keep minimal protected callback metadata, not secrets.
- Record durable notification event in same business transaction. Send after commit. `[P2]` Retry failed delivery without redoing settlement; at P0/P1 a failed send is logged and the status remains visible in the app. No exactly-once push guarantee. Financial history counts verified settlement once per fine; separate duplicate-payment reconciliation from collected fines. Actual callback retry guarantee, signature scheme, minimum amount, supported channels and sandbox credentials require verification.

## BR-014 — Push and free hosting

- Send through FCM via authorized backend operations: session first opening/schedule change to affected assigned participants; leave approval/rejection to request owner; new fine, payment success/failure/action needed to bill owner. No duplicate opening push on reopen. Derive recipients from authoritative memberships and event, not client input. Do not include sensitive leave reason or payment credentials in push payload.
- Manage token refresh, permissions, logout/account switch and invalid tokens. `[P2]` Persist event/outbox and retry on subsequent backend activity or authorized reconciliation; no guaranteed immediate delivery while Render sleeps. Avoid relying on in-process timers or Firestore triggers. A failed notification does not undo a committed business action.
- Render free external Express + Admin SDK; local HTTPS tunnel for development. Wake and health-check before demo, verify public webhook access. Firebase Spark Auth/Firestore/FCM within quota, no required Blaze/Functions/Storage. Native Expo development build; MapLibre provider/license and FCM device support verified later.

## BR-015 — Audit, privacy and data quality

Audit privileged role assignment, imports/transfer, reopen, conditional override, leave decision and payment reconciliation with actor, target, time, reason/outcome as applicable. Clients cannot edit/delete audit records. Scope access to private data; minimize location and reason retention; redact secrets from logs, isolate sandbox/dev records, validate inputs server-side. Retention duration and operator procedures require later approval. No claim of production-grade compliance or tamper-proof device location.

## BR-016 — Process flows (diagram source, rc.2)

Corrected source for the section 3 diagrams. Redraw the images from these.

### 3.1 Attendance, leave and fines

```mermaid
flowchart TD
  A[Attendance request] --> B{Approved izin?}
  B -- Yes --> R1[Reject check-in<br/>Excused absence]
  B -- No --> C{Validate: session open and before scheduled end,<br/>membership, GPS, uniqueness}
  C -- Fail --> R2[Reject, show reason, no record]
  C -- Pass --> D[Record attendance<br/>Withdraw pending izin, if any]
  D --> E{Server time after start + grace?}
  E -- No --> F[On time, no fine]
  E -- Yes --> G[Late, create one fine]
```

Attendance, izin withdrawal and fine creation commit in one transaction.

### 3.2 Session lifecycle

```mermaid
flowchart LR
  S[Scheduled] -- backend open command, wakes server --> O[Open]
  O --> C[Closed]
  C -. audited reopen: same day, before scheduled end .-> O
  O -. scheduled end passed: no new check-ins .-> C
```

### 3.3 Payment attempt lifecycle

```mermaid
flowchart TD
  CR[Creating: attempt reserved] -->|provider returns URL| P[Pending]
  CR -->|timeout or unknown result| U[Unresolved]
  U -->|query provider| P
  U -->|query: not created| F[Failed]
  P --> F
  P --> X[Expired]
  P --> S[Success]
  X -. verified late success .-> S
  F --> V[Verify provider status before retry]
  X --> V
  V -->|nonpayable confirmed| N[New attempt, new order ID]
```

Fine: one per late attendance, unpaid → paid, never reverts. Attempts are sequential, each with a unique merchant order ID.

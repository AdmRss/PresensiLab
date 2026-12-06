# PresensiLab — Architecture decisions and foundation gates

Version 0.2 (approved for build, deadline profile) | 2026-12-05. A-IDs are architecture decisions, separate from D-001–D-024. Checked against PRD v0.2 and Phase 1 rc.2. Owner inputs resolved: fresh repository, solo developer with AI assistants, deadline Wednesday 9 December 2026, Indonesian interface.

## Decisions

| ID | Status | Decision | Reason / tradeoff |
|---|---|---|---|
| A-001 | Approved | One Expo app and one Express service in one repo, two npm projects | Smallest structure for a solo build |
| A-002 | Approved | Clients read Firestore directly (scoped); all domain writes go through Express | Business rules enforced in one place. Registration needs the backend awake: wake Render before demos |
| A-003 | Revised | Firebase JS SDK for Auth/Firestore; `expo-notifications` for the FCM device token; Admin SDK sends pushes | Fewer native modules and build failures than React Native Firebase. Fallback after a failed Spike 0: React Native Firebase messaging only |
| A-004 | Approved | Scoped role documents (`course_managers`, `assistant_assignments`), no global role field | Roles per course; removing a document revokes access immediately |
| A-005 | Revised | Deterministic IDs for attendance, leave and fines; policy snapshot frozen at first opening; roster not frozen | Idempotency without receipts; roster freezing deferred (A-016) |
| A-006 | Approved | One session document per occurrence; each lab is one physical room; overlap checked per lab and per Asprak | Simple model. Shared rooms across labs are not handled |
| A-007 | Approved | Transfers are prospective; refused while the student has a pending or approved leave request for a future session in the old lab | Avoids moving leave requests between labs |
| A-008 | Revised | Payment attempts separate from fines; `checkoutUrl` stored on the attempt (owner-only read) | Removes the separate private collection; sandbox URLs are low-risk |
| A-009 | Revised | FCM sent after commit; failures logged only | No outbox or delivery records; no delivery guarantee |
| A-010 | Approved | AI and Duitku behind adapter interfaces with test-only mocks | Build continues without the external contracts; mocks are not integration evidence |
| A-011 | Revised | Map reads `labs` and `sessions` directly; both are readable by any signed-in user | They hold no private data; removes projection collections |
| A-012 | Approved | Absence derived at read time; attendance stores only on_time, late, excused | No bulk absence writes |
| A-013 | Approved | TypeScript strict, Zod, Papa Parse, Expo Router, no global state library | Minimal dependencies |
| A-014 | Approved | Backend-only NIM index; operator script seeds courses and Aslab; no in-app admin | No self-promotion |
| A-015 | Revised | Append-only audit log for assignment, import commit, transfer, reopen and leave decision; no retention automation | Enough evidence for the demo |
| A-016 | New | Roster = current lab members plus anyone with a record for the session | Replaces frozen roster; transferred students keep their history through their own records |
| A-017 | New | No map projection collections | See A-011 |
| A-018 | New | Schedule overlap checked with a query before saving; not serialized | Concurrent overlapping edits are possible but unlikely with one Asprak per lab |
| A-019 | New | No operation receipts; payment creation timeout leaves the attempt `creating` until "Cek status" queries Duitku | Deterministic IDs cover attendance, leave and fines; the manual status check covers payments |
| A-020 | New | Session may be opened from 15 minutes before the scheduled start until the scheduled end | Resolves the open early-open boundary (V-009). Lateness still counts from the scheduled start |
| A-021 | New | Aslab dashboard aggregates in the app from scoped, date-bounded queries | No aggregation endpoint; acceptable at demo data size |

## Foundation spikes (Saturday 5 and Sunday 6 December)

Record version, steps, result and evidence for each. Do not build full screens before Spikes 0 and 1 pass.

| Order | Required evidence | If it fails |
|---|---|---|
| 0 | Expo dev build runs on a real Android device; Firebase JS Auth/Firestore connected; Rules deny by default; Express `/healthz` live on Render over HTTPS; FCM token from `expo-notifications` receives a test push from the Admin SDK | Switch push to React Native Firebase messaging (A-003 fallback) |
| 1 | Duitku sandbox: create checkout, callback reaches Render, signature verified per docs, status query works, real minimum amount and expiry per channel recorded | Use the local HTTPS tunnel for the demo; rely on "Cek status"; never fake a callback |
| 2 | GPS on campus with a real device: accuracy, freshness, inside/outside radius, mock flag | Adjust thresholds only with a recorded decision |
| 3 | MapLibre renders with an attributed free tile provider, lab markers and user marker | Choose another tile provider |
| 4 | Lecturer AI contract received and mapped (V-002) | Leave works with "AI tidak tersedia"; LEA-002 stays incomplete |

## Remaining external gates

V-001 manual override (not built either way), V-002 AI contract, V-003/004 Duitku details and amounts, V-005 Render and Spark limits, V-006 campus GPS, V-008 lecturer interpretation of transfers and schedule ownership, V-010 MapLibre tiles. None of these blocks starting the build.

## Sign-off

Architecture v0.2 is approved for the build. Phase 4 is reduced to one theme file plus a polish pass on Tuesday 8 December. Phase 5 (spikes) starts today.

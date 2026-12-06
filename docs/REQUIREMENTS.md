# PresensiLab — Requirements baseline

**Version:** 1.0-rc.2 · 2026-12-05 · Phase 1 only

**Status:** consolidated baseline; conditional extension and external verification gates remain open. Not an implementation audit.

## Authority and interpretation

- Primary: `Pertemuan 9 Sprint 4 Lab B2 D1(1).pdf` (11 pages). S1 = p1; S2 = pp2–3; S3 = pp4–7; S4 = pp8–11. Section numbers refer to the PDF's numbered requirements.
- Secondary: `Pasted text(9).txt` and the user's subsequent Phase 1 decisions (2026-12-05). Approved decisions supersede older draft policies; the PDF remains authoritative for assessment.
- Mandatory = PDF requirement; project policy/constraint = approved or explicitly identified refinement; optional-selected = QR; conditional = manual GPS override awaiting lecturer approval. Mixed rows combine a source requirement with a documented policy, not an additional instructor demand.
- Sprint 1 dummy data is historical: the final integrated application uses Firebase. Preserve modal/bottom sheet, Flexbox and interaction requirements.
- Priority (added rc.2): **P0** = graded by the PDF or needed by a required demo chain; **P1** = makes P0 safe or correct (server validation, idempotency, atomic writes, audit); **P2** = refinement or optional scope, built only after all P0 and P1 pass; **Blocked** = conditional, needs lecturer approval. Build order: P0 → P1 → P2. A P0/P1 requirement may contain P2 sub-rules; these are tagged `[P2]` in `BUSINESS_RULES.md`.
- No features are marked implemented or tested. See `ACCEPTANCE_CRITERIA.md`, `BUSINESS_RULES.md`, and `DECISIONS.md`.

## Functional and non-functional requirements

| ID | Priority | Source | Classification | Requirement |
|---|---|---|---|---|
| AUTH-001 | P0 | S2 §1 | Mandatory | Users can register, log in and log out using Firebase Authentication, with a persistent identity. |
| AUTH-002 | P0 | S2 §1, §8; S4 §1, §3 | Mandatory | Enforce role- and assignment-scoped access for Praktikan, Asprak and Aslab. |
| AUTH-003 | P1 | S2 §8; policy BR-001 | Project policy | Privileged authority is provisioned by trusted operators or granted within authorized Aslab scope; clients cannot self-promote. |
| LAB-001 | P0 | S4 §1 | Mandatory | Aslab can add, view and manage laboratories for assigned courses, including name, physical location, coordinates and radius. |
| LAB-002 | P0 | S4 §1 | Mandatory | Aslab can assign Praktikan and Asprak to managed labs using single insert. |
| LAB-003 | P0 | S4 §1 | Mandatory | Aslab can transfer Praktikan between managed labs without moving schedules. |
| LAB-004 | P2 | S4 §1 ambiguous wording; BR-004 | Project policy | Aslab can transfer Asprak within managed course scope. |
| LAB-005 | P0 | S3 §3; S4 §1, §4 | Mandatory | Aslab configures laboratory location, attendance radius and grace period; configuration is persisted. |
| LAB-006 | P1 | S4 §4; BR-005 | Project policy | Aslab configures a fixed per-incident fine amount per lab subject to payment-channel constraints. |
| IMP-001 | P0 | S4 §1 | Mandatory | Provide three distinct single/bulk import workflows and downloadable templates for labs, Praktikan and Asprak. |
| IMP-002 | P0 | S4 §1 | Mandatory | Preview parsed rows in an editable scrollable list, supporting acceptance, denial, corrections and missing-field entry. |
| IMP-003 | P1 | S4 §1; BR-006 | Project policy | Validate CSV format, account eligibility, duplicates and managed-course scope before privileged commit. |
| IMP-004 | P1 | S4 §1; BR-006 | Project policy | Support partial import success, waiting-registration rows, explicit updates and idempotent retries. |
| SCH-001 | P0 | S1; S2 §2; S4 §3 | Mandatory | Relevant users can view schedules and session details with course, class/lab, time and state. |
| SCH-002 | P0 | S2 §2; S4 §3; BR-007 | Mandatory + policy | Assigned Asprak can create, view, edit and remove eligible future schedules and sessions; Aslab monitors read-only. |
| SCH-003 | P2 | BR-007 | Project policy | Assigned Asprak can import department-provided semester sessions separately from Aslab membership imports, using the session CSV template in BR-007. Until built, sessions are created through SCH-002 single insert. |
| SES-001 | P0 | S1; S2 §2–4; S4 §3 | Mandatory | Assigned Asprak opens and closes sessions; session state is synchronized between relevant users. |
| SES-002 | P1 | BR-008 | Project policy | Assigned Asprak can reopen an eligible closed session with an auditable reason within its original scheduled end and local day. |
| ATT-001 | P0 | S1; S2 §3; S3 §1–2 | Mandatory | Provide a dedicated attendance screen separate from session details with relevant session information and state. |
| ATT-002 | P0 | S2 §3; S3 §2, implementation conditions | Mandatory | Record attendance only for assigned Praktikan, open session, successful location validation and no prior attendance; use trusted backend validation. |
| ATT-003 | P0 | S3 §2, §7; BR-009 | Mandatory + policy | Obtain fresh device location and enforce accuracy, distance and mock-location policy. |
| ATT-004 | P0 | S1; S2 §3–4; S4 §3 | Mandatory | Praktikan sees own attendance and Asprak sees assigned roster with recorded times and statuses in real time. |
| ATT-005 | P1 | S4 §2; BR-003 | Project policy | Aslab can inspect individual attendance records read-only within managed labs. |
| ATT-006 | P2 | S3 optional QR; BR-010 | Optional — selected | Support rotating, server-signed QR attendance as an additional mechanism, retaining GPS checks. |
| ATT-007 | Blocked | S3 location rule; BR-011 | Conditional extension | Specify audited Asprak GPS override, disabled unless lecturer explicitly authorizes it. |
| ATT-008 | P0 | S4 §4 | Mandatory | Classify attendance as on time or late using original scheduled start plus snapshotted grace period. |
| MAP-001 | P0 | S3 §4 | Mandatory | Interactive MapLibre screen shows laboratory markers and current user position, updated while in use. |
| MAP-002 | P0 | S3 §5 | Mandatory | Map marker details display current and next practicum with name, class, time and status from Firestore. |
| LEA-001 | P0 | S2 §5; S4 §7; BR-012 | Mandatory + policy | Praktikan submits a reason for an eligible session before scheduled start and monitors own request status. |
| LEA-002 | P0 | S2 §6; S4 §7 | Mandatory | Use instructor-provided AI API for reason classification and sentiment analysis; store results alongside request. |
| LEA-003 | P0 | S2 §7; S4 §7 | Mandatory | Assigned Asprak reviews reason and AI information and approves or rejects a pending request. |
| LEA-004 | P0 | S4 §4, §7; BR-012 | Mandatory + policy | Approved leave is excused absence, never present, and exempt from late fines; successful attendance auto-withdraws pending leave atomically. |
| FIN-001 | P0 | S4 §4 | Mandatory | Create exactly one fine for each qualifying late attendance, linked to Praktikan, session and attendance. |
| FIN-002 | P0 | S4 §4–5 | Mandatory | Praktikan views own fine list, nominal, session, state and detail; payment never changes attendance status. |
| PAY-001 | P0 | S4 §5 | Mandatory | Use Duitku Sandbox through trusted backend to create checkout for an owned unpaid fine; keep credentials server-side. |
| PAY-002 | P0 | S4 §5; BR-013 | Mandatory + policy | Maintain payment attempts separately from fines; allow at most one active attempt with unique merchant order ID and gateway-compatible amount. |
| PAY-003 | P0 | S4 §5; BR-013 | Mandatory | Verify payment callbacks and reconcile provider status before updating attempt and fine; process callbacks idempotently. |
| PAY-004 | P0 | S4 §5–6 | Mandatory | Display pending, success and failed outcomes and persistent history, including expired/reconciliation state where relevant. |
| PAY-005 | P1 | BR-013; hosting constraint | Project policy | Support lazy status reconciliation and manual check status without scheduled Cloud Functions. |
| NOT-001 | P0 | S3 §6 | Mandatory | Send targeted push notifications for first session opening, schedule changes and approval/rejection of leave. |
| NOT-002 | P0 | S4 §6 | Mandatory | Send targeted push notifications for new fines, successful payments and failed or action-required payments. |
| NOT-003 | P1 | S3 §7; BR-014 | Mandatory + policy | Handle notification permissions, token lifecycle, failures and durable notification events. |
| DASH-001 | P0 | S4 §2 | Mandatory | Aslab dashboard shows managed lab/praktikan counts, activity state, location, time and ongoing/upcoming schedules. |
| DASH-002 | P0 | S4 §2 | Mandatory | Show laboratory activity and financial history with day, week and month filters. |
| UX-001 | P0 | S1; S2 §8; S3 §7; S4 intro | Mandatory | Use responsive Flexbox, clear navigation, forms and Modal or Bottom Sheet, consistent role-aware interface and meaningful states. |
| DATA-001 | P0 | S2 §4, §8; S3 implementation; S4 §3 | Mandatory | Persist operational data in Firestore, synchronize relevant users and protect data through Security Rules and trusted backend. |
| DATA-002 | P1 | BR-015 | Project policy | Protect historical records and use consistent time, privacy and audit conventions. |
| ENV-001 | P0 | User constraint; S4 §5 | Project constraint | Use Expo Android development, Firebase Spark Auth/Firestore/FCM, external Express backend, MapLibre and Duitku Sandbox without required Blaze or real funds. |

## Source coverage and required demonstration

| Source | Coverage |
|---|---|
| Sprint 1 (p1) | SCH-001, SES-001, ATT-001/002/004, UX-001; dummy-only condition superseded by S2 |
| Sprint 2 (pp2–3) | AUTH-001/002, LAB-001/002, SCH-001/002, SES-001, ATT-002/004, LEA-001/002/003, DATA-001, UX-001 |
| Sprint 3 (pp4–7) | ATT-001/002/003/006, LAB-005, MAP-001/002, NOT-001/003, DATA-001, UX-001 |
| Sprint 4 (pp8–11) | LAB-001–006, IMP-001–004, DASH-001/002, SCH-001/002, SES-001, ATT-004/008, FIN-001/002, PAY-001–004, NOT-002, LEA-001–004, UX-001 |

Required demo chains: authenticated Asprak opens session → eligible Praktikan checks in → real-time roster → close; leave submission → AI result or failure → human decision → real-time status; geofence validation and map activity; targeted push notifications; Aslab management/import/dashboard; late check-in → fine → sandbox payment → verified settlement → history and notification. QR is selected optional; manual override is not part of mandatory demo.

## Priority summary

| Priority | Requirements |
|---|---|
| P0 | AUTH-001/002, LAB-001/002/003/005, IMP-001/002, SCH-001/002, SES-001, ATT-001/002/003/004/008, MAP-001/002, LEA-001–004, FIN-001/002, PAY-001–004, NOT-001/002, DASH-001/002, UX-001, DATA-001, ENV-001 |
| P1 | AUTH-003, LAB-006, IMP-003/004, SES-002, ATT-005, PAY-005, NOT-003, DATA-002 |
| P2 | LAB-004, SCH-003, ATT-006 (QR) |
| Blocked | ATT-007 (manual GPS override, V-001) |

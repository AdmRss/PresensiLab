# PresensiLab — Product Requirements Document

**Version:** 0.2 (Phase 2 review candidate)  
**Date:** 2026-12-05  
**Requirements baseline:** Phase 1 v1.0-rc.2, approved by project owner  
**Release:** Academic Android demonstration, Sprint 1–4  
**Deadline:** Wednesday 9 December 2026. P2 is attempted only after P0 and its P1 safeguards pass.  
**Team:** Solo developer working with AI coding assistants.  
**Interface language:** Indonesian.

## 1. Product definition

PresensiLab is a role-aware mobile application for managing university laboratory practicum operations. It connects Praktikan, Asprak and Aslab through persistent, real-time schedules, sessions, location-validated attendance, leave requests, fines and sandbox payments. It replaces fragmented attendance and administrative workflows with a shared operational record.

The objective is a complete and reliable course-project demonstration, not a production SaaS deployment. The product should be visually distinctive, consistent, easy to operate on Android, and understandable and maintainable by the project team.

## 2. Source of truth

The lecturer's original Sprint 1–4 PDF is authoritative for grading. This PRD summarizes, rather than replaces, the approved Phase 1 documents in `docs/`:

| Document | Purpose |
|---|---|
| REQUIREMENTS.md | Stable requirement IDs, classifications, priority, source traceability |
| BUSINESS_RULES.md | Permissions, policies, exceptions and state transitions |
| ACCEPTANCE_CRITERIA.md | Requirement-level tests and cross-feature demonstrations |
| DECISIONS.md | Approved decisions, verification gates and lecturer questions |

Cross-checked against the rc.2 files (REQUIREMENTS, BUSINESS_RULES, ACCEPTANCE_CRITERIA, DECISIONS D-001–D-024). Capability groups in §4 match the rc.2 priority summary. No requirement IDs are renumbered here. Any conflict with the PDF or approved baseline must be raised, not silently resolved by a coding agent.

## 3. Users and jobs to be done

| Role | Primary goal | Core tasks | Boundary |
|---|---|---|---|
| Praktikan | Attend assigned practicum and resolve obligations | View schedules, check in with GPS, request leave, view attendance and map, pay fines, see history and notifications | Own records and authorized shared information only |
| Asprak | Conduct assigned sessions efficiently | Manage assigned schedules, open/close sessions, monitor live roster, review leave with AI support | No distribution, lab configuration or payment settlement authority |
| Aslab | Oversee laboratory operations | Manage labs and members, three imports and single inserts, transfer Praktikan, configure radius/grace/fines, inspect operational and financial history | Managed courses/labs only; individual attendance read-only |

A trusted operator provisions initial Aslab authority. Aslab grants eligible scoped Asprak assignments through authorized operations. Ordinary registration must not allow privilege escalation. No additional in-app superadmin role is in scope.

## 4. Product scope and release priorities

P0 = PDF-mandated or required for demonstration. P1 = safeguards and correctness prerequisites. P2 = approved optional features or refinements. Blocked = external approval/dependency status, not a reason to remove mandatory functionality. Exact classifications live in the approved requirements register. Mixed requirements must retain their mandatory portions even when their refinements are deferred.

| Capability | Reference | Required release outcome |
|---|---|---|
| Identity and permissions | AUTH-001–003, DATA-001 | Registration/login/logout and scoped role enforcement |
| Laboratory administration | LAB-001–006, IMP-001–004 | Lab configuration, memberships, Praktikan transfers, three separate CSV templates/imports, editable review and safe commit; configurable fine |
| Scheduling and sessions | SCH-001–002, SES-001 | Assigned schedule CRUD, session details, open/close, real-time state; individual entry supports mandatory scope |
| Attendance | ATT-001–004, ATT-008 | Dedicated screen, trusted GPS checks, one attendance per session, accurate lateness and live recap |
| Maps | MAP-001–002 | Lab markers, live user marker, current and next practicum details |
| Leave and AI | LEA-001–004 | Reason submission, AI category and sentiment from lecturer API, human decision, excused absence, failure fallback |
| Fines and sandbox payment | FIN-001–002, PAY-001–005 | One late-event fine, owned checkout, verified status, safe retries, persistent history and manual/lazy reconciliation |
| Notifications | NOT-001–003 | Targeted session/schedule/leave/fine/payment push events; permissions and delivery failure handling |
| Aslab oversight | DASH-001–002, ATT-005 | Counts, activity, schedule, operational/financial history with day/week/month filters; scoped individual attendance read-only |
| Usability and platform | UX-001, ENV-001, DATA-001–002 | Consistent native interface, persistent data, secure access, meaningful states and Android demonstration |

Implement each P0 vertical slice with its necessary P1 safeguards before marking it complete. Essential safeguards include verified identity/authorization, server-side input and location validation, atomic attendance/leave/fine operations, idempotent callbacks, stored-amount checks, and reconciliation before payment retry. For the core release, the Aslab assigning a registered NIM is the trust basis for privileged assignment (BR-001); roster or institutional-email verification is P2.

### Deferred refinements

P2 candidates per the owner's update: rotating QR attendance (ATT-006; retains GPS), Asprak transfer (LAB-004; confirm PDF ambiguity), semester session CSV import (SCH-003; single entry remains), expanded duplicate-success reconciliation tooling, durable notification outbox/retry, staging retention automation, and advanced NIM ownership verification. Deferral does not permit silent loss of verified payments, wrong recipients, unauthorized roles or invalid imports. Use documented simpler behaviors from rc.2 until refinements are implemented. SES-002 (audited reopening) is P1. Other approved project policies keep their rc.2 priority; do not silently remove them.

### Non-goals

The following are out of scope for this release:

- iOS build or iOS testing
- Real payments, live merchant credentials or production payment channels
- Production deployment, scaling or uptime guarantees
- Web admin panel (all roles use the Android app)
- Offline attendance or offline queueing of check-ins
- In-app superadmin role (initial Aslab provisioning is a one-time operator script)
- Automatic session closing or other scheduled jobs (no Cloud Functions; BR-008 blocks check-ins after scheduled end instead)
- Multi-campus or multi-faculty support beyond the Informatika labs
- Spoof-proof location verification

Manual GPS override (ATT-007) remains disabled until explicit lecturer approval. AI integration (LEA-002) is mandatory but externally blocked until its contract is obtained; a working leave fallback is not proof that AI integration passed.

## 5. Primary release journeys

1. **Administration:** Aslab creates/configures a lab, assigns participants and assistants through single/bulk operations with editable CSV preview. Assigned Asprak creates a session; Praktikan sees the schedule.
2. **Attendance:** Asprak opens session; Praktikan opens dedicated attendance page, passes GPS and eligibility checks, records attendance once; Asprak sees real-time recap and closes session. Invalid and duplicate submissions fail.
3. **Leave:** Praktikan submits reason before start; system obtains AI support or reports analysis failure; Asprak makes human decision; Praktikan sees outcome. Approved leave means excused absence and no fine; concurrent check-in/approval cannot create conflicting records.
4. **Payments:** Qualifying late attendance creates one fixed-amount bill from the snapshotted lab policy; Praktikan pays through Duitku Sandbox; verified backend result updates bill and history without changing attendance. Failed/unknown attempts are handled safely before retry.
5. **Maps and notifications:** Users see lab and current position markers and live lab activity. Relevant users receive required push events; permission/network failures have clear feedback.
6. **Oversight:** Aslab reviews managed lab counts, ongoing/upcoming activities, attendance and financial history, using date filters.

These journeys summarize the Phase 1 E2E checks. Where the earlier E2E includes P2 semester import or QR, use the mandatory path for the core release and test the extension separately when built. No external integration can be signed off on mocks alone.

## 6. User experience and product quality

Design for frequent short interactions on Android. Prioritize the immediate task: next session and attendance for Praktikan, active session and roster for Asprak, lab operations and exceptions for Aslab. Use role-specific navigation with shared visual components, meaningful labels, clear action hierarchy and predictable status feedback. Preserve the required Flexbox layout, forms and modal/bottom-sheet interactions.

Proposed direction for the combined UX/UI phase: Campus Operations / Editorial Utility — restrained, practical, information-led design. This is a direction, not an approved palette or screen inventory. Define typography, spacing, colors, components and interaction states in DESIGN.md later. Avoid generic AI styling, unnecessary decorative cards and inconsistent components. Cover loading, empty, denied permission, offline, error, disabled and success states; no false success or optimistic confirmation for attendance/payments. Interface language: Indonesian, with the existing role terms (Praktikan, Asprak, Aslab, izin, presensi). Owner to confirm before Phase 4 starts, since it affects all UI copy.

## 7. Constraints and technical boundaries

- React Native / Expo with TypeScript; Android Studio emulator and supported physical-device tests; native development build where required.
- Firebase Spark Auth, Firestore and FCM within verified quotas. No mandatory Blaze, Cloud Functions or Firebase Storage. Firebase Emulator Suite for development and security testing.
- Node/Express trusted backend using Firebase Admin SDK, Render free hosting and local HTTPS tunnel. All privileged operations enforce identity and scope. Opening sessions through backend helps warm it, but does not guarantee it stays awake for later check-ins or callbacks.
- MapLibre and device location; tile provider, licensing and native compatibility verified later. GPS timestamps establish freshness; server time determines lateness. No claim of spoof-proof or room-level location accuracy.
- Duitku Sandbox only, no real funds; credentials server-side. No assumed Rp2,000 or Rp10,000 universal fine range. Select channel and verify amounts before accepting configurations.
- Lecturer-provided AI API, both classification and sentiment as specified, never automatic leave decisions. No invented credentials, labels or responses.
- AI and Duitku contracts are not yet verified (V-002, V-003). Architecture defines each as an adapter interface with a mock implementation, so design and development do not wait on the external contracts; the real adapter replaces the mock once verified. Mocks never count as passing integration.
- Approved product behavior is independent of implementation details. Schema, endpoints, SDK choices, packages, hosting configuration and design artifacts are deferred to the relevant phases.

## 8. Definition of release success

Core release is ready when all mandatory P0 requirements and their necessary P1 safety checks pass, across distinct authorized and unauthorized accounts, using actual Android execution and external sandbox integrations where applicable. Every mandatory demo journey can be performed without manually editing Firestore or bypassing authorization; seeded dummy identities and fixtures are allowed. Data persists after restart, real-time changes appear for relevant roles, location errors are handled, payment state is verified, and no secrets are committed.

Record requirement/criterion IDs, pass/fail/blocked, test environment and evidence in the acceptance register. No open defect affecting security, attendance integrity, payment integrity or mandatory demo flow is acceptable for sign-off. Optional P2 features may be deferred explicitly. Track mandatory-but-blocked integrations as incomplete, not passed. Visual polish and accessibility are evaluated against approved design in later phases; no invented quantitative performance target or usage metric.

## 9. External dependencies and immediate actions

| Gate | Action | When |
|---|---|---|
| V-001 | Ask lecturer about audited GPS override | Now; keep disabled until approved |
| V-002 | Obtain AI API contract, access and example outputs | Now; blocks actual LEA-002 integration |
| V-008 | Confirm Asprak transfers and schedule CRUD interpretation | Now; adjust baseline if grading requires |
| V-003/004 | Verify Duitku API variant, signatures, acknowledgement/retry, channels and amounts | Early foundation spike; record sandbox evidence |
| V-005 | Verify Render wake-up, public HTTPS callbacks, Spark quotas and notification delivery | Early foundation spike |
| V-006/010 | Verify GPS accuracy on a real device early, MapLibre/FCM native compatibility | Early foundation spike |

Foundation spike order (highest risk first): Duitku sandbox callback reaching Render → FCM delivery to a real device → GPS accuracy on campus. A failed spike changes Phase 6 planning and must be recorded in DECISIONS.md.
| V-007/009 | Confirm basic trusted account mapping and unresolved operational policies | Architecture/foundation before affected features |

Confirm actual submission deadline before assigning time to P2. Lecturer messages must be sent by the owner; no response or approval is assumed. All gates remain tracked in DECISIONS.md.

## 10. Delivery strategy and Phase 2 sign-off

Eight phases: (1) approved requirements; (2) PRD; (3) system architecture; (4) combined UX/UI and design system; (5) foundation and integration spikes; (6) incremental development; (7) integrated QA; (8) final polish/release. Architecture should model all three roles and the final attendance/leave/fine relationships from the start, without implementing P2 ahead of core work. Suggested first functional slice: identity and scoped membership → assigned schedule → session opening → valid GPS attendance → live recap. Implement other mandatory slices with tests, review, and Git checkpoints; optional QR last.

Approve this PRD after confirming the product boundaries, priority rule and release criteria. Then proceed to architecture. No source code, database schema, final UI or implementation test results are delivered by this phase.

## 11. Open owner inputs

| Item | Needed before | Note |
|---|---|---|
| Submission deadline | Resolved | Wednesday 9 December 2026 (exact submission time to be confirmed). P2 (QR first) only after P0/P1 pass |
| Team and slice ownership | Resolved | Solo developer working with AI coding assistants; one owner for every slice |
| Interface language confirmation | Resolved | Indonesian, with role terms Praktikan, Asprak, Aslab, izin, presensi |

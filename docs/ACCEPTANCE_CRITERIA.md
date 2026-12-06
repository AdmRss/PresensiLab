# PresensiLab — Acceptance criteria

**Baseline:** 1.0-rc.2 · All tests NOT RUN. These are expected behaviors, not evidence of implementation.

Test with distinct identities (Aslab, assigned and unassigned Asprak, enrolled and unrelated Praktikan), seeded labs/courses, fixed clock fixtures, Firebase Emulator Suite where practical, Android development build, supported notification device, and actual Duitku Sandbox. Use fake data only. For each criterion record pass/fail/blocked, date, environment, evidence and defect ID. Test direct unauthorized requests, not merely hidden buttons.

Each bullet is independently testable. Where a bullet has multiple assertions, all must pass.

## AUTH-001 — Users can register, log in and log out using Firebase Authentication, with a persistent identity.

Classification: Mandatory.
Priority: P0.

- [ ] AUTH-001-AC01: Valid registration creates one identity
- [ ] AUTH-001-AC02: Invalid credentials show an error
- [ ] AUTH-001-AC03: Logout clears the authenticated UI
- [ ] AUTH-001-AC04: Reopening the app restores a valid session or requests login.

## AUTH-002 — Enforce role- and assignment-scoped access for Praktikan, Asprak and Aslab.

Classification: Mandatory.
Priority: P0.

- [ ] AUTH-002-AC01: Praktikan sees own records
- [ ] AUTH-002-AC02: Assigned Asprak sees assigned resources
- [ ] AUTH-002-AC03: Aslab sees managed resources
- [ ] AUTH-002-AC04: Cross-scope reads and writes are denied by both client rules and backend.

## AUTH-003 — Privileged authority is provisioned by trusted operators or granted within authorized Aslab scope; clients cannot self-promote.

Classification: Project policy.
Priority: P1.

- [ ] AUTH-003-AC01: Operator seeds Aslab
- [ ] AUTH-003-AC02: Eligible registered user receives Asprak assignment through authorized import
- [ ] AUTH-003-AC03: Self-role modification and out-of-scope promotion fail
- [ ] AUTH-003-AC04: Duplicate NIM is rejected.

## LAB-001 — Aslab can add, view and manage laboratories for assigned courses, including name, physical location, coordinates and radius.

Classification: Mandatory.
Priority: P0.

- [ ] LAB-001-AC01: Aslab creates and edits a managed lab
- [ ] LAB-001-AC02: Required fields and coordinate bounds are validated
- [ ] LAB-001-AC03: Another course's lab cannot be changed.

## LAB-002 — Aslab can assign Praktikan and Asprak to managed labs using single insert.

Classification: Mandatory.
Priority: P0.

- [ ] LAB-002-AC01: Existing eligible accounts can be assigned
- [ ] LAB-002-AC02: Unregistered accounts cannot be assigned
- [ ] LAB-002-AC03: Duplicate/conflicting memberships are rejected
- [ ] LAB-002-AC04: Authorization is checked.

## LAB-003 — Aslab can transfer Praktikan between managed labs without moving schedules.

Classification: Mandatory.
Priority: P0.

- [ ] LAB-003-AC01: Transfer updates future eligibility atomically
- [ ] LAB-003-AC02: Historical attendance and bills remain linked to original sessions
- [ ] LAB-003-AC03: Schedule is unchanged.

## LAB-004 — Aslab can transfer Asprak within managed course scope.

Classification: Project policy.
Priority: P2.

- [ ] LAB-004-AC01: Source assignment is removed and destination assignment created atomically
- [ ] LAB-004-AC02: Future access follows assignment
- [ ] LAB-004-AC03: Historical audit identity is preserved
- [ ] LAB-004-AC04: Unrelated course denied.

## LAB-005 — Aslab configures laboratory location, attendance radius and grace period; configuration is persisted.

Classification: Mandatory.
Priority: P0.

- [ ] LAB-005-AC01: Valid settings persist and display on reload
- [ ] LAB-005-AC02: Invalid radius or duration rejected
- [ ] LAB-005-AC03: Asprak cannot change these settings
- [ ] LAB-005-AC04: Open-session snapshots remain unchanged.

## LAB-006 — Aslab configures a fixed per-incident fine amount per lab subject to payment-channel constraints.

Classification: Project policy.
Priority: P1.

- [ ] LAB-006-AC01: Valid supported integer IDR amount is saved
- [ ] LAB-006-AC02: Unsupported amount is rejected or configuration blocked pending verification
- [ ] LAB-006-AC03: Changes affect future first openings only.

## IMP-001 — Provide three distinct single/bulk import workflows and downloadable templates for labs, Praktikan and Asprak.

Classification: Mandatory.
Priority: P0.

- [ ] IMP-001-AC01: Each CSV template downloads separately
- [ ] IMP-001-AC02: Wrong template is rejected
- [ ] IMP-001-AC03: Each type is independently accessible
- [ ] IMP-001-AC04: Single insert remains available.

## IMP-002 — Preview parsed rows in an editable scrollable list, supporting acceptance, denial, corrections and missing-field entry.

Classification: Mandatory.
Priority: P0.

- [ ] IMP-002-AC01: Upload shows all rows and validation states
- [ ] IMP-002-AC02: Edit reruns validation
- [ ] IMP-002-AC03: Denied or invalid rows cannot be committed
- [ ] IMP-002-AC04: Review remains usable with multiple rows.

## IMP-003 — Validate CSV format, account eligibility, duplicates and managed-course scope before privileged commit.

Classification: Project policy.
Priority: P1.

- [ ] IMP-003-AC01: BOM and supported delimiters parse
- [ ] IMP-003-AC02: NIM keeps leading zeros
- [ ] IMP-003-AC03: Malformed headers fail
- [ ] IMP-003-AC04: Duplicates and conflicts are flagged
- [ ] IMP-003-AC05: Backend rejects manipulated client data.

## IMP-004 — Support partial import success, waiting-registration rows, explicit updates and idempotent retries.

Classification: Project policy.
Priority: P1.

- [ ] IMP-004-AC01: Mixed valid/invalid import saves valid rows only
- [ ] IMP-004-AC02: Waiting rows can be rechecked
- [ ] IMP-004-AC03: Retry does not duplicate assignments
- [ ] IMP-004-AC04: Existing records change only with explicit update
- [ ] IMP-004-AC05: Job summary matches outcomes.

## SCH-001 — Relevant users can view schedules and session details with course, class/lab, time and state.

Classification: Mandatory.
Priority: P0.

- [ ] SCH-001-AC01: Each role sees permitted schedules and details
- [ ] SCH-001-AC02: Unrelated private schedules are denied
- [ ] SCH-001-AC03: Empty and loading states appear
- [ ] SCH-001-AC04: Changes are reflected in real time.

## SCH-002 — Assigned Asprak can create, view, edit and remove eligible future schedules and sessions; Aslab monitors read-only.

Classification: Mandatory + policy.
Priority: P0.

- [ ] SCH-002-AC01: Assigned Asprak can manage future sessions
- [ ] SCH-002-AC02: Invalid intervals and resource conflicts rejected
- [ ] SCH-002-AC03: Unauthorized edits fail
- [ ] SCH-002-AC04: Historical sessions are protected.

## SCH-003 — Assigned Asprak can import department-provided semester sessions separately from Aslab membership imports.

Classification: Project policy.
Priority: P2.

- [ ] SCH-003-AC01: Session CSV template (BR-007) downloads; preview validates dates, times and assignment
- [ ] SCH-003-AC02: Accepted sessions persist
- [ ] SCH-003-AC03: Duplicate or overlapping rows fail
- [ ] SCH-003-AC04: Import does not change laboratory membership.

## SES-001 — Assigned Asprak opens and closes sessions; session state is synchronized between relevant users.

Classification: Mandatory.
Priority: P0.

- [ ] SES-001-AC01: Scheduled session opens once
- [ ] SES-001-AC02: Both accounts observe open state
- [ ] SES-001-AC03: Close blocks check-ins
- [ ] SES-001-AC04: Unassigned actor cannot change state
- [ ] SES-001-AC05: State persists after restart.

## SES-002 — Assigned Asprak can reopen an eligible closed session with an auditable reason within its original scheduled end and local day.

Classification: Project policy.
Priority: P1.

- [ ] SES-002-AC01: Eligible reopen succeeds with actor/time/reason
- [ ] SES-002-AC02: Reopening outside the window fails
- [ ] SES-002-AC03: Original start and policy retained
- [ ] SES-002-AC04: No duplicate initial opening push
- [ ] SES-002-AC05: Historical attendance retained.

## ATT-001 — Provide a dedicated attendance screen separate from session details with relevant session information and state.

Classification: Mandatory.
Priority: P0.

- [ ] ATT-001-AC01: Praktikan can navigate to attendance page
- [ ] ATT-001-AC02: Closed/unopened session does not allow attendance
- [ ] ATT-001-AC03: Open session displays the appropriate action and validation feedback.

## ATT-002 — Record attendance only for assigned Praktikan, open session, successful location validation and no prior attendance; use trusted backend validation.

Classification: Mandatory.
Priority: P0.

- [ ] ATT-002-AC01: Valid eligible request records one attendance with trusted time
- [ ] ATT-002-AC02: Closed, past-scheduled-end, unassigned, outside-radius or duplicate request fails
- [ ] ATT-002-AC03: Concurrent duplicate creates exactly one record
- [ ] ATT-002-AC04: Direct client writes denied.

## ATT-003 — Obtain fresh device location and enforce accuracy, distance and mock-location policy.

Classification: Mandatory + policy.
Priority: P0.

- [ ] ATT-003-AC01: Distance exactly radius accepted
- [ ] ATT-003-AC02: Greater rejected
- [ ] ATT-003-AC03: Accuracy above 50 m, missing accuracy, stale reading, explicit mock flag and missing coordinates fail. Run this on at least one real Android device early (V-006): some devices or emulators may omit accuracy, which this policy treats as a failure
- [ ] ATT-003-AC04: Permission/service/network errors show retry or settings guidance.

## ATT-004 — Praktikan sees own attendance and Asprak sees assigned roster with recorded times and statuses in real time.

Classification: Mandatory.
Priority: P0.

- [ ] ATT-004-AC01: Separate users observe same check-in without restart
- [ ] ATT-004-AC02: Own history survives restart
- [ ] ATT-004-AC03: Absent and excused statuses are distinguishable
- [ ] ATT-004-AC04: Unauthorized access denied.

## ATT-005 — Aslab can inspect individual attendance records read-only within managed labs.

Classification: Project policy.
Priority: P1.

- [ ] ATT-005-AC01: Managed roster opens
- [ ] ATT-005-AC02: Unmanaged roster denied
- [ ] ATT-005-AC03: Aslab cannot modify attendance.

## ATT-006 — Support rotating, server-signed QR attendance as an additional mechanism, retaining GPS checks.

Classification: Optional — selected.
Priority: P2.

- [ ] ATT-006-AC01: Valid current session token and eligible GPS pass
- [ ] ATT-006-AC02: Expired, tampered or wrong-session token fails
- [ ] ATT-006-AC03: Copied token alone cannot bypass location
- [ ] ATT-006-AC04: Repeated scan cannot duplicate attendance.

## ATT-007 — Specify audited Asprak GPS override, disabled unless lecturer explicitly authorizes it.

Classification: Conditional extension.
Priority: Blocked.

- [ ] ATT-007-AC01: With approval flag off all overrides fail
- [ ] ATT-007-AC02: If enabled, only assigned Asprak within open session and original grace window may override with reason
- [ ] ATT-007-AC03: Actor/time/student/exception logged
- [ ] ATT-007-AC04: Duplicate and approved-leave checks remain enforced.

## ATT-008 — Classify attendance as on time or late using original scheduled start plus snapshotted grace period.

Classification: Mandatory.
Priority: P0.

- [ ] ATT-008-AC01: At exact cutoff is on time
- [ ] ATT-008-AC02: Immediately after is late
- [ ] ATT-008-AC03: Trusted server time governs
- [ ] ATT-008-AC04: Reopening or editing lab settings does not reset cutoff.

## MAP-001 — Interactive MapLibre screen shows laboratory markers and current user position, updated while in use.

Classification: Mandatory.
Priority: P0.

- [ ] MAP-001-AC01: Map loads and displays known lab markers
- [ ] MAP-001-AC02: User marker follows device
- [ ] MAP-001-AC03: Tapping marker shows details
- [ ] MAP-001-AC04: Listener stops on leaving screen
- [ ] MAP-001-AC05: Permission denial is handled.

## MAP-002 — Map marker details display current and next practicum with name, class, time and status from Firestore.

Classification: Mandatory.
Priority: P0.

- [ ] MAP-002-AC01: Current and next sessions show correctly
- [ ] MAP-002-AC02: Changed schedule or state updates without restart
- [ ] MAP-002-AC03: No activity has an explicit empty state.

## LEA-001 — Praktikan submits a reason for an eligible session before scheduled start and monitors own request status.

Classification: Mandatory + policy.
Priority: P0.

- [ ] LEA-001-AC01: Valid reason before start creates one pending request
- [ ] LEA-001-AC02: Empty reason, unrelated session, duplicate or at/after start fails
- [ ] LEA-001-AC03: Rejected/withdrawn request cannot be resubmitted
- [ ] LEA-001-AC04: Status updates persist.

## LEA-002 — Use instructor-provided AI API for reason classification and sentiment analysis; store results alongside request.

Classification: Mandatory.
Priority: P0.

- [ ] LEA-002-AC01: Successful analysis saves and displays category and sentiment
- [ ] LEA-002-AC02: Response conforms to verified contract
- [ ] LEA-002-AC03: Neither field can automatically decide request
- [ ] LEA-002-AC04: API failure does not prevent request storage or review.

## LEA-003 — Assigned Asprak reviews reason and AI information and approves or rejects a pending request.

Classification: Mandatory.
Priority: P0.

- [ ] LEA-003-AC01: Assigned actor can decide pending request
- [ ] LEA-003-AC02: Unassigned actor and repeat decision denied
- [ ] LEA-003-AC03: Praktikan observes result in real time
- [ ] LEA-003-AC04: Missing AI output does not block decision.

## LEA-004 — Approved leave is excused absence, never present, and exempt from late fines; successful attendance auto-withdraws pending leave atomically.

Classification: Mandatory + policy.
Priority: P0.

- [ ] LEA-004-AC01: Approved request blocks attendance
- [ ] LEA-004-AC02: Pending request and check-in transaction yields present/late plus withdrawn
- [ ] LEA-004-AC03: Concurrent approval and attendance cannot both win
- [ ] LEA-004-AC04: Existing attendance blocks approval
- [ ] LEA-004-AC05: Absent without approved leave is not fined.

## FIN-001 — Create exactly one fine for each qualifying late attendance, linked to Praktikan, session and attendance.

Classification: Mandatory.
Priority: P0.

- [ ] FIN-001-AC01: Late event generates one linked bill with snapshotted nominal amount
- [ ] FIN-001-AC02: Concurrent retries cannot duplicate fine
- [ ] FIN-001-AC03: On-time, unexcused absence and excused absence generate none.

## FIN-002 — Praktikan views own fine list, nominal, session, state and detail; payment never changes attendance status.

Classification: Mandatory.
Priority: P0.

- [ ] FIN-002-AC01: Own bill is visible with correct amount
- [ ] FIN-002-AC02: Other student denied
- [ ] FIN-002-AC03: Payment success updates bill only
- [ ] FIN-002-AC04: Late status remains late.

## PAY-001 — Use Duitku Sandbox through trusted backend to create checkout for an owned unpaid fine; keep credentials server-side.

Classification: Mandatory.
Priority: P0.

- [ ] PAY-001-AC01: Eligible checkout returns provider URL
- [ ] PAY-001-AC02: Invalid ownership, paid bill or tampered amount denied
- [ ] PAY-001-AC03: No merchant secret in mobile bundle
- [ ] PAY-001-AC04: Actual sandbox checkout works.

## PAY-002 — Maintain payment attempts separately from fines; allow at most one active attempt with unique merchant order ID and gateway-compatible amount.

Classification: Mandatory + policy.
Priority: P0.

- [ ] PAY-002-AC01: Concurrent Pay taps reserve one attempt
- [ ] PAY-002-AC05: Creation timeout or unknown provider result leaves the attempt unresolved; no new payable attempt until the provider is queried
- [ ] PAY-002-AC02: Pending checkout reused
- [ ] PAY-002-AC03: Failed/expired retry after provider verification creates new ID
- [ ] PAY-002-AC04: Incompatible channel/amount cannot create transaction.

## PAY-003 — Verify payment callbacks and reconcile provider status before updating attempt and fine; process callbacks idempotently.

Classification: Mandatory.
Priority: P0.

- [ ] PAY-003-AC01: Invalid signature, unknown order or mismatched amount cannot settle
- [ ] PAY-003-AC02: Verified success settles once
- [ ] PAY-003-AC03: Duplicate callback is safe
- [ ] PAY-003-AC04: Late verified success reconciles
- [ ] PAY-003-AC05: Second distinct success flags reconciliation
- [ ] PAY-003-AC06: Client redirect alone never settles.

## PAY-004 — Display pending, success and failed outcomes and persistent history, including expired/reconciliation state where relevant.

Classification: Mandatory.
Priority: P0.

- [ ] PAY-004-AC01: History shows session, bill date, nominal, transaction time and status
- [ ] PAY-004-AC02: Updates in real time
- [ ] PAY-004-AC03: History survives restart
- [ ] PAY-004-AC04: Expired attempt shows actionable retry or check-status option.

## PAY-005 — Support lazy status reconciliation and manual check status without scheduled Cloud Functions.

Classification: Project policy.
Priority: P1.

- [ ] PAY-005-AC01: On app fine open/check status/retry, backend queries unresolved attempt as needed
- [ ] PAY-005-AC02: Local expiry never silently proves nonpayment
- [ ] PAY-005-AC03: Unavailable provider leaves attempt unresolved
- [ ] PAY-005-AC04: Paid fine cannot start another attempt.

## NOT-001 — Send targeted push notifications for first session opening, schedule changes and approval/rejection of leave.

Classification: Mandatory.
Priority: P0.

- [ ] NOT-001-AC01: Each event creates notification for relevant members or request owner
- [ ] NOT-001-AC02: Unrelated users receive none
- [ ] NOT-001-AC03: Reopen does not duplicate opening event
- [ ] NOT-001-AC04: Test delivery on supported device.

## NOT-002 — Send targeted push notifications for new fines, successful payments and failed or action-required payments.

Classification: Mandatory.
Priority: P0.

- [ ] NOT-002-AC01: Each event notifies bill owner
- [ ] NOT-002-AC02: Duplicates do not create duplicate logical notification
- [ ] NOT-002-AC03: Other accounts receive none
- [ ] NOT-002-AC04: Status remains available when notification denied.

## NOT-003 — Handle notification permissions, token lifecycle, failures and durable notification events.

Classification: Mandatory + policy.
Priority: P1.

- [ ] NOT-003-AC01: Denied permission does not block main workflows
- [ ] NOT-003-AC02: Logout/account change removes inappropriate token association
- [ ] NOT-003-AC03: Failed send is retryable
- [ ] NOT-003-AC04: Retry does not recreate business records
- [ ] NOT-003-AC05: No exactly-once delivery promise.

## DASH-001 — Aslab dashboard shows managed lab/praktikan counts, activity state, location, time and ongoing/upcoming schedules.

Classification: Mandatory.
Priority: P0.

- [ ] DASH-001-AC01: Seeded managed data produces correct counts and statuses
- [ ] DASH-001-AC02: Unmanaged data excluded
- [ ] DASH-001-AC03: Changes reflected from Firestore
- [ ] DASH-001-AC04: Empty state clear.

## DASH-002 — Show laboratory activity and financial history with day, week and month filters.

Classification: Mandatory.
Priority: P0.

- [ ] DASH-002-AC01: Known date fixtures yield correct filtered records and verified paid totals
- [ ] DASH-002-AC02: Unpaid/failed excluded from collected revenue
- [ ] DASH-002-AC03: Asia/Jakarta boundaries correct
- [ ] DASH-002-AC04: Managed scope enforced.

## UX-001 — Use responsive Flexbox, clear navigation, forms and Modal or Bottom Sheet, consistent role-aware interface and meaningful states.

Classification: Mandatory.
Priority: P0.

- [ ] UX-001-AC01: Three role journeys navigable
- [ ] UX-001-AC02: Form validation visible
- [ ] UX-001-AC03: Confirmation uses modal/bottom sheet where appropriate
- [ ] UX-001-AC04: Loading, empty, offline, unavailable and success states rendered
- [ ] UX-001-AC05: Android back and keyboard usable.

## DATA-001 — Persist operational data in Firestore, synchronize relevant users and protect data through Security Rules and trusted backend.

Classification: Mandatory.
Priority: P0.

- [ ] DATA-001-AC01: Separate accounts observe updates
- [ ] DATA-001-AC02: Reload retains committed data
- [ ] DATA-001-AC03: Forbidden writes and reads denied
- [ ] DATA-001-AC04: Backend verifies identity/scope on every privileged request
- [ ] DATA-001-AC05: Failures never imply false success.

## DATA-002 — Protect historical records and use consistent time, privacy and audit conventions.

Classification: Project policy.
Priority: P1.

- [ ] DATA-002-AC01: Archived referenced lab/session retains history
- [ ] DATA-002-AC02: Timestamp displayed in Asia/Jakarta
- [ ] DATA-002-AC03: Protected audit records cannot be edited by clients
- [ ] DATA-002-AC04: Private leave/location/payment data access scoped.

## ENV-001 — Use Expo Android development, Firebase Spark Auth/Firestore/FCM, external Express backend, MapLibre and Duitku Sandbox without required Blaze or real funds.

Classification: Project constraint.
Priority: P0.

- [ ] ENV-001-AC01: Android development build runs
- [ ] ENV-001-AC02: Backend and sandbox reachable
- [ ] ENV-001-AC03: No required Cloud Functions or Storage
- [ ] ENV-001-AC04: No live payment credentials
- [ ] ENV-001-AC05: External secrets absent from repository
- [ ] ENV-001-AC06: Quota/hosting failures handled.

## Cross-feature release demonstrations

- [ ] E2E-01: Aslab creates course-scoped lab and imports members; Asprak imports semester sessions; student sees only assigned schedule.
- [ ] E2E-02: Asprak opens; eligible student attends; invalid location and duplicate attempts fail; live roster updates; Asprak closes and eligible audited reopen retains original cutoff.
- [ ] E2E-03: Submit leave; AI succeeds or fails; concurrent check-in/approval yields one valid outcome; approved absence creates no fine.
- [ ] E2E-04: Late check-in generates one bill; sandbox payment failure/expiry and verified retry; callback replay; history and collected revenue correct; attendance unchanged.
- [ ] E2E-05: Map shows live user and lab activity; targeted push for session/schedule/leave/fine/payment; denied permissions do not cause false success.
- [ ] E2E-06: Across all roles, validate authorization, persistence after restart, responsive screens and error states.
- [ ] E2E-07: Selected QR flow retains GPS and rejects invalid token.

Conditional ATT-007 remains BLOCKED until lecturer approval; verify the disabled state regardless. It must never be counted as an unmet mandatory PDF requirement. External integration tests cannot pass based solely on mocks.

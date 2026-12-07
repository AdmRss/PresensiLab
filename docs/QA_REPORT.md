# QA report: P0 and P1 requirements

**Date:** 7 Dec 2026 · **Baseline:** slices 01–12 on `main` (last code commit `957c72e`, before this report)
**Scope:** every P0 and P1 requirement in [REQUIREMENTS.md](REQUIREMENTS.md), plus LAB-004 (P2, built in slice 13 because the PDF asks for it, D-037). Other P2 and Blocked-tier items (SCH-003, ATT-006, ATT-007) are out of scope.

## How to read this

| Status | Meaning |
|---|---|
| **pass** | Covered by automated tests (listed) **and** by the owner's manual run on 7 Dec 2026 against Firebase project `presensilab`. |
| **pass-manual** | Only the owner's manual run is evidence; no automated test covers the behaviour (usually pure UI). |
| **blocked** | Cannot be verified because an external dependency is unavailable; the fallback is verified. |
| **deferred** | Postponed by an approved decision. |

- **Manual evidence:** the owner's statement that slices 01–10 were verified manually on the real project on 7 Dec 2026 (Android emulator, dev build, backend through ngrok, Duitku Sandbox). This report does not add details that run did not record.
- **Slice 11/12 polish:** the changes in commits `ead76b8` and `957c72e` were made after that run. They still need the owner's re-check after rebuilding the dev client (checklist in the slice 11/12 hand-over).
- **Mocks:** tests that use a mocked adapter (Duitku, AI, FCM) prove our logic only, never the integration (CLAUDE.md).

Test locations:
- backend unit tests: `backend/tests/unit/`
- backend emulator tests: `backend/tests/emulator/` (Auth + Firestore emulators)
- mobile tests: `mobile/src/**/*.test.ts` (jest)

## Requirement status

| Req | Tier | Status | Automated evidence | Notes / limitations |
|---|---|---|---|---|
| AUTH-001 | P0 | pass | emulator `api.test.ts` (POST /profiles/initialize; missing and forged token → 401); mobile `auth/validation.test.ts` | |
| AUTH-002 | P0 | pass | emulator `rules.test.ts` (scoped reads per role, cross-course denied); `api.test.ts`, `imports.test.ts` (other course → 403) | |
| AUTH-003 | P1 | pass | `rules.test.ts` (no client writes; backend-only collections); `api.test.ts` (insert only within managed scope) | Aslab is provisioned only by `backend/scripts/seed.ts` (D-001). Identity evidence policy V-007 still open. |
| LAB-001 | P0 | pass | `api.test.ts` (labs create/edit/archive, code index); unit `schemas.test.ts`; mobile `labFormModel.test.ts` | |
| LAB-002 | P0 | pass | `api.test.ts` ("single insert (Praktikan and Asprak)", "Asprak lifecycle action") | |
| LAB-003 | P0 | pass | `api.test.ts` (POST /memberships/:id/transfer); `sessions.test.ts` ("Praktikan transfer is prospective") | |
| LAB-004 | P2 | pass (automated only) | `api.test.ts` ("POST /assignments/:id/transfer (LAB-004, D-037)": atomic move, audit, old-lab session → 403, new-lab session allowed, history unchanged, unfinished-session block, other course → 403); `rules.test.ts` (transferred Asprak reads the new lab only) | Built in slice 13 (D-037). **Not yet checked manually**: becomes pass once the owner has run it on the emulator. |
| LAB-005 | P0 | pass | unit `schemas.test.ts` (radius ≥ 50, grace 0–60); `api.test.ts` | |
| LAB-006 | P1 | pass | unit `schemas.test.ts` (Rp10.000–Rp1.000.000, D-036); `api.test.ts` (edit below minimum → 400); `sessions.test.ts` (fine snapshot at first open) | Minimum Rp10.000 per D-036 (V-004 partly resolved). Duitku per-channel expiry limits unverified. Labs created before D-036 keep stored amounts. |
| IMP-001 | P0 | pass | mobile `imports.test.ts` (template headers); emulator `imports.test.ts` (lab, Praktikan, Asprak imports) | "Unduh template" uses the Android share sheet; what the user can save to depends on installed apps. |
| IMP-002 | P0 | pass | emulator `imports.test.ts` (review rows, PATCH edit); `rules.test.ts` (import jobs readable only by the course's Aslab); mobile `imports.test.ts` (chips, DecisionToggle, filters) | |
| IMP-003 | P1 | pass | unit `imports.test.ts` (row states, client status fields rejected); mobile `imports.test.ts` (CSV: BOM, delimiters, decimal comma, headers, 500-row cap) | |
| IMP-004 | P1 | pass | emulator `imports.test.ts` ("commit (IMP-004)": partial success, idempotent repeat and concurrent commit, explicit update, waiting → recheck) | Waiting rows may be denied (D-035). |
| SCH-001 | P0 | pass | mobile `sessions.test.ts` (schedule helpers, phase); `rules.test.ts` (sessions readable by assigned users) | |
| SCH-002 | P0 | pass | `sessions.test.ts` ("POST /sessions (SCH-002)", "edit and archive"); unit `sessions.test.ts` (intervals) | |
| SES-001 | P0 | pass | `sessions.test.ts` ("open, close, reopen") | |
| SES-002 | P1 | pass | `sessions.test.ts` (reopen same day before scheduled end, with reason) | |
| ATT-001 | P0 | pass-manual | — (screen layout) | Dedicated `presensi/[sessionId]` screen. |
| ATT-002 | P0 | pass | `sessions.test.ts` (POST /sessions/:id/attendance: member, open session, single record); `rules.test.ts` | |
| ATT-003 | P0 | pass | unit `attendance.test.ts` (assessReading: accuracy, distance, mock flag); mobile `location/fix.test.ts` | **No real-device GPS testing** (V-006): verified with emulator locations only; thresholds remain provisional. |
| ATT-004 | P0 | pass | `rules.test.ts` (own attendance, Asprak roster); mobile `sessions.test.ts` (roster) | |
| ATT-005 | P1 | pass | `rules.test.ts` (Aslab reads attendance of managed course, read-only) | |
| ATT-008 | P0 | pass | unit `attendance.test.ts` (classify); `sessions.test.ts` (server time, snapshotted grace) | |
| MAP-001 | P0 | pass-manual | mobile `map.test.ts` covers only the initial camera | MapLibre rendering and live user position checked manually on the emulator only. |
| MAP-002 | P0 | pass | mobile `map.test.ts` (labActivity: current/next session) | |
| LEA-001 | P0 | pass | `leave.test.ts` (POST /sessions/:id/leave, cutoff); mobile `leave.test.ts` (eligible sessions) | |
| LEA-002 | P0 | **blocked** | `leave.test.ts` ("AI analysis: supporting information only", mocked analyzer); unit `adapters.test.ts` | **Provider gateway outage (D-031, Cloudflare 502 on chat completions).** The verified fallback: the request is saved, `aiStatus` = failed, the Asprak decides without AI, retry available. Mocked tests are not integration evidence. Re-test before the demo. |
| LEA-003 | P0 | pass | `leave.test.ts` (POST /leave/:id/decision) | Setujui now asks for confirmation (slice 11, not yet re-checked manually). |
| LEA-004 | P0 | pass | `leave.test.ts` (approval → excused, no fine; attendance withdraws pending leave; race has exactly one winner) | |
| FIN-001 | P0 | pass | `sessions.test.ts` (exactly one fine per late attendance, atomic) | |
| FIN-002 | P0 | pass | `rules.test.ts` (own fines only); mobile `payments.test.ts` | |
| PAY-001 | P0 | pass | `payments.test.ts` (checkout, mocked gateway); unit `adapters.test.ts` (D-029 signatures) | Integration evidence is the owner's Duitku Sandbox payment of Rp10.000 on 7 Dec 2026 (D-036). |
| PAY-002 | P0 | pass | `payments.test.ts` (one active attempt, unique order ID, creation timeout → `creating`) | |
| PAY-003 | P0 | pass | `payments.test.ts` (POST /webhooks/duitku: signature, reconciliation, idempotent) | Live callbacks depend on the laptop and ngrok being up (D-027). |
| PAY-004 | P0 | pass | mobile `payments.test.ts` (paymentHistory, canPay/reusableUrl) | |
| PAY-005 | P1 | pass | `payments.test.ts` (POST /fines/:id/check-status, D-030 rules) | |
| NOT-001 | P0 | pass | `push.test.ts` (session pushes to the lab's participants; leave decision to owner); unit `push.test.ts`; mobile `push.test.ts` (taps) | FCM delivery checked on the emulator only. |
| NOT-002 | P0 | pass | `push.test.ts` (owner pushes: new fine, payment success/failure) | **Push on payment-link expiry (D-034) is untested on a device**: it fires only when expiry is detected lazily. |
| NOT-003 | P1 | pass | `push.test.ts` (PUT/DELETE /devices/token, token lifecycle); `rules.test.ts` (tokens not client-writable) | Retry of failed sends deferred to P2 (D-025); failures are logged only. |
| DASH-001 | P0 | pass | mobile `dashboard.test.ts` (aggregation); `rules.test.ts` (date-bounded scoped dashboard queries) | |
| DASH-002 | P0 | pass | mobile `dashboard.test.ts` (WIB day/week/month bounds, Monday start, paid fine counted once by paidAt) | Needs the three composite indexes deployed (see slice 10 deploy command). |
| UX-001 | P0 | pass-manual | mobile `api.test.ts` (network error text); `time.test.ts` (date field) | Audit below. Slice 11 polish (keyboard, chip rows, confirmations) needs re-check after rebuild. |
| DATA-001 | P0 | pass | `rules.test.ts` (deny-by-default, scoped reads, no client writes) | |
| DATA-002 | P1 | pass | `sessions.test.ts` (policy snapshot; history unchanged by transfer and lab edits); audit entries asserted in `api.test.ts` / `imports.test.ts` | |
| ENV-001 | P0 | pass | unit `config.test.ts` (server refuses to start in production with a mock payment/AI adapter) | Spark plan only (Auth, Firestore, FCM). Backend runs on the owner's laptop via ngrok (D-027). |

**Totals (45 rows):**

| Status | Count | Requirements |
|---|---|---|
| pass | 41 | all others (LAB-004 on automated evidence only, see its row) |
| pass-manual | 3 | ATT-001, MAP-001, UX-001 |
| blocked | 1 | LEA-002 |
| deferred | 0 | — |

## Known limitations

1. **AI gateway outage (D-031):** LEA-002 cannot pass until the provider gateway answers chat completions; the fallback works.
2. **No real-device GPS (V-006):** all location checks used emulator locations; campus accuracy and thresholds are unverified.
3. **Push on payment expiry untested (D-034):** it depends on lazy expiry detection and was not observed on a device.
4. **Android emulator only:** no physical Android device was tested (the owner has none).
5. **Duitku:** sandbox only; per-channel expiry limits unverified (V-004).
6. **Hosting:** backend availability depends on the owner's laptop and the ngrok static domain (D-027).
7. **Test tooling:**
   - The emulator race test "approval racing a check-in" needed a 60 s timeout under full-suite load.
   - `npm run test:emulator` sometimes failed to load every file ("Vitest failed to find the runner", "no tests"). Root cause found in slice 13: on Windows, when the shell's working directory has a lowercase drive letter (`d:\PresensiLab\backend`), Vitest normalizes it to `D:/` and loads itself twice. Run the suite from a working directory with an uppercase drive letter (e.g. PowerShell `Set-Location 'D:\PresensiLab\backend'`). This is tooling, not product behaviour.

## UX-001-AC04/AC05 audit (slice 11)

- **States:** every route in `mobile/app/` that reads data shows loading (Skeleton), error (Banner) and empty (EmptyState or an empty-list text). Two gaps fixed in slice 11:
  - lab detail (Praktikan, Asprak and session lists): the empty message also appeared when loading failed;
  - Tinjau impor: the "no rows for this filter" message, same issue.
- **Android back:** every stack screen has an AppBar back button, and native-stack handles hardware back. Every BottomSheet closes on back (`onRequestClose`) except while its own command is running (`dismissable={!running}`), so a command can't be abandoned silently.
- **Keyboard:** Expo apps on Android are edge-to-edge, so the window does not resize for the keyboard. Slice 11 added `KeyboardAvoidingView behavior="padding"` (`Screen keyboard`) to the 8 form screens:
  - login, register, complete-profile;
  - ajukan-izin;
  - new lab, edit lab;
  - the Asprak and Aslab session screens (roster search).

  BottomSheet already used it. Not yet re-checked on a rebuilt client.
- **Confirmation (AC03):** Setujui and Tolak izin, close/reopen session, archive, and import commit each confirm in a BottomSheet.

## Security spot-check (7 Dec 2026)

- **Routes:** `requireAuth` (Firebase ID token via `verifyIdToken`; the UID comes only from the token) is mounted on the `/api/v1` router before every module router. The only routes outside it:
  - `GET /healthz` (liveness);
  - `POST /api/v1/webhooks/duitku` (verified by Duitku signature);
  - `GET /payments/return` (browser return page; settles nothing).

  `api.test.ts` asserts 401 for missing and forged tokens.
- **Firestore rules:** deny by default. There is no catch-all match and no `allow write/create/update/delete` anywhere; only scoped reads, each covered in `rules.test.ts`.
- **Mobile:** the only `process.env` use is `mobile/src/lib/env.ts`, and only for `EXPO_PUBLIC_*` values (Firebase web config, API base URL, emulator flags). No Duitku, AI or service-account values are referenced.
- **Repository:** tracked env files are only `backend/.env.example` and `mobile/.env.example`. `google-services.json`, `.env*` and service-account JSON are gitignored, and git history shows none was ever committed.

## Check results (final run, 7 Dec 2026)

| Project | Check | Result |
|---|---|---|
| mobile | `npm run typecheck` | clean |
| mobile | `npm run lint` | clean |
| mobile | `npm test` | 13 suites, 91/91 passed |
| mobile | `npx expo-doctor` | 20/20 passed |
| backend | `npm run typecheck` | clean |
| backend | `npm run lint` | clean |
| backend | `npm test` | 8 files, 77/77 passed |
| backend | `npm run build` | clean |
| backend | `npm run test:emulator` | 7 files, 170/170 passed (after one "no tests" load failure, see limitation 7) |

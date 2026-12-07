# PresensiLab

PresensiLab is an Android app for practicum lab attendance at the course level, with three roles per course:
- **Praktikan** (student) checks in by GPS, requests leave (izin) and pays late fines.
- **Asprak** (lab assistant) schedules and opens sessions, watches the live roster and decides leave requests.
- **Aslab** (lab coordinator) manages labs, imports people by CSV, moves Praktikan and Asprak between labs, and monitors attendance and fines.

Lateness is decided by the server clock. A late check-in creates a fixed per-lab fine, paid through the Duitku Sandbox.

The specifications are in [`docs/`](docs/); rules for AI coding agents are in [`CLAUDE.md`](CLAUDE.md).

## Architecture

```
 Android app (Expo dev build / release APK)
   │  Firebase Auth (sign up / in / out)          ┐
   │  Firestore scoped reads + listeners          ├─ Firebase Spark: Auth, Firestore, FCM
   │                                              ┘   (no Cloud Functions, no Storage)
   │  every mutation: HTTPS + Bearer <Firebase ID token>
   ▼
 ngrok static HTTPS domain ──► Express API on the laptop (port 3000)
                                 │  Firebase Admin SDK: one transaction per command
                                 │  FCM push after commit
                                 ├─► Duitku Sandbox (POP createInvoice, transactionStatus, callback)
                                 └─► Leave AI gateway (OpenAI-compatible; currently down, fallback active, D-031)
 Map tiles: OpenFreeMap (MapLibre React Native)
```

- **The app writes nothing to Firestore.** It signs in with Firebase Auth, reads only what `firestore.rules` allows (deny by default) and sends every change to the API.
- **The API is the only writer.** It derives the user from the verified ID token, re-reads the scope documents inside each transaction, and decides lateness from server time.
- **Success is shown only from committed data.** Attendance and payment results come from a committed API result or listener data, never from optimistic UI.

## Repository layout

| Path | Contents |
|---|---|
| `mobile/app/` | Expo Router routes: `(auth)`, `praktikan/`, `asprak/`, `aslab/`, and shared screens (`presensi/`, `bukti/`, `tagihan`, `izin`, `peta`, …) |
| `mobile/src/` | `features/` (auth, scope, sessions, location, leave, payments, imports, labs, dashboard, map, push), `components/`, `lib/` (API client, Firebase, time), `theme/tokens.ts` |
| `backend/src/` | `modules/<domain>` (routes → service → repository), `adapters/` (Duitku, AI, FCM), `middleware/` (auth, validation, errors), `lib/` (config, clock, scope, audit, events) |
| `backend/scripts/` | `seed.ts` (operator seeding of an Aslab), `seed-demo.ts` + `demoData.ts` + `demo-labs.json` (demo data) |
| `backend/tests/` | `unit/` (Vitest) and `emulator/` (API and rules tests against the Firebase emulators) |
| root | `firebase.json` (Emulator Suite), `firestore.rules`, `firestore.indexes.json` |
| `docs/` | specifications, decisions, QA report, demo script, code walkthrough |

## Requirements

- Node 24
- JDK 17+
- Android SDK with adb
- ngrok with a free static domain
- the Firebase project config files described below

## Environment variables

Copy each `.env.example` to `.env` in the same folder and fill it in. `.env` files are gitignored; never commit them, `google-services.json` or a service-account JSON.

**`backend/.env`**

| Variable | Purpose |
|---|---|
| `NODE_ENV`, `PORT` | `development`; port 3000 |
| `FIREBASE_PROJECT_ID`, `FIREBASE_CLIENT_EMAIL`, `FIREBASE_PRIVATE_KEY` | service-account fields (Admin SDK) |
| `FIRESTORE_EMULATOR_HOST`, `FIREBASE_AUTH_EMULATOR_HOST` | emulator mode only |
| `PUBLIC_BASE_URL` | the ngrok static domain (Duitku callback and return URLs) |
| `AI_BASE_URL`, `AI_API_KEY`, `AI_MODEL` | leave-analysis gateway |
| `DUITKU_MERCHANT_CODE`, `DUITKU_API_KEY` | Duitku Sandbox |
| `SEED_DEMO_PASSWORD`, `SEED_EMAIL_BASE` | demo seeder only |

**`mobile/.env`.** Every `EXPO_PUBLIC_*` value is public and bundled into the app.

| Variable | Purpose |
|---|---|
| `EXPO_PUBLIC_FIREBASE_API_KEY`, `_AUTH_DOMAIN`, `_PROJECT_ID`, `_STORAGE_BUCKET`, `_MESSAGING_SENDER_ID`, `_APP_ID` | Firebase **Web** app config |
| `EXPO_PUBLIC_API_BASE_URL` | the ngrok domain, or `http://10.0.2.2:3000` for the emulator |
| `EXPO_PUBLIC_USE_FIREBASE_EMULATORS`, `EXPO_PUBLIC_EMULATOR_HOST` | local emulator mode |

`mobile/google-services.json` (Firebase Android app, package `app.presensilab`) is required for the build and for FCM.

## Running the system

**API features need the backend and ngrok running.** Sign-in and reading data work without them; any change does not, including presensi, izin, payment, lab edits, imports and transfers. The app then shows "Tidak dapat terhubung ke server".

```powershell
# 1. Backend on http://localhost:3000
cd backend
npm install
npm run dev

# 2. Public HTTPS, in a second terminal (once: ngrok config add-authtoken <token>)
ngrok http --url=<your-static-domain>.ngrok-free.app 3000
# check: https://<your-static-domain>.ngrok-free.app/healthz

# 3. Mobile dev build (first time, or after native changes), then Metro on 8081
cd mobile
npm install
npm run android      # expo run:android: builds and installs the dev client
npm start            # expo start --dev-client
```

**Local emulators** (no real project):
- Run `npx firebase-tools@15 emulators:start --project demo-presensilab`. This starts Auth on 9099, Firestore on 8080 and the UI on 4000.
- Use the emulator block in `backend/.env`.
- Set `EXPO_PUBLIC_USE_FIREBASE_EMULATORS=true` in `mobile/.env`.

## Seeding

There are two seeders:
- `npm run seed` ([`backend/scripts/seed.ts`](backend/scripts/seed.ts)) is the operator path that grants a real Aslab their course scope (D-001).
- `npm run seed:demo` ([`backend/scripts/seed-demo.ts`](backend/scripts/seed-demo.ts)) creates the demo data for course `MIK1624502`, through the same service functions the API uses.

`seed:demo` creates:
- 3 labs from `backend/scripts/demo-labs.json`;
- 1 Aslab, 3 Asprak, 10 Praktikan, and 1 extra Asprak for the transfer demo;
- a session today and another tomorrow in each lab.

**Before running it against the real project:**
1. Replace the `TODO` entries in `backend/scripts/demo-labs.json` with the real labs. The first lab is the demo lab, with a 1-minute grace period.
2. Fill `SEED_DEMO_PASSWORD` and `SEED_EMAIL_BASE` in `backend/.env`. Accounts get Gmail plus-addresses on that base.

```powershell
cd backend
npm run seed:demo -- --project <firebase-project-id> --start-in 14
```

**Behaviour:**
- `--project` must equal `FIREBASE_PROJECT_ID`.
- With emulator hosts set, the seeder refuses unless you add `--emulator`.
- It is add-only and idempotent: a re-run reuses what exists.
- It writes the account table to `docs/DEMO_ACCOUNTS.local.md` (gitignored). The password is never printed.

## Installing the release APK

The APK is built locally and is not committed (`*.apk` is gitignored). The build:
- inlines `mobile/.env` at build time (real project, emulators off, API base URL = the ngrok domain);
- is signed with the standard Android debug key, which is enough for sideloading.

```powershell
cd mobile
npx expo prebuild --platform android --no-install
cd android
.\gradlew.bat assembleRelease
# output: mobile\android\app\build\outputs\apk\release\app-release.apk
adb -s emulator-5554 install -r app\build\outputs\apk\release\app-release.apk
```

To go back to the dev client, run `npx expo run:android --device emulator-5554` from `mobile/`. Both builds share the package name and signing key, so each one replaces the other.

## Paying a fine in the Duitku Sandbox

1. Praktikan → **Tagihan** → tap the fine → **Bayar**. The Duitku page opens in the browser.
2. Pick a channel, for example a BCA virtual account, and note the VA number.
3. Pay it on the Duitku sandbox demo page: <https://sandbox.duitku.com/payment/demo/demosuccesstransaction.aspx>.
4. Duitku calls `POST /api/v1/webhooks/duitku` through ngrok. The API verifies the signature and amount, then settles the payment and the fine in one transaction.
5. Back in the app, the fine shows **LUNAS** and a "Pembayaran berhasil" push arrives. If the callback is late, tap **Cek status**.

Returning to the app from the browser never settles a payment by itself (`GET /payments/return` is informational).

## Checks

```powershell
cd mobile;  npm run typecheck; npm run lint; npm test; npx expo-doctor
cd backend; npm run typecheck; npm run lint; npm test; npm run build
cd backend; npm run test:emulator   # API and rules tests on the Firebase emulators
```

On Windows, run the backend tests from a path with an upper-case drive letter (`D:\PresensiLab\backend`); a lower-case `d:\` working directory makes Vitest load itself twice (QA_REPORT, limitation 7).

## Known limitations

See [`docs/QA_REPORT.md`](docs/QA_REPORT.md) for the full list:
- **Leave AI:** the AI gateway is down (D-031). The leave request is saved, the analysis shows "AI tidak tersedia" with a retry, and the Asprak decides without it.
- **GPS:** thresholds were tested only with emulator locations, not on campus with a real device.
- **Android only:** tested on emulators only; no physical device.
- **Duitku:** sandbox only.
- **Push:** sent after commit with no retry. The in-app status is authoritative.
- **Hosting:** the backend runs on the owner's laptop, so the app needs the laptop and ngrok online.

## Documentation

| Document | Contents |
|---|---|
| [REQUIREMENTS](docs/REQUIREMENTS.md), [BUSINESS_RULES](docs/BUSINESS_RULES.md), [ACCEPTANCE_CRITERIA](docs/ACCEPTANCE_CRITERIA.md), [PRD](docs/PRD.md) | what the system must do |
| [ARCHITECTURE](docs/ARCHITECTURE.md), [ARCHITECTURE_DECISIONS](docs/ARCHITECTURE_DECISIONS.md), [DATA_MODEL](docs/DATA_MODEL.md), [API_CONTRACTS](docs/API_CONTRACTS.md) | how it is built |
| [DECISIONS](docs/DECISIONS.md) | decision log (D-001 … D-037) |
| [DESIGN](docs/DESIGN.md) | visual design system |
| [QA_REPORT](docs/QA_REPORT.md) | requirement status, limitations, check results |
| [DEMO_SCRIPT](docs/DEMO_SCRIPT.md) | timed demo walkthrough and pre-demo checklist |
| [CODE_WALKTHROUGH](docs/CODE_WALKTHROUGH.md) | per-feature code walkthrough (Indonesian) |

# PresensiLab: rules for AI coding agents

Android-only Expo app (`mobile/`) and Express + Firebase Admin API (`backend/`). Two separate npm projects, no monorepo tooling. Deadline: Wed 9 Dec 2026. Build P0 with its P1 safeguards; P2 only after all of those pass.

## Before changing anything
- Read the specs in `docs/` before changing behaviour: REQUIREMENTS, BUSINESS_RULES, ACCEPTANCE_CRITERIA, DECISIONS, PRD, ARCHITECTURE, ARCHITECTURE_DECISIONS, DATA_MODEL, API_CONTRACTS, DESIGN. Do not change approved business rules. If the specs conflict with each other, raise the conflict; do not resolve it silently.
- Read `docs/DESIGN.md` before building any UI. `docs/design/stitch/` is a visual reference only: never copy its HTML/Tailwind code. Where Stitch and DESIGN.md disagree, DESIGN.md wins.
- Never modify `docs/` specs, Stitch files or `docs/sources/` (lecturer PDF).
- docs/ may only be changed when the owner explicitly instructs it.
- `mobile/src/theme/tokens.ts` is the single theme file. Don't add colors there without updating DESIGN.md.
- `mobile/AGENTS.md` has the Expo-specific workflow. Use the SDK 58 versioned docs; do not trust memory for Expo APIs.

## Hard rules
- **E2E uses only the emulators and your own Metro/backend ports.** Never reload or drive the owner's dev client and never call the real Firebase project. If unavoidable, stop and ask the owner.
- **No Cloud Functions and no Firebase Storage.** Firebase Spark: Auth, Firestore, FCM only.
- **No client-side domain writes.** The app writes nothing to Firestore. It uses Firebase Auth directly (sign up, sign in, sign out) and does scoped reads and listeners. Every mutation (including profile init and device tokens) is an Express command with `Authorization: Bearer <ID token>`.
- **Never trust the client's role, amount, time or actor id.** The backend derives the UID from the verified token and re-reads scope documents inside the transaction. Server time decides lateness.
- **Never show attendance or payment success without a committed backend result.** No optimistic success, and no Toast for these; a Stamp appears only after the API returns success. A browser redirect never settles a payment.
- **Never fabricate Duitku or lecturer-AI request/response formats, signatures or credentials.** They are blocked on V-002 and V-003 until the real contracts arrive.
- **Mocks only in tests.** Adapters (`backend/src/adapters`) get test-only mocks. Mocks never count as integration evidence, and the server must refuse to start in production with a mock payment or AI adapter configured.
- **All UI text is Indonesian** (Praktikan, Asprak, Aslab, izin, presensi). Times are WIB, money is `Rp10.000`, data uses DM Mono.
- No server credentials in the mobile app. `EXPO_PUBLIC_*` values are public.
- Never commit `.env*` (only `.env.example`), `google-services.json` or service-account JSON.

## Backend conventions (docs/ARCHITECTURE.md §3, docs/API_CONTRACTS.md)
- `src/modules/<domain>`: route (Zod validation, unknown fields rejected), then service (rules and transactions), then repository (queries).
- `src/adapters`: Duitku, AI and FCM behind interfaces. `src/middleware`: auth, validation, errors. `src/lib`: Admin SDK, config, clock.
- No external call, FCM send or random ID generation inside a Firestore transaction callback. Push is sent after commit; failures are logged only.
- Deterministic IDs: `{sessionId}_{uid}` for attendance, leave and fines; `{courseId}_{uid}` for student memberships; `{labId}_{uid}` for assistant assignments.
- Routes live under `/api/v1`; `GET /healthz` has no prefix. Error shape: `{ error: { code, message, fieldErrors? } }`.
- No secrets, tokens or private payloads in logs or error messages.

## Mobile conventions
- Expo Router routes in `mobile/app/`; everything else in `mobile/src/` (features, components, lib, theme).
- `android/` and `ios/` are generated (Continuous Native Generation) and gitignored. Configure native code only through `app.json` and config plugins. A dev build is required (MapLibre); Expo Go is not the target.
- Install Expo packages with `npx expo install`.
- TypeScript is pinned to ~6.0 in both projects because typescript-eslint does not support 7.x yet.
- `mobile/tsconfig.json` maps `@firebase/auth` to its React Native typings so `getReactNativePersistence` type-checks; at runtime Metro already resolves the RN build.
- `firestore.rules` is deny-by-default. Open only the scoped reads listed in docs/DATA_MODEL.md §3, each with an Emulator test. If a query can't be proven safe, make it an API endpoint.

## Before committing
Run these and report the exact results:
- `mobile`: `npm run typecheck`, `npm run lint`, `npm test`, `npx expo-doctor`
- `backend`: `npm run typecheck`, `npm run lint`, `npm test`, `npm run build`

Check `git status` for secrets. Do not push unless asked.

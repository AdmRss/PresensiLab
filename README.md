# PresensiLab

Android app for practicum lab attendance, leave and fines (Praktikan, Asprak, Aslab). The specifications are in [`docs/`](docs/); rules for AI agents are in [`CLAUDE.md`](CLAUDE.md).

| Part | Stack |
|---|---|
| `mobile/` | Expo SDK 58 (React Native 0.88), Expo Router, TypeScript, Firebase JS SDK (Auth + Firestore reads), expo-notifications, expo-location, MapLibre |
| `backend/` | Node 24, Express 5, TypeScript, Firebase Admin SDK. Runs locally, exposed over HTTPS through an ngrok static domain (D-027) |
| root | `firebase.json` (Emulator Suite), `firestore.rules` (deny by default), `firestore.indexes.json` |

## Setup

Requirements: Node 24 (>= 24.3), JDK 17+, Android SDK and adb.

```sh
cd backend && npm install && cp .env.example .env    # fill in FIREBASE_* or use the emulator block
cd ../mobile && npm install && cp .env.example .env  # fill in EXPO_PUBLIC_FIREBASE_* from the Firebase Web app
# put google-services.json (Firebase Android app, package app.presensilab) in mobile/
```

## Run

```sh
# Firebase emulators (Auth 9099, Firestore 8080, UI 4000), no Firebase login needed:
npx firebase-tools@15 emulators:start --project demo-presensilab

# Backend on http://localhost:3000 (GET /healthz):
cd backend && npm run dev

# Mobile dev build on a connected device or emulator, then the dev server:
cd mobile && npm run android
cd mobile && npm start
```

## Public HTTPS (ngrok)

The backend is not hosted; for a physical device and Duitku callbacks it is exposed through an ngrok static domain (D-027):

```sh
# once: install ngrok, run `ngrok config add-authtoken <token>`, claim the free static domain in the ngrok dashboard
cd backend && npm run dev
ngrok http --url=<your-static-domain>.ngrok-free.app 3000
# mobile/.env: EXPO_PUBLIC_API_BASE_URL=https://<your-static-domain>.ngrok-free.app
```

The app sends `ngrok-skip-browser-warning: true` so ngrok does not answer with its browser interstitial.

## Checks

```sh
cd mobile && npm run typecheck && npm run lint && npm test && npx expo-doctor
cd backend && npm run typecheck && npm run lint && npm test && npm run build
```

# PresensiLab demo script (10–12 minutes)

This is a demo on two Android emulators side by side, using the release APK (or the dev build), the real Firebase project, the backend on the laptop and the ngrok domain. The names and NIMs come from `npm run seed:demo`; the full table, with the exact session times, is in `docs/DEMO_ACCOUNTS.local.md`.

| Who | Account (seeded) | Lab |
|---|---|---|
| Aslab | Rizky Pratama (2406012419**0001**), `+aslab` | course MIK1624502 |
| Asprak | Nadia Putri (…**0011**), `+asprak.nadia` | lab 1 (**demo lab**, grace 1 min) |
| Extra Asprak | Fajar Nugroho (…**0014**), `+asprak.fajar`, "untuk demo pindah Asprak" | lab 1, on no session |
| Praktikan 1 | Budi Santoso (…**0101**), `+praktikan.budi` | lab 1 |
| Praktikan 2 | Putri Ayu (…**0104**), `+praktikan.putri` | lab 1 |
| Praktikan to transfer | Yoga Firmansyah (…**0107**), `+praktikan.yoga` | lab 1 |

The emulators are set up as follows:
- **Emulator B** (right) stays signed in as **Asprak Nadia** for the whole demo.
- **Emulator A** (left) switches accounts in this order: Budi, then Rizky (Aslab), then Putri, then Rizky again.

To switch accounts: **Profil → Keluar**, then sign in with the next account (about 20 s).

## Timing (when to run the seeder)

The demo lab's session today must start about **4 minutes into the demo**. Run the seeder **10 minutes before you start presenting**:

```powershell
cd D:\PresensiLab\backend
npm run seed:demo -- --project presensilab --start-in 14
```

- **Start time.** `--start-in 14` makes the start 14 minutes after the seeder runs, rounded up to the next whole minute. If you start presenting 10 minutes later, the session starts at about 4:00–5:00 on the demo clock.
- **Lateness.** With a 1-minute grace period, a check-in is on time up to **start + 1 min** and late after that.
- **Exact times.** Read the "Mulai" time of the lab 1 session in `docs/DEMO_ACCOUNTS.local.md` and write down **start** and **start + 1 min**.

**The seeder creates today's session only once per day.** A second run reuses it with the original time. On the real project, run it for the first time on demo day at T−10.
- **Rehearse on the local emulators** (`--emulator`, dev build in emulator mode), not on the real project the same day.
- A rehearsal on the real project the day before leaves the 08.00–09.40 "tomorrow" session on demo day. It also uses up Putri's fine and izin.

## Pre-demo checklist

- [ ] **Labs filled.** `backend/scripts/demo-labs.json` has the real labs (no `TODO`); lab 1 is the demo lab with `gracePeriodMin: 1`.
- [ ] **Seeder settings.** `backend/.env` has `SEED_DEMO_PASSWORD` and `SEED_EMAIL_BASE`; `FIREBASE_*` point to `presensilab`; no emulator hosts.
- [ ] **Backend** is running: `npm run dev` in `backend/`; the log shows port 3000.
- [ ] **ngrok** is running: `ngrok http --url=<domain> 3000`, and `https://<domain>/healthz` answers in the browser.
- [ ] **Leave AI gateway** re-tested once (D-031). If it is still down, the fallback "AI tidak tersedia" is what you show in step 5.
- [ ] **Seeder run** at T−10 with `--start-in 14`; `docs/DEMO_ACCOUNTS.local.md` is open on the laptop; start and start + 1 min written down.
- [ ] **Both emulators booted** with the PresensiLab APK installed and notifications allowed.
- [ ] **Locations set.** Emulator A: Extended controls → Location → the **lab 1 latitude/longitude** from `demo-labs.json` → *Send*. Emulator B needs no location.
- [ ] **Emulator A** is signed in as **Budi**: Beranda shows the lab 1 session as "Sesi berikutnya".
- [ ] **Emulator B** is signed in as **Nadia**: the **Sesi** tab shows today's lab 1 session.
- [ ] **CSV ready.** A Praktikan CSV file is on emulator A in Download (`adb -s <A> push demo_praktikan.csv /sdcard/Download/`), with the real code of lab 2. One row is Yoga (seeded, currently in lab 1), the other a NIM that is not registered:
  ```
  nim,nama,email,kode_lab
  24060124190107,Yoga Firmansyah,,<KODE-LAB-2>
  24060124199999,Rahmat Hidayat,,<KODE-LAB-2>
  ```
- [ ] **Duitku sandbox demo page** open in a laptop browser tab: <https://sandbox.duitku.com/payment/demo/demosuccesstransaction.aspx>.
- [ ] **After a rehearsal transfer**, move Fajar and Yoga back to lab 1 with *Pindahkan* (the seeder never undoes a transfer).

## Walkthrough

The time marks are on the demo clock (0:00 = you start talking). The session starts at about **4:00–5:00**.

### 0:00 – 0:40 · Introduction (no device)
Say:
- what PresensiLab is: three roles per course; the server decides attendance from GPS and its own clock; a late check-in creates a fine paid through Duitku;
- that the app reads from Firestore but every change goes to the Express backend.

### 1 · 0:40 – 1:30 · Asprak opens the session early (emulator B)
- **Do:** Sesi tab → today's lab 1 session ("Praktikum PPK") → **Buka sesi**. Opening is allowed from 15 minutes before the start.
- **Expect on B:** the session screen "REKAP LANGSUNG" with status open and the roster of lab 1 Praktikan, all without attendance.
- **Expect on A:** a "Praktikum dibuka" push for Budi. The Beranda card changes to "Sesi berlangsung".
- **Say:** the first opening freezes the lab policy (location, radius, grace period, fine) into the session snapshot.

### 2 · 1:30 – 2:45 · Praktikan 1 checks in on time (emulator A, Budi)
- **Do:** Beranda → **Presensi**. The screen gets a GPS fix and shows the distance to the lab and a valid-location chip. Tap **Kirim presensi**.
- **Expect on A:** **Bukti presensi** with the **HADIR** stamp, the server time, distance and accuracy.
- **Expect on B:** Budi's roster row changes to HADIR live.
- **Say:**
  - the stamp appears only after the backend commits; no success is shown in advance;
  - the server checks accuracy (≤ 50 m), freshness (≤ 30 s), mock location and radius;
  - on-time or late is decided by the server clock.

### 3 · 2:45 – 6:15 · Aslab steps during the grace wait (emulator A: Keluar → sign in as Rizky)
The session start and the grace minute pass during this step.
- **2:45 Dashboard.**
  - **Expect:** "ASLAB · Pengembangan Platform Khusus"; the stat blocks (Praktikan, Sesi berlangsung = 1); ongoing and upcoming sessions.
  - **Do:** switch **Hari / Minggu / Bulan** once.
- **3:15 Lab config.**
  - **Do:** Lab tab → lab 1.
  - **Expect:** lab detail with Radius 50 m, Toleransi 1 menit, Denda Rp10.000, and the Asprak and Praktikan lists.
  - **Do:** tap the pencil (**Ubah lab**) and show the fields and limits (Rp10.000–Rp1.000.000). Go back without saving.
- **3:45 CSV import.**
  - **Do:** Impor tab → Praktikan → pick `demo_praktikan.csv`.
  - **Expect:** **Tinjau impor** with two rows:
    - Yoga: "Sudah terdaftar di lab lain. Pindahkan dulu, lalu ketuk Cek ulang akun.";
    - Rahmat: "Akun dengan NIM ini belum terdaftar…".
  - **Say:** nothing outside the import job has changed yet.
- **4:30 Praktikan transfer.**
  - **Do:** Lab tab → lab 1 → tap **Yoga** → **Pindahkan Praktikan** → lab 2 → reason → confirm.
  - **Expect:** Yoga is gone from lab 1.
  - **Say:** history stays in the old lab; only future access moves.
- **5:00 Cek ulang akun.**
  - **Do:** Impor → the job → **Cek ulang akun**.
  - **Expect:** Yoga's row now reads "Sudah terdaftar…" (already in lab 2); Rahmat is still waiting.
  - **Do:** tap **Tolak** on both rows (Tolak is allowed on a waiting row, D-035). Then **Simpan** → confirm.
  - **Expect:** the commit summary; the job is complete.
  - **Say:** the server classifies every row again when saving.
- **5:40 Asprak transfer.**
  - **Do:** lab 1 → tap **Nadia** → Pindahkan → lab 2.
  - **Expect (refused):** "Asprak masih tercatat di sesi yang belum selesai di lab lama. Arsipkan atau selesaikan sesi itu dulu."
  - **Do:** tap **Fajar** ("untuk demo pindah Asprak") → Pindahkan → lab 2 → reason → confirm.
  - **Expect:** Fajar is now in lab 2.
  - **Say:** this is D-037: access follows the current assignment, and sessions and history are unchanged.

### 4 · 6:15 – 7:15 · Praktikan 2 checks in late (emulator A: Keluar → sign in as Putri)
- **Check first:** the clock must be **after start + 1 min** (it is, by 6:15).
- **Do:** Beranda → **Presensi** → **Kirim presensi**.
- **Expect on A:**
  - Bukti presensi with the **TERLAMBAT** stamp;
  - a "Denda keterlambatan" push;
  - on Beranda, **DENDA BELUM DIBAYAR** Rp10.000.
- **Expect on B:** Putri's roster row shows TERLAMBAT.
- **Say:** the check-in and the fine are written in one transaction, with the amount from the snapshot. The push is sent only after the commit.

### 5 · 7:15 – 8:45 · Izin and the Asprak decision (A: Putri, B: Nadia)
- **On A:**
  - **Do:** Beranda → **Ajukan izin** → tomorrow's session (pertemuan 2) → reason, e.g. "Demam, ada surat dokter" → send.
  - **Expect:** Izin saya shows the request as waiting.
- **On B:**
  - **Do:** **Izin** tab ("MENUNGGU KEPUTUSAN") → Putri's request.
  - **Expect, gateway down:** the AI card shows **"AI tidak tersedia"** with **Coba lagi** (D-031).
  - **Expect, gateway up:** the AI card shows the category and sentiment as a suggestion only.
  - **Do:** **Setujui** → confirm.
- **Expect on A:** an "Izin disetujui" push; the request shows as approved. Tomorrow's attendance for Putri is IZIN, with no fine.
- **Say:**
  - the AI never decides; the Asprak does;
  - if the AI fails, the request is still saved and can be decided.

### 6 · 8:45 – 10:45 · Duitku payment to LUNAS (emulator A, Putri)
- **Do:** Beranda → **Tagihan** → the fine → **Bayar**.
- **Expect:** the Duitku page opens in the emulator's browser.
- **Do:**
  1. Choose a virtual account channel (e.g. BCA VA) and copy the VA number.
  2. In the laptop tab, use the Duitku sandbox demo page to pay that VA.
  3. Return to the app.
- **Expect on A:** within seconds, the fine shows the **LUNAS** stamp and a "Pembayaran berhasil" push arrives. If the callback is slow, tap **Cek status**.
- **Say:**
  - Duitku's callback reaches the backend through ngrok;
  - the signature and amount are verified, then the payment and the fine are settled in one transaction;
  - returning from the browser never marks anything as paid.

### 7 · 10:45 – 11:45 · Aslab Keuangan (emulator A: Keluar → sign in as Rizky)
- **Do:** Dashboard → the receipt strip (or the **Keuangan** tab).
- **Expect:** Keuangan "DENDA LUNAS · Pengembangan Platform Khusus" lists Putri, Rp10.000, paid today, with the period total.
- **Do:** switch **Hari / Minggu** to show the total follow the period.
- **Say:** the Aslab can read attendance and fines but cannot edit them, and never reads leave reasons.

### 11:45 – 12:00 · Close
Mention the limitations honestly: AI gateway outage with the fallback, emulator-only GPS, Duitku sandbox only, the backend runs on the laptop.

## If something goes wrong

| Symptom | Cause and fix |
|---|---|
| "Tidak dapat terhubung ke server" | The backend or ngrok is down. Restart it and check `/healthz`, then retry. |
| "Kamu berada di luar radius lab." | The emulator location is not lab 1. Send the lab coordinates again (Extended controls → Location). |
| Step 4 shows HADIR instead of TERLAMBAT | The check-in was before start + 1 min. Use Lestari Handayani (…0110, lab 1) after the minute has passed. |
| No push | Pushes are best effort (sent after commit). The in-app status is authoritative; pull the screen or reopen it. |
| Payment stays pending | Tap **Cek status**. Duitku may answer "not found" until a channel is chosen (D-030). |
| "Buka sesi" disabled | It is more than 15 minutes before the start. Wait; the time is in DEMO_ACCOUNTS.local.md. |

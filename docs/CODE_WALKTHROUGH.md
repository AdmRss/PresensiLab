# Code walkthrough PresensiLab

Dokumen ini menjelaskan cara kerja 14 fitur PresensiLab langsung dari kodenya. Semua path dan nama fungsi merujuk ke kode yang ada di repo. Path backend relatif ke `backend/src/`, path mobile relatif ke `mobile/`.

## Pola umum (berlaku untuk semua fitur)

**Aplikasi tidak pernah menulis ke Firestore.**
- **Yang dilakukan aplikasi:**
  - login, daftar, dan keluar lewat Firebase Auth;
  - membaca data dengan listener `onSnapshot` (dibungkus `useLive`, `src/lib/useLive.ts`);
  - mengirim setiap perubahan ke API Express lewat `apiCommand()` (`src/lib/api.ts`).
- **Cara `apiCommand` mengirim:** fungsi ini menambahkan header `Authorization: Bearer <ID token>` dan `ngrok-skip-browser-warning: true`.
- **Cara aplikasi memperlakukan error:** respons gagal yang tidak berbentuk error API diperlakukan sebagai `NETWORK` (`errorCodeFor`).
- **Siapa yang menjalankan perintah:** layar memanggil perintah lewat `useCommand()` (`src/lib/useCommand.ts`). Hook ini mencatat status `running`, `slow` (setelah 5 detik), dan `error`, serta menyediakan `retry`.

**Alur di backend untuk setiap perintah:**
1. `app.ts` memasang `requireAuth` (`middleware/auth.ts`). Middleware ini memverifikasi ID token dengan Admin SDK, lalu menyimpan `Actor { uid, email }`. UID tidak pernah diambil dari body.
2. Route memvalidasi body dengan Zod lewat `parseBody()` (`middleware/validate.ts`). Skema memakai `strictObject`, sehingga field yang tidak dikenal ditolak.
3. Service menjalankan **satu transaksi Firestore**: membaca ulang dokumen scope, memeriksa aturan, lalu menulis.
   - Scope diperiksa dengan `requireCourseManager` dan `requireLabAssistant` (`lib/scope.ts`).
   - Waktu diambil dari `clock.now()` milik server (`lib/clock.ts`).
4. Setelah commit, efek samping dijalankan di luar transaksi: push lewat `emitAfterCommit` (`lib/events.ts`) dan analisis AI lewat `runInBackground` (`lib/background.ts`). Kegagalannya hanya di-log.
5. Error dikembalikan oleh `errorHandler` (`middleware/errors.ts`) dalam bentuk `{ error: { code, message, fieldErrors? } }`.

**ID deterministik:**
- `{sessionId}_{uid}` untuk attendance, fines, dan leave_requests;
- `{courseId}_{uid}` untuk student_memberships dan course_managers;
- `{labId}_{uid}` untuk assistant_assignments.

Dengan ID ini, satu Praktikan tidak mungkin punya dua presensi atau dua denda untuk satu sesi. `tx.create` gagal kalau dokumennya sudah ada.

---

## 1. Autentikasi dan peran

**File:**
- Mobile:
  - `src/features/auth/AuthProvider.tsx`
  - `src/features/auth/validation.ts`
  - `src/features/scope/ScopeProvider.tsx`
  - `app/(auth)/login.tsx`, `app/(auth)/register.tsx`, `app/complete-profile.tsx`
  - `src/components/RoleTabs.tsx`
- Backend:
  - `middleware/auth.ts`
  - `modules/profiles/service.ts`
  - `lib/scope.ts`
  - `scripts/seed.ts`

**Alur:**
1. Di layar Daftar, pengguna mengisi NIM, nama, email, dan kata sandi. Input divalidasi oleh `nimError`, `nameError`, `emailError`, dan `passwordError`.
2. `AuthProvider` memanggil `createUserWithEmailAndPassword` (Firebase Auth), lalu `POST /api/v1/profiles/initialize`.
3. Backend menjalankan `initializeProfile()`. Dalam satu transaksi, fungsi ini membuat `users/{uid}` dan `nim_index/{nim}`.
   - NIM yang sudah dipakai akun lain menghasilkan `NIM_TAKEN`.
   - Permintaan ulang dengan NIM yang sama mengembalikan profil yang ada.
4. Kalau langkah 3 gagal, akun tetap ada tetapi tanpa profil. Aplikasi lalu menampilkan "Lengkapi profil" (status `needsProfile`).
5. `ScopeProvider` mendengarkan tiga koleksi scope dengan query `uid == saya && active == true`: `course_managers`, `assistant_assignments`, dan `student_memberships`.
   - Dari hasilnya disusun daftar peran: `aslab` jika ada course_managers, `asprak` jika ada assignment, dan `praktikan` selalu ada.
   - Peran dan mata kuliah terakhir yang dipilih disimpan per uid di AsyncStorage.

**Fungsi kunci:** `requireAuth`, `getActor`, `initializeProfile`, `requireCourseManager`, `requireLabAssistant`, `ScopeProvider`, `useScope`.

**Keputusan desain:**
- **Peran tidak disimpan sebagai field global.** Peran ditentukan oleh dokumen scope per mata kuliah atau per lab, sehingga satu akun bisa menjadi Praktikan di satu mata kuliah dan Asprak di mata kuliah lain (D-015).
- **Aslab pertama dibuat oleh operator.** `scripts/seed.ts` memakai Admin SDK (D-001). Tidak ada endpoint yang bisa menjadikan diri sendiri Aslab.
- **Scope dibaca ulang di dalam transaksi setiap perintah.** Pencabutan peran langsung berlaku, termasuk di tengah perintah yang sedang berjalan.

**Kemungkinan pertanyaan:**
1. *Bagaimana mencegah pengguna mengaku sebagai Aslab?*
   Backend tidak membaca peran dari klien. Setiap perintah mengecek dokumen `course_managers/{courseId}_{uid}` di dalam transaksinya, dan uid-nya berasal dari token yang sudah diverifikasi.
2. *Kenapa profil tidak ditulis langsung dari aplikasi?*
   Rules menolak semua tulisan dari klien. Keunikan NIM dijaga oleh `nim_index` di transaksi backend.
3. *Apa yang terjadi jika pendaftaran gagal setelah akun Auth terbentuk?*
   Status menjadi `needsProfile`, lalu pengguna menyelesaikannya di `complete-profile.tsx`. Endpoint-nya idempoten.
4. *Bagaimana satu akun punya beberapa peran?*
   `ScopeProvider` menggabungkan ketiga koleksi scope, dan `RoleTabs` dipakai untuk berpindah peran.

## 2. Manajemen lab

**File:**
- Backend: `modules/labs/{routes,schemas,service,repository}.ts`
- Mobile:
  - `src/features/labs/{LabForm.tsx,labFormModel.ts,api.ts,hooks.ts,sheets.tsx}`
  - `app/aslab/lab/index.tsx`, `new.tsx`, `[labId]/index.tsx`, `[labId]/edit.tsx`

**Alur:**
1. Aslab mengisi `LabForm`. Validasi lokal di `validateLabForm()` hanya untuk umpan balik cepat.
2. Aplikasi memanggil `createLab()` (mobile `features/labs/api.ts`), yang mengirim `POST /labs`.
3. Backend memvalidasi input dengan `createLabSchema` (`labs/schemas.ts`):
   - radius minimal 50 m;
   - grace 0–60 menit;
   - `fineAmountIdr` antara `MIN_FINE_IDR` = 10.000 dan `MAX_FINE_IDR` = 1.000.000 (D-036).
4. `createLab()` menjalankan satu transaksi:
   1. `requireCourseManager`;
   2. mengecek bahwa mata kuliah ada;
   3. mengecek `lab_code_index/{code}` (`LAB_CODE_TAKEN` kalau sudah dipakai);
   4. memanggil `writeNewLab()`, yang membuat dokumen `labs/{id}` dan indeks kodenya sekaligus.
5. Perubahan lab memakai `updateLab()`. Pengarsipan memakai `archiveLab()`, yang wajib menyertakan alasan dan tercatat di audit.
6. Daftar dan detail lab dibaca dengan listener `useCourseLabs`, `useLab`, dan `useLabRoster`.

**Fungsi kunci:** `createLab`, `writeNewLab`, `updateLab`, `archiveLab`, `validateLabForm`.

**Keputusan desain:**
- **Kode lab unik secara global.** Keunikan dijaga lewat dokumen indeks yang dibuat dengan `tx.create`, sehingga retry tidak pernah menggandakan lab (D-016).
- **Perubahan kebijakan lab tidak mengubah sesi yang sudah dibuka.** Saat pertama dibuka, sesi menyalin kebijakan lab ke `policySnapshot` (lihat fitur 5).
- **Denda minimal Rp10.000** mengikuti minimum transaksi Duitku (D-036).

**Kemungkinan pertanyaan:**
1. *Bagaimana menjamin kode lab tidak dobel walau dua Aslab menyimpan bersamaan?*
   Lewat `lab_code_index/{code}` di dalam transaksi yang sama dengan pembuatan lab. Transaksi kedua akan gagal.
2. *Jika radius diubah saat sesi berjalan, presensi memakai radius yang mana?*
   Yang dipakai adalah radius di `policySnapshot` sesi, yaitu nilai saat sesi pertama kali dibuka.
3. *Kenapa ada validasi di aplikasi dan di backend?*
   Validasi di aplikasi hanya untuk kenyamanan pengguna. Yang mengikat adalah skema Zod di backend.

## 3. Impor CSV

**File:**
- Mobile:
  - `src/features/imports/{csv.ts,files.ts,templates.ts,rowView.ts,RowEditSheet.tsx,api.ts,hooks.ts}`
  - `app/aslab/impor/index.tsx`, `app/aslab/impor/[jobId].tsx`
- Backend: `modules/imports/{routes,schemas,service,validate,repository}.ts`

**Alur:**
1. Aslab memilih jenis impor (`IMPORT_KINDS`: labs, students, assistants), lalu memilih file dengan `pickCsv()`.
2. `parseImportCsv()` mengurai CSV di perangkat: memeriksa header sesuai `TEMPLATES` dan membatasi jumlah baris ke `MAX_IMPORT_ROWS` = 500.
3. Aplikasi mengirim `POST /imports`. `createImport()` hanya menyimpan job dan baris-barisnya ke `import_jobs/{jobId}/rows`. Belum ada data di luar job yang berubah.
4. Setiap baris diklasifikasikan oleh `classifyPerson()` atau `classifyLab()` (`validate.ts`) menjadi salah satu `RowState`: `valid`, `warning`, `error`, `duplicate_in_file`, `already_exists`, `conflict_other_lab`, atau `waiting_registration`.
5. Di layar Tinjau impor, Aslab bisa:
   - mengedit baris (`PATCH /imports/:jobId/rows/:rowId`, fungsi `patchRow`);
   - memilih Terima, Tolak, atau Perbarui per baris;
   - menekan **Cek ulang akun** (`POST /imports/:jobId/recheck`, fungsi `recheckImport`), yang mengklasifikasi ulang baris terbuka terhadap akun dan keanggotaan terbaru.
6. **Simpan** mengirim `POST /imports/:jobId/commit`. `commitImport()` menjalankan `commitRow()` dengan **satu transaksi per baris**:
   1. membaca ulang baris dan dokumen targetnya, lalu mengklasifikasi ulang;
   2. menulis target dengan `writeMembership()` atau `writeNewLab()`, yaitu fungsi yang sama dengan input satuan;
   3. menulis audit dan hasil baris.

   Baris yang gagal ditandai dapat diulang (`markRetryable`) dan tidak menghentikan baris lain.
7. Ringkasan job dihitung ulang dari semua baris oleh `summarize()`, dan statusnya ditentukan oleh `jobState()`.

**Fungsi kunci:** `parseImportCsv`, `createImport`, `patchRow`, `recheckImport`, `commitImport`, `commitRow`, `classifyPerson`, `classifyLab`, `summarize`.

**Keputusan desain:**
- **Tidak ada file mentah yang disimpan, dan Firebase Storage tidak dipakai.** Baris hasil parse disimpan di Firestore (D-016).
- **Server selalu memvalidasi ulang.** Hasil parse di klien tidak dipercaya (D-011).
- **Baris `waiting_registration` bisa ditolak.** Dengan begitu job tetap bisa selesai meski ada orang yang tidak pernah mendaftar (D-035).
- **Satu transaksi per baris.** Kegagalan parsial tidak membatalkan baris yang sudah berhasil.

**Kemungkinan pertanyaan:**
1. *Kenapa tidak satu transaksi untuk seluruh file?*
   Batas ukuran transaksi dan kontensi. Selain itu, kebutuhannya memang commit parsial: baris gagal bisa diulang tanpa mengulang semuanya.
2. *Apa yang terjadi kalau data berubah antara review dan Simpan?*
   `commitRow` mengklasifikasi ulang di dalam transaksi. Kalau statusnya berubah, baris dicatat dengan status baru dan Aslab memutuskan lagi.
3. *Untuk apa "Cek ulang akun"?*
   Untuk baris yang menunggu pendaftaran atau yang bentrok dengan lab lain. Setelah orangnya mendaftar atau dipindahkan, baris divalidasi ulang tanpa perlu mengunggah ulang file.
4. *Bagaimana format angka Indonesia (titik ribuan, koma desimal) ditangani?*
   Lewat `parseDecimal` dan `parseRupiah` di `validate.ts`.

## 4. Pemindahan Praktikan dan Asprak

**File:**
- Backend:
  - `modules/memberships/{routes,service,repository}.ts`
  - `lib/audit.ts`
- Mobile:
  - `src/features/labs/sheets.tsx` (`TransferSheet` dengan `kind` `'student'` atau `'assistant'`)
  - `src/features/labs/api.ts`
  - `app/aslab/lab/[labId]/index.tsx`

**Alur Praktikan:**
1. Di detail lab, Aslab mengetuk baris Praktikan. `TransferSheet` terbuka; Aslab memilih lab tujuan dan mengisi alasan.
2. Aplikasi mengirim `POST /memberships/:membershipId/transfer`. `transferStudent()` menjalankan satu transaksi:
   1. membership harus aktif;
   2. `requireCourseManager`;
   3. lab tujuan harus satu mata kuliah (`DIFFERENT_COURSE`), tidak diarsipkan (`LAB_ARCHIVED`), dan bukan lab yang sama (`SAME_LAB`);
   4. ditolak kalau ada izin pending atau disetujui untuk sesi mendatang di lab lama (`ACTIVE_LEAVE_IN_OLD_LAB`);
   5. `labId` pada membership diperbarui dan audit `membership.transfer` ditulis.

**Alur Asprak (D-037):**
1. Di detail lab, Aslab mengetuk nama Asprak. Aplikasi mengirim `POST /assignments/:assignmentId/transfer`.
2. `transferAssistant()` menjalankan satu transaksi:
   1. assignment harus aktif;
   2. menjalankan pemeriksaan lab tujuan yang sama seperti di atas;
   3. `ALREADY_ASSIGNED` kalau Asprak sudah aktif di lab tujuan;
   4. `ROLE_CONFLICT` kalau akun itu Praktikan aktif di mata kuliah ini;
   5. query `sessionsListingAsprak` (sesi dengan `assignedAsprakUids array-contains uid`). Ditolak dengan `ASPRAK_HAS_FUTURE_SESSIONS` kalau ada sesi lab lama yang belum diarsipkan dan `endAt` > sekarang;
   6. assignment lama diberi `active: false` dan `transferredTo`; assignment baru `{labIdBaru}_{uid}` dibuat atau diaktifkan kembali; audit `assistant.transfer` ditulis.

**Fungsi kunci:** `transferStudent`, `transferAssistant`, `sessionsListingAsprak`, `writeAudit`.

**Keputusan desain:**
- **Pemindahan bersifat prospektif.** Attendance, izin, denda, dan sesi lama tetap menyimpan `labId` lamanya, sehingga riwayat tidak berubah (D-017).
- **Hak akses Asprak mengikuti assignment yang sedang aktif.** `requireLabAssistant` dan rules `assistsLab` sama-sama membaca dokumen assignment, jadi akses pindah begitu dokumen itu berubah.
- **Pemindahan Asprak diblokir selama ia masih tercatat di sesi lab lama yang belum selesai.** Ini aturan dari owner, supaya sesi tidak ditinggal tanpa Asprak.

**Kemungkinan pertanyaan:**
1. *Apakah presensi lama ikut pindah?*
   Tidak. Setiap record menyimpan `labId` saat dibuat, dan pemindahan hanya mengubah membership atau assignment.
2. *Kenapa Praktikan dengan izin pending tidak bisa dipindah?*
   Izin itu terikat ke sesi lab lama. Kalau dipindah, Asprak lab lama tidak lagi relevan, dan Asprak lab baru tidak berhak memutuskan izin tersebut.
3. *Bagaimana Asprak yang dipindah kehilangan akses ke lab lama?*
   Assignment lamanya menjadi `active: false`. `requireLabAssistant` lalu menolak dengan 403, dan rules `assistsLab` menolak pembacaannya.
4. *Apakah pemindahan tercatat?*
   Ya. Audit `membership.transfer` atau `assistant.transfer` ditulis di transaksi yang sama, lengkap dengan alasan, lab asal, dan lab tujuan.

## 5. Sesi: jadwal, buka, tutup, buka ulang

**File:**
- Backend: `modules/sessions/{routes,schemas,service,repository}.ts`, `lib/time.ts`
- Mobile:
  - `src/features/sessions/{SessionSheet.tsx,sessionForm.ts,actions.ts,api.ts,hooks.ts,RosterView.tsx,roster.ts}`
  - `app/asprak/sesi/*`, `app/asprak/jadwal.tsx`

**Alur:**
1. Asprak membuat sesi lewat `SessionSheet`, yang mengirim `POST /sessions`.
2. `createSession()`:
   - `intervalError()` memeriksa bahwa akhir sesi setelah awal, durasi maksimal 6 jam, dan sesi berada di hari WIB yang sama;
   - `requireLabAssistant`;
   - `assertNoOverlap()` mengecek bentrok di lab yang sama dan bentrok jadwal Asprak (`SESSION_CONFLICT_LAB`, `SESSION_CONFLICT_ASPRAK`) dengan aturan interval setengah terbuka `overlaps()`.
3. **Buka sesi** mengirim `POST /sessions/:id/open`. `openSession()`:
   - boleh dijalankan sejak `OPEN_EARLY_MS` (15 menit) sebelum mulai dan sebelum jadwal berakhir;
   - saat pembukaan **pertama**, menyalin kebijakan lab ke `policySnapshot`: koordinat, radius, grace, denda, nama lab, dan nama mata kuliah;
   - route lalu memanggil `sessionFirstOpened` (push) hanya jika `firstOpening`.
4. **Tutup** memakai `closeSession()`. **Buka ulang** memakai `reopenSession()`: hanya di hari WIB yang sama, sebelum jadwal berakhir, dengan alasan wajib dan audit `session.reopen`. Snapshot dan batas keterlambatan tidak berubah.
5. Rekap langsung disusun oleh `deriveRoster()` dari listener anggota lab dan record presensi sesi (`useSessionRecords`).

**Fungsi kunci:** `createSession`, `updateSession`, `archiveSession`, `openSession`, `closeSession`, `reopenSession`, `intervalError`, `overlaps`, `deriveRoster`, `sessionAction`.

**Keputusan desain:**
- **Kebijakan dibekukan saat sesi pertama dibuka** (BR-005, D-014), sehingga aturan tidak berubah di tengah sesi.
- **Buka ulang tidak mengirim push "dibuka" lagi** dan tidak menggeser batas terlambat (D-006).
- **Sesi hanya bisa diubah atau diarsipkan sebelum pertama kali dibuka** (`assertEditable`).

**Kemungkinan pertanyaan:**
1. *Kenapa ada snapshot kebijakan?*
   Supaya perubahan radius atau denda oleh Aslab tidak memengaruhi sesi yang sedang berjalan, dan denda selalu sesuai aturan saat sesi dibuka.
2. *Bagaimana bentrok jadwal dicek?*
   Dengan query sesi per lab dan per Asprak pada tanggal WIB yang sama di dalam transaksi, memakai interval `[mulai, selesai)`.
3. *Apakah buka ulang membuat Praktikan yang terlambat menjadi tepat waktu?*
   Tidak. `classify()` selalu memakai `startAt` dan `gracePeriodMin` dari snapshot.
4. *Kenapa buka sesi boleh 15 menit lebih awal?*
   Supaya server sudah aktif dan Praktikan bisa presensi tepat waktu (D-013, A-020).

## 6. Presensi GPS dan keterlambatan

**File:**
- Mobile:
  - `app/presensi/[sessionId].tsx`
  - `src/features/location/{useLocationFix.ts,fix.ts,geo.ts}`
  - `src/features/sessions/api.ts` (`checkIn`)
  - `app/bukti/[sessionId].tsx`
  - `src/components/Stamp.tsx`
- Backend:
  - `modules/attendance/{routes,service,reading,schemas,repository}.ts`
  - `lib/geo.ts`

**Alur:**
1. Layar Presensi memanggil `locate()` (`useLocationFix`). `acquireLocation()` meminta izin lokasi, lalu mengumpulkan posisi sampai sekitar 10 detik (`COLLECT_MS`) dan berhenti lebih awal kalau akurasinya ≤ 20 m (`isGoodEnough`).
2. Aplikasi menampilkan jarak pratinjau (`haversineM`) dan chip lokasi (`locationChip`). Tombol **Kirim presensi** hanya aktif kalau sesi terbuka dan chip valid.
3. Sebelum mengirim, posisi yang berumur lebih dari 20 detik diambil ulang (`isFresh`, `REFRESH_AFTER_MS`). Aplikasi lalu mengirim `POST /sessions/:id/attendance`.
4. `checkIn()` di backend:
   1. mengambil `now` dari jam server sekali, sebelum transaksi;
   2. di dalam transaksi, membaca sesi, membership, attendance, dan izin;
   3. pemeriksaan:
      - Praktikan harus anggota aktif lab sesi (`NOT_MEMBER`);
      - sesi harus terbuka (`SESSION_NOT_OPEN`) dan belum lewat jadwal akhir (`SESSION_ENDED`);
      - belum pernah presensi (`ALREADY_ATTENDED`);
      - tidak sedang punya izin yang disetujui (`APPROVED_LEAVE`);
   4. `assessReading()` memvalidasi bacaan GPS:
      - koordinat valid;
      - akurasi ≤ 50 m;
      - bukan lokasi palsu (`mocked`);
      - umur ≤ 30 detik, atau maksimal 5 detik di masa depan;
      - di dalam radius snapshot (Haversine);
   5. `classify(now, startAt, gracePeriodMin)` memberi `on_time` kalau `now ≤ start + grace`, selain itu `late`;
   6. menulis `attendance/{sessionId}_{uid}`; jika terlambat juga `fines/{sessionId}_{uid}`; izin pending ditarik otomatis (`withdrawn`).
5. Setelah respons 201, aplikasi pindah ke Bukti presensi. Stamp HADIR atau TERLAMBAT dibaca dari dokumen attendance yang sudah ter-commit.

**Fungsi kunci:** `acquireLocation`, `useLocationFix`, `isFresh`, `checkIn`, `assessReading`, `classify`, `haversineM`.

**Keputusan desain:**
- **Waktu server menentukan keterlambatan.** Timestamp perangkat hanya dipakai untuk memeriksa kesegaran bacaan (D-013).
- **`now` diambil sebelum transaksi.** Retry karena kontensi tidak bisa menggeser presensi melewati batas grace.
- **Tidak ada tampilan sukses sebelum backend commit.** Stamp berasal dari data, bukan dari Toast.
- **Ambang awal GPS** (D-012) belum diuji di kampus.

**Kemungkinan pertanyaan:**
1. *Bagaimana mencegah manipulasi jam HP?*
   Status tepat waktu atau terlambat dihitung dari `clock.now()` server. Jam HP hanya dipakai untuk menolak bacaan yang basi.
2. *Bagaimana dengan Fake GPS?*
   Bacaan dengan `mocked: true` ditolak (`LOCATION_MOCKED`). Akurasi dan kesegaran juga dicek. Ini mitigasi, bukan jaminan mutlak.
3. *Bisakah presensi dua kali?*
   Tidak. ID-nya `{sessionId}_{uid}`, dan `tx.create` gagal kalau dokumennya sudah ada (`ALREADY_ATTENDED`).
4. *Kenapa jarak di aplikasi bisa berbeda dari server?*
   Jarak di aplikasi hanya pratinjau. Keputusannya dibuat di server dengan snapshot sesi.
5. *Apa yang terjadi kalau Praktikan punya izin pending lalu presensi?*
   Presensi berhasil, dan izin pending ditarik di transaksi yang sama (D-004).

## 7. Denda

**File:**
- Backend: `modules/attendance/service.ts` (pembuatan denda), `modules/payments/repository.ts` (`toFine`)
- Mobile:
  - `app/tagihan.tsx`
  - `app/praktikan/beranda.tsx`
  - `src/features/sessions/hooks.ts` (`useMyFines`, `toFine`)
  - `src/features/payments/FineSheet.tsx`

**Alur:**
1. Denda dibuat hanya di dalam `checkIn()` ketika `classify` menghasilkan `late`. Jumlahnya `snapshot.fineAmountIdr`, statusnya `unpaid`.
2. Dokumen denda menyimpan salinan nama, NIM, judul sesi, dan waktu mulai, supaya Keuangan Aslab tidak perlu join.
3. Setelah commit, route attendance memanggil `fineCreated` (push "Denda keterlambatan").
4. Praktikan melihat denda di Beranda ("DENDA BELUM DIBAYAR") dan di Tagihan, lewat listener `useMyFines`.

**Fungsi kunci:** `checkIn`, `useMyFines`, `canPay`, `FineSheet`.

**Keputusan desain:**
- **Denda tetap per lab**, diambil dari snapshot (D-007).
- **Tidak ada denda untuk ketidakhadiran.** Izin yang disetujui tercatat IZIN tanpa denda (D-021).
- **Aslab hanya bisa membaca denda; Asprak tidak bisa membaca denda** (lihat rules).

**Kemungkinan pertanyaan:**
1. *Apakah denda bisa dibuat dua kali?*
   Tidak. ID denda sama dengan ID presensi (`{sessionId}_{uid}`), dan keduanya dibuat di transaksi yang sama.
2. *Jika Aslab menaikkan denda setelah sesi dibuka, berapa yang ditagih?*
   Nilai di snapshot saat sesi pertama dibuka.
3. *Kenapa nama dan NIM disalin ke dokumen denda?*
   Firestore tidak punya join, dan rules tidak memberi Aslab akses ke `users`. Salinan ini cukup untuk laporan Keuangan.

## 8. Izin dan analisis AI

**File:**
- Backend:
  - `modules/leave/{routes,service,analysis,repository}.ts`
  - `adapters/ai.ts`
- Mobile:
  - `app/ajukan-izin.tsx`, `app/izin.tsx`, `app/asprak/izin.tsx`
  - `src/features/leave/{LeaveDecisionSheet.tsx,types.ts,hooks.ts,api.ts}`
  - `src/components/AiResultCard.tsx`

**Alur:**
1. Praktikan memilih sesi yang memenuhi syarat (`eligibleLeaveSessions`), mengisi alasan (maksimal 500 karakter), lalu mengirim `POST /sessions/:id/leave`.
2. `submitLeave()`:
   - membership harus aktif di lab sesi;
   - pengajuan harus sebelum jadwal mulai (`LEAVE_CUTOFF`);
   - hanya satu pengajuan per sesi (`LEAVE_ALREADY_EXISTS`);
   - belum ada presensi.

   Izin disimpan dengan `status: pending` dan `aiStatus: pending`.
3. Setelah respons, route menjalankan `analyzeLeave()` di latar belakang (`deps.background`). Fungsi ini memanggil `openAiCompatibleAnalyzer().analyze(reason)`, dan `parseCompletion()` memvalidasi bahwa kategori dan sentimen termasuk label yang diizinkan.
   - Jika gagal (timeout 15 detik, error, output tidak valid, atau adapter tidak dikonfigurasi), ditulis `aiStatus: failed`.
4. Asprak melihat antrean izin pending (`useLabLeaveQueue`). `AiResultCard` menampilkan saran AI, atau "AI tidak tersedia" dengan tombol **Coba lagi** (`POST /leave/:id/analyze`, fungsi `markAnalysisRetry`).
5. Asprak memilih Setujui atau Tolak (`LeaveDecisionSheet` dengan konfirmasi), yang mengirim `POST /leave/:id/decision`. `decideLeave()`:
   - `requireLabAssistant`;
   - izin harus masih pending;
   - jika disetujui, membuat attendance `excused` (IZIN, tanpa denda) dan menolak kalau presensi sudah ada;
   - menulis audit `leave.decide`.

   Push `leaveDecided` dikirim setelah commit.

**Fungsi kunci:** `submitLeave`, `analyzeLeave`, `markAnalysisRetry`, `decideLeave`, `parseCompletion`, `aiView`.

**Keputusan desain:**
- **AI hanya memberi saran dan tidak pernah memutuskan izin** (D-010).
- **AI dijalankan setelah commit, di luar transaksi**, supaya panggilan eksternal tidak menahan transaksi atau respons.
- **Fallback ketika gateway AI mati** (D-031): izin tetap tersimpan dan Asprak tetap bisa memutuskan.
- **Aslab tidak bisa membaca alasan izin**, demi privasi (rules `leave_requests`).

**Kemungkinan pertanyaan:**
1. *Apa yang terjadi jika AI mati?*
   `aiStatus` menjadi `failed`, kartu menampilkan "AI tidak tersedia", Asprak tetap bisa memutuskan, dan tombol Coba lagi tersedia.
2. *Bisakah presensi dan persetujuan izin sama-sama berhasil?*
   Tidak. Keduanya membaca dokumen attendance dan leave yang sama di transaksinya, sehingga hanya satu yang bisa commit.
3. *Kenapa AI tidak dipanggil di dalam transaksi?*
   Transaksi Firestore bisa diulang, dan panggilan eksternal di dalamnya akan dobel serta lambat. Aturan proyek melarangnya.
4. *Data apa yang dikirim ke AI?*
   Hanya teks alasan. Nama dan NIM tidak dikirim.

## 9. Pembayaran Duitku dan webhook

**File:**
- Backend:
  - `modules/payments/{routes,service,reconcile,repository}.ts`
  - `adapters/duitku.ts`
- Mobile:
  - `src/features/payments/{FineSheet.tsx,api.ts,hooks.ts,types.ts}`
  - `app/tagihan.tsx`, `app/pembayaran.tsx`

**Alur:**
1. Praktikan mengetuk **Bayar**, dan aplikasi mengirim `POST /fines/:fineId/checkout`. Klien hanya mengirim ID denda; jumlah diambil dari dokumen denda.
2. `checkout()`:
   - **Percobaan yang masih ada:** jika ada percobaan `pending` yang belum kedaluwarsa, URL-nya dipakai ulang. Percobaan yang meragukan direkonsiliasi dulu lewat `reconcileWithProvider`.
   - **Reservasi:** satu transaksi membuat `payments/{orderId}` (`newOrderId`) dengan state `creating` dan mengisi `activeAttemptId` pada denda.
   - **Panggilan ke Duitku:** di luar transaksi, `duitkuGateway().createCheckout()` memanggil `createInvoice` dengan signature SHA-256 (`createInvoiceSignature`).
   - **Hasil:** state menjadi `pending` dengan `checkoutUrl` dan `expiresAt` (60 menit). Jika timeout, state tetap `creating` sampai "Cek status".
3. Aplikasi membuka halaman Duitku dengan `Linking.openURL`, lalu Praktikan membayar di sana.
4. Duitku mengirim callback `POST /api/v1/webhooks/duitku` (form-urlencoded, tanpa token Firebase). `handleCallback()`:
   1. `verifyCallback()` memeriksa merchant code dan signature MD5 (`callbackSignature`) dengan perbandingan *timing-safe*;
   2. order harus dikenal dan jumlahnya cocok;
   3. status dikonfirmasi dengan `queryStatus()` (signature `statusSignature`);
   4. `applyOutcome()` menjalankan satu transaksi yang menandai payment `success` dan denda `paid`.

   Balasan HTTP 200 baru dikirim setelah commit.
5. **Cek status** mengirim `POST /fines/:id/check-status`. `checkStatus()` merekonsiliasi lewat `queryStatus`, untuk kasus callback terlambat atau hilang.
6. Push `paymentSucceeded`, `paymentFailed`, atau `paymentExpired` dikirim oleh `announce()` setelah commit. Stamp LUNAS muncul dari listener denda.

**Fungsi kunci:** `checkout`, `checkStatus`, `handleCallback`, `applyOutcome`, `creatingInFlight`, `duitkuGateway`, `createInvoiceSignature`, `callbackSignature`, `statusSignature`.

**Keputusan desain:**
- **Percobaan dicadangkan sebelum panggilan eksternal** (D-019), sehingga ketukan ganda tidak membuat dua invoice (`PAYMENT_IN_PROGRESS`).
- **Rekonsiliasi lazy tanpa Cloud Functions atau cron.** Status diperbarui lewat callback atau "Cek status" (D-009, D-030).
- **Halaman kembali dari browser (`GET /payments/return`) hanya informasi** dan tidak pernah menandai lunas.
- **`applyOutcome` idempoten:**
  - state final tidak diubah lagi;
  - jumlah yang tidak cocok tidak pernah melunasi;
  - sukses yang terverifikasi tetap diterima walau sudah lewat expiry lokal.
- **Format API dan signature diambil dari library resmi Duitku dan diverifikasi di sandbox** (D-029).

**Kemungkinan pertanyaan:**
1. *Bagaimana memastikan callback benar-benar dari Duitku?*
   Signature MD5 dari merchantCode, amount, orderId, dan apiKey dicocokkan dengan perbandingan *timing-safe*, lalu status dikonfirmasi ulang dengan `transactionStatus`.
2. *Bagaimana jika callback datang dua kali?*
   `applyOutcome` idempoten. Payment yang sudah `success` tidak diubah, dan denda tidak dilunasi dua kali.
3. *Bagaimana jika pengguna menekan Bayar dua kali?*
   Reservasi transaksional dan `creatingInFlight` mencegah percobaan kedua selama yang pertama masih berjalan.
4. *Kenapa tidak percaya redirect dari browser?*
   Redirect bisa dipalsukan atau dibuka tanpa membayar. Hanya callback terverifikasi atau hasil query status yang mengubah data.
5. *Apa yang terjadi jika laptop atau ngrok mati saat callback?*
   Payment tetap `pending`. "Cek status" setelah server hidup akan merekonsiliasi dari Duitku.

## 10. Push notification

**File:**
- Backend:
  - `adapters/fcm.ts`
  - `modules/push/{events,messages,recipients}.ts`
  - `modules/devices/*`
  - `lib/events.ts`
- Mobile:
  - `src/features/push/{PushManager.tsx,registration.ts,data.ts,usePushPermission.ts}`

**Alur:**
1. Setelah login, `PushManager` memanggil `registerDevice()`. Fungsi ini meminta izin notifikasi, mengambil token dengan `getDevicePushTokenAsync`, lalu mengirim `PUT /devices/token` (`registerToken`). Token baru dari `addPushTokenListener` juga dikirim. Saat keluar, `unregisterDevice()` menghapus token.
2. Service memicu event setelah commit lewat `emitAfterCommit`.
3. `createPushEvents()` (`push/events.ts`):
   - menentukan penerima: sesi → Praktikan aktif lab itu (`labStudentUids`); izin, denda, dan pembayaran → pemilik record;
   - mengambil token (`tokensForUids`) dan mengirim lewat `fcmGateway().send()`;
   - menghapus token yang tidak valid (`removeTokens`);
   - hanya mencatat jumlah ke log.
4. Ketika notifikasi diketuk, `pushTarget()` memetakan `data.kind` ke rute aplikasi (sesi, `/izin`, `/tagihan`). ID sesi divalidasi lebih dulu.

**Fungsi kunci:** `registerDevice`, `sendToken`, `emitAfterCommit`, `createPushEvents`, `labStudentUids`, `fcmGateway`, `pushTarget`.

**Keputusan desain:**
- **Push dikirim setelah commit dan kegagalannya hanya di-log.** Tidak ada retry atau outbox; itu P2 (D-025, A-009).
- **Payload tidak memuat alasan izin, jumlah, atau data pembayaran** (BR-014). Judul sesi saja yang dikirim.
- **Status di aplikasi selalu yang berlaku.** Push hanya pemberitahuan.
- **Dinonaktifkan dalam mode emulator** (`pushEnabled`).

**Kemungkinan pertanyaan:**
1. *Bagaimana jika push gagal?*
   Aksi bisnis tetap tersimpan. Pengguna melihat status yang benar di aplikasi lewat listener.
2. *Kenapa tidak memakai Cloud Functions trigger?*
   Proyek memakai paket Spark, tanpa Cloud Functions. Push dikirim oleh backend Express setelah commit.
3. *Bagaimana token kedaluwarsa ditangani?*
   FCM mengembalikan kode token tidak valid (`isInvalidTokenCode`), lalu token itu dihapus dari `device_tokens`.

## 11. Peta lab

**File:**
- Mobile:
  - `src/features/map/{MapScreen.tsx,hooks.ts,activity.ts,style.ts}`
  - `src/features/location/useWatchedPosition.ts`
  - `app/praktikan/peta.tsx`, `app/asprak/peta.tsx`, `app/peta.tsx`

**Alur:**
1. `MapScreen` merender peta MapLibre dengan style OpenFreeMap (`MAP_STYLE_URL`).
2. `useMapLabs(active)` mendengarkan lab yang tidak diarsipkan. `useDaySessions(localDate)` mendengarkan sesi hari ini berdasarkan tanggal WIB.
3. `labActivity()` menentukan sesi yang sedang berlangsung dan sesi berikutnya per lab. Hasilnya dipakai untuk penanda dan lembar detail.
4. `useWatchedPosition` menampilkan posisi pengguna. `initialView()` menentukan zoom awal.
5. Listener hanya aktif saat layar Peta difokuskan (`active`).

**Fungsi kunci:** `MapScreen`, `useMapLabs`, `useDaySessions`, `labActivity`, `initialView`.

**Keputusan desain:**
- **Tile OpenFreeMap tanpa API key** (D-032).
- **Data peta tidak bersifat privat.** Lab dan sesi boleh dibaca semua pengguna yang login.
- **Aslab membuka peta dari ikon di header Dashboard** (D-033).
- **Fungsi `labActivity` murni**, sehingga bisa diuji unit.

**Kemungkinan pertanyaan:**
1. *Kenapa tidak Google Maps?*
   Google Maps butuh API key dan billing. OpenFreeMap gratis tanpa registrasi, dan ketentuannya sudah dicek (D-032).
2. *Apakah peta menentukan presensi?*
   Tidak. Peta hanya informasi. Presensi divalidasi server di fitur 6.
3. *Kenapa listener dimatikan saat tab tidak aktif?*
   Tab tetap ter-mount di Expo Router. Tanpa flag `active`, listener akan terus berjalan dan menambah biaya baca.

## 12. Dashboard dan Keuangan Aslab

**File:**
- Mobile:
  - `app/aslab/dashboard.tsx`, `app/aslab/keuangan.tsx`, `app/riwayat-kegiatan.tsx`
  - `src/features/dashboard/{hooks.ts,aggregate.ts,period.ts,PeriodBar.tsx}`

**Alur:**
1. `usePeriod()` dan `PeriodBar` memilih Hari, Minggu, atau Bulan. `periodRange()` menghitung rentangnya dalam WIB.
2. Listener per mata kuliah yang dikelola:
   - `useCourseSessionsInPeriod`;
   - `useCourseLiveSessions`;
   - `useCourseMembers`;
   - `useCourseAttendanceInPeriod`;
   - `useCoursePaidFinesInPeriod`.

   Semua query difilter dengan `courseId`, sesuai syarat rules.
3. Agregasi dilakukan di klien oleh fungsi murni: `ongoingAndUpcoming`, `activityHistory`, `countsLine`, dan `collectedFines`.
4. Keuangan menampilkan denda `paid` dalam periode terpilih beserta totalnya.

**Fungsi kunci:** `periodRange`, `shiftPeriod`, `useCourseAttendanceInPeriod`, `collectedFines`, `activityHistory`.

**Keputusan desain:**
- **Aslab hanya bisa membaca;** semua koreksi lewat perintah backend (D-005).
- **Agregasi di klien dengan query terbatas periode**, karena tidak ada Cloud Functions untuk agregat.
- **Aslab tidak bisa membaca izin**, sehingga dashboard tidak memuat alasan izin.

**Kemungkinan pertanyaan:**
1. *Bagaimana Aslab hanya melihat mata kuliahnya?*
   Query memakai filter `courseId`, dan rules `managesCourse(resource.data.courseId)` menolak dokumen di luar scope.
2. *Kenapa agregasi di klien?*
   Di paket Spark tanpa Functions, dan dengan data satu mata kuliah per periode yang kecil, agregasi di klien cukup dan selalu real-time.
3. *Bagaimana periode "Minggu" ditentukan?*
   Senin 00.00 WIB, selama tujuh hari (`period.ts`).

## 13. Firestore Security Rules

**File:**
- `firestore.rules`
- `firestore.indexes.json`
- Pengujian: `backend/tests/emulator/rules.test.ts`

**Alur dan isi:**
1. Semua akses ditolak secara default. Tidak ada satu pun `allow write`.
2. Fungsi bantu dalam rules:
   - `signedIn()`;
   - `managesCourse(courseId)` membaca `course_managers/{courseId}_{uid}` yang aktif;
   - `assistsLab(labId)` membaca `assistant_assignments/{labId}_{uid}` yang aktif;
   - `isOwnRecordId(recordId)` mencocokkan pola `{sessionId}_{uid}` milik sendiri.
3. Hak baca per koleksi:

   | Koleksi | Siapa yang boleh membaca |
   |---|---|
   | `users` | pemilik saja |
   | `courses`, `labs`, `sessions` | semua pengguna yang login (tidak ada data privat) |
   | `attendance` | pemilik, Asprak lab, Aslab mata kuliah |
   | `fines` | pemilik dan Aslab (tidak termasuk Asprak) |
   | `leave_requests` | pemilik dan Asprak lab (tidak termasuk Aslab) |
   | `payments` | pemilik saja |
   | `import_jobs` dan `rows` | Aslab mata kuliah |
   | `nim_index`, `lab_code_index`, `audit_logs`, `device_tokens` | tidak ada akses klien |

**Keputusan desain:**
- **Rules bukan filter.** Setiap query klien wajib menyertakan field yang dicek rules, misalnya `courseId` atau `labId`.
- **Hanya backend (Admin SDK) yang menulis**, sehingga semua aturan bisnis ada di satu tempat.
- **Setiap aturan baca punya tes Emulator.**

**Kemungkinan pertanyaan:**
1. *Kenapa klien tidak boleh menulis sama sekali?*
   Aturan bisnis seperti keterlambatan, denda, dan scope butuh waktu server dan transaksi multi-dokumen. Menegakkannya di rules rumit dan rawan celah.
2. *Bagaimana Asprak yang dicabut kehilangan akses?*
   `assistsLab` membaca dokumen assignment saat request, jadi `active: false` langsung berlaku.
3. *Bagaimana Praktikan bisa membaca presensinya sebelum dokumen itu ada?*
   Lewat `allow get: if isOwnRecordId(recordId)`. Rules ini mengizinkan GET berdasarkan pola ID.
4. *Bagaimana rules diuji?*
   Dengan `@firebase/rules-unit-testing` di Emulator (`rules.test.ts`), mencakup skenario boleh dan ditolak.

## 14. Demo seeder

**File:**
- `backend/scripts/seed-demo.ts` (runner)
- `backend/scripts/demoData.ts` (fungsi murni)
- `backend/scripts/demo-labs.json`
- `backend/tests/unit/demoData.test.ts`

**Alur:**
1. `npm run seed:demo -- --project <id> [--emulator] [--start-in N] [--out path]`
2. **Guard:**
   - `guardTarget()` mewajibkan `--project` sama dengan `FIREBASE_PROJECT_ID`;
   - kalau variabel host emulator terisi, `--emulator` wajib ada, dan sebaliknya;
   - `SEED_DEMO_PASSWORD` dan `SEED_EMAIL_BASE` hanya dibaca dari env.
3. `parseDemoLabs()` memvalidasi `demo-labs.json`. Placeholder `TODO` ditolak untuk proyek sungguhan.
4. `demoPeople()` menghasilkan daftar orang: 1 Aslab, 3 Asprak, 1 Asprak tambahan ("untuk demo pindah Asprak"), dan 10 Praktikan dengan NIM `2406012419xxxx`. Email dibentuk lewat `plusAddress()`.
5. Data dibuat lewat **fungsi service yang sama dengan API**: `initializeProfile`, `createLab`, `insertAssistant`, `insertStudent`, `createSession`. Data yang sudah ada dipakai ulang.
6. Sesi hari ini dibuat dengan `todayWindow()`: mulai `--start-in` menit lagi, dibulatkan ke menit penuh, berdurasi 100 menit, dan dipotong di tengah malam WIB. Sesi besok dibuat dengan `tomorrowWindow()` pukul 08.00–09.40 WIB.
7. Tabel akun dicetak dan ditulis ke `docs/DEMO_ACCOUNTS.local.md` (gitignored) oleh `accountTable()` dan `renderTable()`. Kata sandi tidak pernah dicetak.

**Keputusan desain:**
- **Lewat service, bukan tulis langsung**, sehingga data demo mematuhi aturan yang sama: scope, keunikan NIM, dan bentrok jadwal.
- **Hanya menambah dan idempoten.** Seeder tidak pernah menimpa atau mengaktifkan ulang data.
- **Guard proyek dan emulator** mencegah seeding ke proyek yang salah.

**Kemungkinan pertanyaan:**
1. *Kenapa tidak menulis langsung ke Firestore?*
   Karena aturan bisnis ada di service. Melewatinya bisa menghasilkan data yang tidak mungkin terjadi di aplikasi.
2. *Apa yang terjadi kalau seeder dijalankan dua kali?*
   Semua yang sudah ada dilaporkan sebagai "dipakai ulang", dan tidak ada duplikat.
3. *Bagaimana kata sandi dijaga?*
   Kata sandi hanya dibaca dari env, tidak pernah dari argumen CLI, tidak di-hardcode, dan tidak dicetak.

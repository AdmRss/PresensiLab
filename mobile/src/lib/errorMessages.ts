// Indonesian messages for backend error codes (docs/API_CONTRACTS.md) and Firebase Auth codes.
const messages: Record<string, string> = {
  // Transport
  TIMEOUT: 'Tidak dapat terhubung ke server. Periksa koneksi atau coba lagi.',
  NETWORK: 'Tidak dapat terhubung ke server. Periksa koneksi atau coba lagi.',
  INTERNAL: 'Terjadi kesalahan di server. Coba lagi.',
  UNKNOWN: 'Permintaan gagal. Coba lagi.',
  // Generic
  UNAUTHENTICATED: 'Sesi login berakhir. Silakan masuk lagi.',
  FORBIDDEN: 'Kamu tidak punya akses untuk tindakan ini.',
  NOT_FOUND: 'Data tidak ditemukan.',
  VALIDATION_FAILED: 'Periksa kembali isian yang ditandai.',
  INVALID_JSON: 'Permintaan tidak valid.',
  // Profiles
  NIM_TAKEN: 'NIM ini sudah dipakai akun lain.',
  PROFILE_EXISTS: 'Profil akun ini sudah dibuat dengan NIM lain.',
  // Labs and memberships
  LAB_CODE_TAKEN: 'Kode lab sudah dipakai lab lain.',
  LAB_ARCHIVED: 'Lab ini sudah diarsipkan.',
  ACCOUNT_NOT_FOUND:
    'Belum ada akun terdaftar dengan NIM ini. Minta yang bersangkutan mendaftar dulu.',
  ALREADY_EXISTS: 'Sudah terdaftar di lab ini.',
  CONFLICT_OTHER_LAB: 'Praktikan ini sudah terdaftar di lab lain. Gunakan Pindahkan.',
  ROLE_CONFLICT:
    'Di mata kuliah yang sama, satu orang tidak boleh menjadi Praktikan sekaligus Asprak.',
  SAME_LAB: 'Sudah berada di lab tujuan.',
  ALREADY_ASSIGNED: 'Asprak ini sudah ditugaskan di lab tujuan.',
  ASPRAK_HAS_FUTURE_SESSIONS:
    'Asprak masih tercatat di sesi yang belum selesai di lab lama. Arsipkan atau selesaikan sesi itu dulu.',
  DIFFERENT_COURSE: 'Lab tujuan berasal dari mata kuliah lain.',
  ACTIVE_LEAVE_IN_OLD_LAB:
    'Masih ada izin aktif untuk sesi mendatang di lab lama. Selesaikan dulu sebelum memindahkan.',
  // Imports
  ACTION_NOT_ALLOWED: 'Pilihan ini tidak tersedia untuk status baris tersebut.',
  ROW_CLOSED: 'Baris ini sudah disimpan atau ditolak.',
  NOT_JOB_OWNER: 'Hanya Aslab yang mengunggah file ini yang bisa mengubahnya.',
  ROWS_CHANGED: 'Baris berubah saat diperiksa. Coba lagi.',
  // Sessions
  SESSION_CONFLICT_LAB: 'Bentrok dengan sesi lain di lab ini pada jam yang sama.',
  SESSION_CONFLICT_ASPRAK: 'Bentrok dengan sesi lain yang kamu pegang pada jam yang sama.',
  SESSION_IN_PAST: 'Waktu mulai harus di masa depan.',
  SESSION_ALREADY_OPENED: 'Sesi sudah pernah dibuka, jadi tidak bisa diubah lagi.',
  SESSION_PAST: 'Sesi sudah lewat dan tidak bisa diubah.',
  SESSION_ARCHIVED: 'Sesi ini sudah diarsipkan.',
  SESSION_HAS_RECORDS: 'Sesi sudah punya presensi, izin atau denda, jadi tidak bisa diarsipkan.',
  OPEN_TOO_EARLY: 'Sesi baru bisa dibuka 15 menit sebelum jadwal mulai.',
  SESSION_ENDED: 'Jadwal sesi sudah berakhir.',
  SESSION_CLOSED: 'Sesi sudah ditutup. Gunakan Buka ulang.',
  SESSION_NOT_OPEN: 'Sesi belum dibuka atau sudah ditutup.',
  REOPEN_NOT_ALLOWED: 'Buka ulang hanya bisa di hari yang sama, sebelum jadwal berakhir.',
  POLICY_INCOMPATIBLE:
    'Toleransi keterlambatan lab lebih panjang dari durasi sesi. Minta Aslab memperbaikinya.',
  // Attendance
  NOT_MEMBER: 'Kamu tidak terdaftar sebagai Praktikan di lab sesi ini.',
  APPROVED_LEAVE: 'Izinmu untuk sesi ini sudah disetujui, jadi presensi tidak diperlukan.',
  ALREADY_ATTENDED: 'Presensimu untuk sesi ini sudah tercatat.',
  LOCATION_STALE:
    'Lokasi sudah terlalu lama atau jam perangkat tidak sesuai. Perbarui lokasi lalu kirim lagi.',
  LOCATION_INACCURATE:
    'Akurasi lokasi lebih dari 50 m. Pindah ke tempat terbuka lalu perbarui lokasi.',
  LOCATION_MOCKED: 'Lokasi terdeteksi palsu (mock). Matikan aplikasi lokasi palsu.',
  OUTSIDE_RADIUS: 'Kamu berada di luar radius lab.',
  INVALID_COORDINATES: 'Koordinat lokasi tidak valid. Perbarui lokasi.',
  // Leave
  LEAVE_CUTOFF: 'Izin hanya bisa diajukan sebelum jadwal sesi dimulai.',
  LEAVE_ALREADY_EXISTS: 'Kamu sudah pernah mengajukan izin untuk sesi ini. Izin tidak bisa diajukan ulang.',
  ATTENDANCE_EXISTS: 'Presensi untuk sesi ini sudah tercatat.',
  LEAVE_NOT_PENDING: 'Izin ini sudah diputuskan atau dibatalkan.',
  AI_NOT_RETRYABLE: 'Analisis AI masih berjalan atau sudah selesai.',
  // Payments
  FINE_ALREADY_PAID: 'Denda ini sudah lunas.',
  PAYMENT_IN_PROGRESS: 'Pembayaran sebelumnya masih disiapkan. Tunggu sebentar lalu ketuk Cek status.',
  PAYMENT_PROVIDER_ERROR: 'Duitku menolak pembuatan pembayaran. Coba lagi nanti.',
  PAYMENT_UNAVAILABLE: 'Layanan pembayaran sedang tidak tersedia. Coba lagi nanti.',
  EMAIL_REQUIRED: 'Akunmu tidak punya email, jadi pembayaran tidak bisa dibuat.',
  // Firebase Auth
  'auth/email-already-in-use': 'Email sudah terdaftar. Silakan masuk.',
  'auth/invalid-email': 'Format email tidak valid.',
  'auth/weak-password': 'Kata sandi minimal 6 karakter.',
  'auth/invalid-credential': 'Email atau kata sandi salah.',
  'auth/wrong-password': 'Email atau kata sandi salah.',
  'auth/user-not-found': 'Email atau kata sandi salah.',
  'auth/too-many-requests': 'Terlalu banyak percobaan. Tunggu sebentar lalu coba lagi.',
  'auth/network-request-failed': 'Tidak bisa terhubung ke server login. Periksa koneksi internet.',
};

export function messageFor(code: string): string {
  return messages[code] ?? messages.UNKNOWN!;
}

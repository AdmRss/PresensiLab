// Indonesian messages for backend error codes (docs/API_CONTRACTS.md) and Firebase Auth codes.
const messages: Record<string, string> = {
  // Transport
  TIMEOUT: 'Server tidak merespons dalam 60 detik. Coba lagi.',
  NETWORK: 'Tidak bisa terhubung ke server. Periksa koneksi internet lalu coba lagi.',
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
  SAME_LAB: 'Praktikan sudah berada di lab tujuan.',
  DIFFERENT_COURSE: 'Lab tujuan berasal dari mata kuliah lain.',
  ACTIVE_LEAVE_IN_OLD_LAB:
    'Masih ada izin aktif untuk sesi mendatang di lab lama. Selesaikan dulu sebelum memindahkan.',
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

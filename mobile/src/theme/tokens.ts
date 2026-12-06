// PresensiLab design tokens ("Stempel"). Source: docs/DESIGN.md. Do not add colors here without updating DESIGN.md.

export const colors = {
  background: '#F4EFE4',
  surface: '#FFFDF8',
  ink: '#1A1A1A',
  textSecondary: '#5E5A52',
  primary: '#0078BF',
  onPrimary: '#FFFFFF',
  primaryTint: '#D6ECF8',
  accent: '#FF48B0',
  accentTint: '#FFD8EE',
  highlight: '#FFE800',
  highlightTint: '#FFF7B2',
  paperGrey: '#E4E0D5',
  backdrop: 'rgba(26, 26, 26, 0.4)',
} as const;

// Font family names as registered by @expo-google-fonts (one family per weight on Android).
export const fonts = {
  display: 'ArchivoBlack_400Regular',
  bodyRegular: 'PlusJakartaSans_400Regular',
  bodyMedium: 'PlusJakartaSans_500Medium',
  bodySemiBold: 'PlusJakartaSans_600SemiBold',
  bodyBold: 'PlusJakartaSans_700Bold',
  mono: 'DMMono_500Medium',
} as const;

export const typography = {
  displayLg: { fontFamily: fonts.display, fontSize: 28, lineHeight: 34, letterSpacing: -0.3 },
  headlineLg: { fontFamily: fonts.display, fontSize: 22, lineHeight: 28, letterSpacing: -0.2 },
  headlineMd: { fontFamily: fonts.display, fontSize: 18, lineHeight: 24, letterSpacing: -0.1 },
  titleMd: { fontFamily: fonts.bodyBold, fontSize: 16, lineHeight: 22 },
  bodyLg: { fontFamily: fonts.bodyMedium, fontSize: 15, lineHeight: 22 },
  bodyMd: { fontFamily: fonts.bodyRegular, fontSize: 14, lineHeight: 20 },
  labelLg: { fontFamily: fonts.bodySemiBold, fontSize: 14, lineHeight: 20, letterSpacing: 0.1 },
  labelMd: { fontFamily: fonts.bodySemiBold, fontSize: 12, lineHeight: 16, letterSpacing: 0.2 },
  monoLg: { fontFamily: fonts.mono, fontSize: 28, lineHeight: 34, letterSpacing: -0.5 },
  monoMd: { fontFamily: fonts.mono, fontSize: 14, lineHeight: 20 },
  monoSm: { fontFamily: fonts.mono, fontSize: 12, lineHeight: 16, letterSpacing: 0.2 },
} as const;

export const spacing = { xs: 4, sm: 8, md: 12, lg: 16, xl: 24, xxl: 32, page: 16 } as const;

export const radius = { sm: 6, md: 8, lg: 10, sheet: 16, full: 9999 } as const;

export const border = { width: 1.5, stamp: 3, focus: 2 } as const;

export const touchTarget = 48;

export const offsetShadow = { x: 2, y: 2, color: colors.ink } as const;

export const motion = {
  stateChange: { duration: 100 }, // ease-out
  surfaceEnter: { duration: 200 }, // cubic-bezier(0.2, 0, 0, 1)
  stampRotation: '-8deg',
  liveChipRotation: '-6deg',
} as const;

type Chip = { label: string; bg: string; border: string; text: string; dashed?: boolean; solid?: boolean };

export const statusChips = {
  attendance: {
    on_time: { label: 'HADIR', bg: colors.primaryTint, border: colors.primary, text: colors.ink },
    late: { label: 'TERLAMBAT', bg: colors.highlightTint, border: colors.ink, text: colors.ink },
    excused: { label: 'IZIN', bg: colors.accentTint, border: colors.accent, text: colors.ink },
    pending: { label: 'BELUM', bg: colors.paperGrey, border: colors.ink, text: colors.ink },
    absent: { label: 'TIDAK HADIR', bg: colors.surface, border: colors.ink, text: colors.ink, dashed: true },
  },
  session: {
    scheduled: { label: 'TERJADWAL', bg: colors.paperGrey, border: colors.ink, text: colors.ink },
    open: { label: '● LIVE', bg: colors.accent, border: colors.ink, text: colors.ink, solid: true },
    overdue: { label: 'WAKTU HABIS', bg: colors.highlightTint, border: colors.ink, text: colors.ink },
    closed: { label: 'SELESAI', bg: colors.primaryTint, border: colors.primary, text: colors.ink },
  },
  leave: {
    pending: { label: 'MENUNGGU', bg: colors.paperGrey, border: colors.ink, text: colors.ink },
    approved: { label: 'DISETUJUI', bg: colors.primaryTint, border: colors.primary, text: colors.ink },
    rejected: { label: 'DITOLAK', bg: colors.surface, border: colors.ink, text: colors.ink },
    withdrawn: { label: 'DIBATALKAN', bg: colors.paperGrey, border: colors.ink, text: colors.ink, dashed: true },
  },
  fine: {
    unpaid: { label: 'BELUM DIBAYAR', bg: colors.accentTint, border: colors.accent, text: colors.ink },
    paid: { label: 'LUNAS', bg: colors.primaryTint, border: colors.primary, text: colors.ink },
  },
  payment: {
    creating: { label: 'MEMPROSES', bg: colors.paperGrey, border: colors.ink, text: colors.ink },
    pending: { label: 'MENUNGGU BAYAR', bg: colors.highlightTint, border: colors.ink, text: colors.ink },
    success: { label: 'BERHASIL', bg: colors.primaryTint, border: colors.primary, text: colors.ink },
    failed: { label: '✕ GAGAL', bg: colors.accent, border: colors.ink, text: colors.ink, solid: true },
    expired: { label: 'KEDALUWARSA', bg: colors.paperGrey, border: colors.ink, text: colors.ink },
  },
  importRow: {
    valid: { label: 'VALID', bg: colors.primaryTint, border: colors.primary, text: colors.ink },
    warning: { label: 'PERIKSA', bg: colors.highlightTint, border: colors.ink, text: colors.ink },
    error: { label: 'ERROR', bg: colors.accent, border: colors.ink, text: colors.ink, solid: true },
    duplicate_in_file: { label: 'DUPLIKAT', bg: colors.highlightTint, border: colors.ink, text: colors.ink },
    already_exists: { label: 'SUDAH ADA', bg: colors.primaryTint, border: colors.primary, text: colors.ink, dashed: true },
    conflict_other_lab: { label: 'DI LAB LAIN', bg: colors.accentTint, border: colors.accent, text: colors.ink },
    waiting_registration: { label: 'MENUNGGU REGISTRASI', bg: colors.paperGrey, border: colors.ink, text: colors.ink },
  },
  location: {
    valid: { label: 'LOKASI VALID', bg: colors.primaryTint, border: colors.primary, text: colors.ink },
    outside: { label: '✕ DI LUAR RADIUS', bg: colors.accent, border: colors.ink, text: colors.ink, solid: true },
    inaccurate: { label: '✕ AKURASI RENDAH', bg: colors.accent, border: colors.ink, text: colors.ink, solid: true },
    mocked: { label: '✕ GPS PALSU', bg: colors.accent, border: colors.ink, text: colors.ink, solid: true },
  },
} satisfies Record<string, Record<string, Chip>>;

// The open-session chip label depends on the viewer (DESIGN §3): Praktikan vs Asprak/Aslab.
export const sessionOpenLabel = { praktikan: '● SESI DIBUKA', staff: '● LIVE' } as const;

import type { PushMessage } from '../../adapters/fcm';

// Push texts (Indonesian, BR-014). They name the session only: never a leave reason, AI output,
// amount, order ID, VA number or any other payment data. `data` holds just what the app needs
// to open the right screen.

export type SessionInfo = { id: string; title: string; classLabel: string; startAt: Date };

const WIB_OFFSET_MS = 7 * 60 * 60 * 1000;
const DAYS = ['Min', 'Sen', 'Sel', 'Rab', 'Kam', 'Jum', 'Sab'];
const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'Mei', 'Jun', 'Jul', 'Agu', 'Sep', 'Okt', 'Nov', 'Des'];
const pad = (n: number) => String(n).padStart(2, '0');

// "Sel, 8 Des 2026 08.00" in Asia/Jakarta (UTC+7 all year).
export function formatWib(instant: Date): string {
  const d = new Date(instant.getTime() + WIB_OFFSET_MS);
  return `${DAYS[d.getUTCDay()]}, ${d.getUTCDate()} ${MONTHS[d.getUTCMonth()]} ${d.getUTCFullYear()} ${pad(d.getUTCHours())}.${pad(d.getUTCMinutes())}`;
}

const sessionLabel = (s: SessionInfo) => (s.classLabel ? `${s.title} · ${s.classLabel}` : s.title);

export const sessionOpenedMessage = (s: SessionInfo): PushMessage => ({
  title: 'Praktikum dibuka',
  body: `${sessionLabel(s)} sudah dibuka. Lakukan presensi sekarang.`,
  data: { kind: 'session', sessionId: s.id },
});

export const sessionChangedMessage = (s: SessionInfo): PushMessage => ({
  title: 'Jadwal praktikum berubah',
  body: `${sessionLabel(s)}: ${formatWib(s.startAt)} WIB`,
  data: { kind: 'session', sessionId: s.id },
});

export const leaveDecidedMessage = (decision: 'approved' | 'rejected', sessionTitle: string): PushMessage =>
  decision === 'approved'
    ? { title: 'Izin disetujui', body: `${sessionTitle}: presensi tercatat IZIN, tanpa denda.`, data: { kind: 'leave' } }
    : { title: 'Izin ditolak', body: `${sessionTitle}: pengajuan izin ditolak oleh Asprak.`, data: { kind: 'leave' } };

export const fineCreatedMessage = (sessionTitle: string): PushMessage => ({
  title: 'Denda keterlambatan',
  body: `${sessionTitle}. Lihat dan bayar di Tagihan.`,
  data: { kind: 'fine' },
});

export const paymentSucceededMessage = (sessionTitle: string): PushMessage => ({
  title: 'Pembayaran berhasil',
  body: `Denda ${sessionTitle} sudah lunas.`,
  data: { kind: 'fine' },
});

export const paymentFailedMessage = (sessionTitle: string): PushMessage => ({
  title: 'Pembayaran gagal',
  body: `Pembayaran denda ${sessionTitle} gagal. Coba bayar lagi dari Tagihan.`,
  data: { kind: 'fine' },
});

export const paymentExpiredMessage = (sessionTitle: string): PushMessage => ({
  title: 'Tautan pembayaran kedaluwarsa',
  body: `Denda ${sessionTitle} belum dibayar. Bayar lagi dari Tagihan.`,
  data: { kind: 'fine' },
});

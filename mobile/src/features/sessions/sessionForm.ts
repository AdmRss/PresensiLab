import { fromWib, toWibParts } from '@/lib/time';

import type { SessionFields } from './api';
import type { Session } from './types';

// Client mirror of the backend session checks (BR-007); the server still decides, including
// overlaps.

export type SessionFormValues = {
  title: string;
  classLabel: string;
  pertemuan: string;
  date: string; // WIB YYYY-MM-DD
  start: string; // WIB HH:mm
  end: string;
};

export type SessionFormErrors = Partial<Record<keyof SessionFormValues, string>>;

export const emptySessionForm = (today: string): SessionFormValues => ({
  title: '',
  classLabel: '',
  pertemuan: '',
  date: today,
  start: '',
  end: '',
});

export function sessionToForm(s: Session): SessionFormValues {
  const start = toWibParts(s.startAt);
  return {
    title: s.title,
    classLabel: s.classLabel,
    pertemuan: s.pertemuan ? String(s.pertemuan) : '',
    date: start.date,
    start: start.time,
    end: toWibParts(s.endAt).time,
  };
}

const MAX_MS = 6 * 60 * 60 * 1000;

export function validateSessionForm(
  v: SessionFormValues,
  now: Date,
): { errors: SessionFormErrors; fields?: SessionFields } {
  const errors: SessionFormErrors = {};
  const title = v.title.trim();
  const classLabel = v.classLabel.trim();
  if (!title) errors.title = 'Judul sesi wajib diisi.';
  else if (title.length > 100) errors.title = 'Judul maksimal 100 karakter.';
  if (!classLabel) errors.classLabel = 'Kelas wajib diisi.';
  else if (classLabel.length > 40) errors.classLabel = 'Kelas maksimal 40 karakter.';

  let pertemuan: number | null = null;
  if (v.pertemuan.trim()) {
    const n = Number(v.pertemuan.trim());
    if (!Number.isInteger(n) || n < 1 || n > 100) errors.pertemuan = 'Pertemuan 1–100.';
    else pertemuan = n;
  }

  const startAt = v.start ? fromWib(v.date, v.start) : null;
  const endAt = v.end ? fromWib(v.date, v.end) : null;
  if (!startAt) errors.start = 'Pilih tanggal dan jam mulai.';
  if (!endAt) errors.end = 'Pilih jam selesai.';
  if (startAt && endAt) {
    if (endAt.getTime() <= startAt.getTime()) errors.end = 'Jam selesai harus setelah jam mulai.';
    else if (endAt.getTime() - startAt.getTime() > MAX_MS) errors.end = 'Durasi maksimal 6 jam.';
    if (startAt.getTime() <= now.getTime()) errors.start = 'Waktu mulai harus di masa depan.';
  }

  if (Object.keys(errors).length > 0 || !startAt || !endAt) return { errors };
  return {
    errors,
    fields: {
      title,
      classLabel,
      pertemuan,
      startAt: startAt.toISOString(),
      endAt: endAt.toISOString(),
    },
  };
}

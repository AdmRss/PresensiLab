// Client-side checks mirror the backend (backend/src/lib/normalize.ts); the server still decides.
export const normalizeNim = (value: string) => value.trim().toUpperCase();

export function nimError(value: string): string | undefined {
  const nim = normalizeNim(value);
  if (!nim) return 'NIM wajib diisi.';
  if (!/^[A-Z0-9.-]{3,30}$/.test(nim))
    return 'NIM 3–30 karakter: huruf, angka, titik atau tanda hubung.';
  return undefined;
}

export function nameError(value: string): string | undefined {
  const name = value.trim();
  if (!name) return 'Nama wajib diisi.';
  if (name.length > 100) return 'Nama maksimal 100 karakter.';
  return undefined;
}

export function emailError(value: string): string | undefined {
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value.trim())) return 'Masukkan email yang valid.';
  return undefined;
}

export function passwordError(value: string): string | undefined {
  if (value.length < 6) return 'Kata sandi minimal 6 karakter.';
  return undefined;
}

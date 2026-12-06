// Indonesian formats (DESIGN §1): Rp10.000, decimal comma accepted on input.
export const formatRupiah = (amount: number) =>
  `Rp${Math.round(amount)
    .toString()
    .replace(/\B(?=(\d{3})+(?!\d))/g, '.')}`;

export const parseDecimal = (value: string): number => {
  const normalized = value.trim().replace(',', '.');
  return normalized === '' ? NaN : Number(normalized);
};

// Whole numbers; dots and spaces used as thousand separators are ignored ("10.000" -> 10000).
export const parseInteger = (value: string): number => {
  const normalized = value.trim().replace(/[.\s]/g, '');
  return /^-?\d+$/.test(normalized) ? Number(normalized) : NaN;
};

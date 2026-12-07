import Papa from 'papaparse';

import { COORDINATE_FIELDS, TEMPLATES, type ImportKind } from './templates';

// IMP-003 / BR-006 client-side parsing. The server revalidates every value; this only turns
// the file into rows of plain strings. Rules:
// - UTF-8 BOM stripped; comma or semicolon delimiter (taken from the header line);
// - every value stays text, so NIM leading zeros survive;
// - the header must match the chosen template exactly (wrong template rejected);
// - a decimal comma in coordinates becomes a dot (needs quotes or a semicolon file);
// - trailing empty cells (Excel ";;;") are ignored; a row with more cells than the header is
//   flagged (usually an unquoted decimal comma in a comma-separated file).

export const MAX_IMPORT_ROWS = 500;
const MAX_CELL = 200;

export type ParsedRow = { rowNumber: number; fields: Record<string, string>; columnMismatch?: boolean };

export type ParseError = 'EMPTY_FILE' | 'WRONG_HEADER' | 'NO_ROWS' | 'TOO_MANY_ROWS';

export type ParseResult =
  | { ok: true; rows: ParsedRow[]; delimiter: ',' | ';' }
  | { ok: false; error: ParseError; found?: string };

const trimTrailingEmpty = (cells: string[]) => {
  const out = [...cells];
  while (out.length > 0 && out[out.length - 1] === '') out.pop();
  return out;
};

export const normalizeCell = (header: string, value: string) => {
  const v = value.trim().slice(0, MAX_CELL);
  return COORDINATE_FIELDS.has(header) ? v.replace(/^(-?\d+),(\d+)$/, '$1.$2') : v;
};

export function parseImportCsv(text: string, kind: ImportKind): ParseResult {
  const clean = text.replace(/^﻿/, '');
  if (clean.trim() === '') return { ok: false, error: 'EMPTY_FILE' };

  const firstLine = clean.split(/\r?\n/, 1)[0] ?? '';
  const delimiter = firstLine.includes(';') ? ';' : ',';
  const parsed = Papa.parse<string[]>(clean, { delimiter, skipEmptyLines: 'greedy', dynamicTyping: false });
  const [headerRow, ...body] = parsed.data;

  const expected = TEMPLATES[kind].headers;
  const header = trimTrailingEmpty((headerRow ?? []).map((c) => c.trim()));
  if (header.length !== expected.length || header.some((cell, i) => cell !== expected[i])) {
    return { ok: false, error: 'WRONG_HEADER', found: header.join(delimiter) };
  }
  if (body.length === 0) return { ok: false, error: 'NO_ROWS' };
  if (body.length > MAX_IMPORT_ROWS) return { ok: false, error: 'TOO_MANY_ROWS' };

  const rows = body.map((cells, i): ParsedRow => {
    const values = trimTrailingEmpty(cells.map((c) => c.trim()));
    const fields = Object.fromEntries(expected.map((h, j) => [h, normalizeCell(h, values[j] ?? '')]));
    return values.length > expected.length
      ? { rowNumber: i + 1, fields, columnMismatch: true }
      : { rowNumber: i + 1, fields };
  });
  return { ok: true, rows, delimiter };
}

export function parseErrorText(error: ParseError, kind: ImportKind): string {
  const title = TEMPLATES[kind].title;
  switch (error) {
    case 'EMPTY_FILE':
      return 'File kosong.';
    case 'WRONG_HEADER':
      return `Header tidak sesuai template ${title}. Unduh template ${title}, isi datanya, lalu pilih file lagi.`;
    case 'NO_ROWS':
      return 'File hanya berisi header, belum ada baris data.';
    case 'TOO_MANY_ROWS':
      return `Maksimal ${MAX_IMPORT_ROWS} baris per file. Pecah file menjadi beberapa bagian.`;
  }
}

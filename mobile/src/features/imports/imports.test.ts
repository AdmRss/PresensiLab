import { MAX_IMPORT_ROWS, parseErrorText, parseImportCsv } from './csv';
import {
  actionForTap,
  commitPreview,
  commitSummaryLine,
  filterRows,
  rowChip,
  rowHint,
  summaryLine,
  toggleOptions,
} from './rowView';
import { TEMPLATES, templateCsv } from './templates';
import type { ImportRow, JobCounts } from './types';

const PERSON = 'nim,nama,email,kode_lab';
const LAB = 'kode_mk,kode_lab,nama_lab,lokasi,latitude,longitude,radius_m,grace_period_min,fine_amount_idr';

describe('templates (IMP-001, BR-006)', () => {
  it('has the BR-006 headers and no sample rows', () => {
    expect(templateCsv('labs')).toBe(`${LAB}\r\n`);
    expect(templateCsv('students')).toBe(`${PERSON}\r\n`);
    expect(templateCsv('assistants')).toBe(`${PERSON}\r\n`);
    expect(TEMPLATES.labs.headers).toContain('kode_mk');
    expect(TEMPLATES.labs.headers).toContain('fine_amount_idr');
  });

  it('every template parses back as header-only (NO_ROWS)', () => {
    expect(parseImportCsv(templateCsv('labs'), 'labs')).toEqual({ ok: false, error: 'NO_ROWS' });
    expect(parseImportCsv(templateCsv('students'), 'students')).toEqual({ ok: false, error: 'NO_ROWS' });
  });
});

describe('parseImportCsv (IMP-003)', () => {
  it('strips the BOM and keeps NIM leading zeros as text', () => {
    const r = parseImportCsv(`﻿${PERSON}\r\n0012345678,Sinta,sinta@kampus.ac.id,lab-a\r\n`, 'students');
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    expect(r.delimiter).toBe(',');
    expect(r.rows).toEqual([
      { rowNumber: 1, fields: { nim: '0012345678', nama: 'Sinta', email: 'sinta@kampus.ac.id', kode_lab: 'lab-a' } },
    ]);
  });

  it('reads semicolon files and turns a decimal comma in coordinates into a dot', () => {
    const text = `${LAB.replace(/,/g, ';')}\nIF101;LAB-A;Lab A;Gedung F;-6,9730;107,6300;50;15;10.000\n`;
    const r = parseImportCsv(text, 'labs');
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    expect(r.delimiter).toBe(';');
    expect(r.rows[0].fields).toMatchObject({ latitude: '-6.9730', longitude: '107.6300', fine_amount_idr: '10.000' });
    expect(r.rows[0].columnMismatch).toBeUndefined();
  });

  it('accepts quoted decimal commas in a comma file and flags unquoted ones', () => {
    const quoted = parseImportCsv(`${LAB}\nIF101,LAB-A,Lab A,"Gedung F, lt 2","-6,9730","107,6300",50,15,10000\n`, 'labs');
    expect(quoted.ok && quoted.rows[0].fields).toMatchObject({ lokasi: 'Gedung F, lt 2', latitude: '-6.9730' });
    const bare = parseImportCsv(`${LAB}\nIF101,LAB-A,Lab A,Gedung F,-6,9730,107,6300,50,15,10000\n`, 'labs');
    expect(bare.ok && bare.rows[0].columnMismatch).toBe(true);
  });

  it('ignores Excel trailing empty cells and blank lines', () => {
    const text = `${PERSON.replace(/,/g, ';')};;;\r\n001;A;;LAB-A;;\r\n;;;\r\n\r\n002;B;;LAB-B\r\n`;
    const r = parseImportCsv(text, 'students');
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    expect(r.rows.map((x) => x.fields.nim)).toEqual(['001', '002']);
    expect(r.rows[0].fields.email).toBe('');
    expect(r.rows.every((x) => !x.columnMismatch)).toBe(true);
  });

  it('pads short rows with empty strings (the server reports what is missing)', () => {
    const r = parseImportCsv(`${PERSON}\n001,A\n`, 'students');
    expect(r.ok && r.rows[0].fields).toEqual({ nim: '001', nama: 'A', email: '', kode_lab: '' });
  });

  it('rejects a wrong, reordered or differently cased header', () => {
    expect(parseImportCsv(`${PERSON}\n001,A,,LAB-A\n`, 'labs')).toMatchObject({ ok: false, error: 'WRONG_HEADER' });
    expect(parseImportCsv(`nama,nim,email,kode_lab\n`, 'students')).toMatchObject({ ok: false, error: 'WRONG_HEADER' });
    expect(parseImportCsv(`NIM,nama,email,kode_lab\n`, 'students')).toMatchObject({ ok: false, error: 'WRONG_HEADER' });
    expect(parseImportCsv(`nim,nama,email\n`, 'students')).toMatchObject({
      ok: false,
      error: 'WRONG_HEADER',
      found: 'nim,nama,email',
    });
  });

  it('tolerates spaces around header cells', () => {
    const r = parseImportCsv(` nim , nama ,email,kode_lab\n001,A,,LAB-A\n`, 'assistants');
    expect(r.ok).toBe(true);
  });

  it('rejects empty files and enforces the row cap', () => {
    expect(parseImportCsv('', 'students')).toEqual({ ok: false, error: 'EMPTY_FILE' });
    expect(parseImportCsv('﻿  \r\n', 'students')).toEqual({ ok: false, error: 'EMPTY_FILE' });
    const rows = (n: number) => Array.from({ length: n }, (_, i) => `${1000 + i},X,,LAB-A`).join('\n');
    const atCap = parseImportCsv(`${PERSON}\n${rows(MAX_IMPORT_ROWS)}\n`, 'students');
    expect(atCap.ok && atCap.rows.length).toBe(MAX_IMPORT_ROWS);
    expect(parseImportCsv(`${PERSON}\n${rows(MAX_IMPORT_ROWS + 1)}\n`, 'students')).toEqual({
      ok: false,
      error: 'TOO_MANY_ROWS',
    });
  });

  it('numbers rows from 1 after the header and clips long cells', () => {
    const r = parseImportCsv(`${PERSON}\n001,${'x'.repeat(300)},,LAB-A\n002,B,,LAB-A\n`, 'students');
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    expect(r.rows.map((x) => x.rowNumber)).toEqual([1, 2]);
    expect(r.rows[0].fields.nama).toHaveLength(200);
  });

  it('error texts are Indonesian and name the template', () => {
    expect(parseErrorText('WRONG_HEADER', 'assistants')).toContain('template Asprak');
    expect(parseErrorText('TOO_MANY_ROWS', 'labs')).toContain('500');
  });
});

const row = (over: Partial<ImportRow> = {}): ImportRow => ({
  id: '1',
  rowNumber: 1,
  fields: { nim: '001', nama: 'Sinta', email: '', kode_lab: 'lab-a' },
  validationStatus: 'valid',
  errorCode: null,
  warnings: [],
  duplicateOf: null,
  conflictLabId: null,
  conflictMembershipId: null,
  action: 'insert',
  commitStatus: 'pending',
  commitError: null,
  result: null,
  ...over,
});

const labels = (r: ImportRow) =>
  toggleOptions(r).map((o) => `${o.label}${o.enabled ? '' : '(off)'}${o.selected ? '*' : ''}`);

describe('row chips (DESIGN §3)', () => {
  it('maps states, specific error labels and duplicates', () => {
    expect(rowChip(row())).toEqual({ kind: 'importRow', status: 'valid' });
    expect(rowChip(row({ validationStatus: 'error', errorCode: 'NIM_EMPTY', action: 'deny' }))).toEqual({
      kind: 'importRow',
      status: 'error',
      label: 'NIM KOSONG',
    });
    expect(rowChip(row({ validationStatus: 'error', errorCode: 'SOMETHING_NEW' })).label).toBe('ERROR');
    expect(rowChip(row({ validationStatus: 'duplicate_in_file', duplicateOf: 3 })).label).toBe('DUPLIKAT · BARIS #03');
    expect(rowChip(row({ validationStatus: 'waiting_registration' }))).toEqual({
      kind: 'importRow',
      status: 'waiting_registration',
    });
  });

  it('closed rows show their commit result', () => {
    expect(rowChip(row({ commitStatus: 'committed', result: 'created' })).label).toBe('DITAMBAHKAN');
    expect(rowChip(row({ commitStatus: 'committed', result: 'updated' })).label).toBe('DIPERBARUI');
    expect(rowChip(row({ commitStatus: 'denied', action: 'deny' })).label).toBe('DITOLAK');
    expect(rowChip(row({ commitStatus: 'failed', commitError: 'RETRY' })).label).toBe('✕ GAGAL');
  });

  it('hints explain the next step', () => {
    expect(rowHint(row({ validationStatus: 'waiting_registration' }))).toContain('Cek ulang akun');
    expect(rowHint(row({ validationStatus: 'conflict_other_lab' }))).toContain('Pindahkan');
    expect(rowHint(row({ validationStatus: 'warning', warnings: ['NAME_DIFFERS'] }))).toContain('nama akun');
    expect(rowHint(row({ commitStatus: 'failed', commitError: 'STATE_CHANGED' }))).toContain('berubah');
    expect(rowHint(row({ commitStatus: 'committed', result: 'created' }))).toBeNull();
  });
});

describe('DecisionToggle rules (DESIGN §4, D-035)', () => {
  it('valid and warning rows can be accepted or denied', () => {
    expect(labels(row())).toEqual(['Terima*', 'Tolak']);
    expect(labels(row({ validationStatus: 'warning', action: 'deny' }))).toEqual(['Terima', 'Tolak*']);
  });

  it('error, duplicate and other-lab rows can only be denied', () => {
    for (const s of ['error', 'duplicate_in_file', 'conflict_other_lab'] as const) {
      expect(labels(row({ validationStatus: s, action: 'deny' }))).toEqual(['Terima(off)', 'Tolak*']);
    }
  });

  it('already_exists offers Perbarui', () => {
    expect(labels(row({ validationStatus: 'already_exists', action: 'deny' }))).toEqual([
      'Terima(off)',
      'Perbarui',
      'Tolak*',
    ]);
  });

  it('waiting rows: Terima disabled, Tolak toggles between denied and waiting', () => {
    const waiting = row({ validationStatus: 'waiting_registration', action: 'insert' });
    expect(labels(waiting)).toEqual(['Terima(off)', 'Tolak']);
    const [terima, tolak] = toggleOptions(waiting);
    expect(actionForTap(waiting, terima)).toBeNull();
    expect(actionForTap(waiting, tolak)).toBe('deny');
    const denied = { ...waiting, action: 'deny' as const };
    expect(actionForTap(denied, toggleOptions(denied)[1])).toBe('insert');
  });

  it('tapping the selected option sends nothing', () => {
    const r = row();
    const [terima, tolak] = toggleOptions(r);
    expect(actionForTap(r, terima)).toBeNull();
    expect(actionForTap(r, tolak)).toBe('deny');
  });
});

describe('filters and summaries', () => {
  const rows = [
    row({ id: '1' }),
    row({ id: '2', validationStatus: 'warning' }),
    row({ id: '3', validationStatus: 'error', action: 'deny' }),
    row({ id: '4', validationStatus: 'waiting_registration' }),
    row({ id: '5', validationStatus: 'waiting_registration', action: 'deny' }),
    row({ id: '6', validationStatus: 'already_exists', action: 'update' }),
    row({ id: '7', commitStatus: 'committed', result: 'created' }),
  ];

  it('filters by state group', () => {
    expect(filterRows(rows, 'all')).toHaveLength(7);
    expect(filterRows(rows, 'valid').map((r) => r.id)).toEqual(['1', '2', '7']);
    expect(filterRows(rows, 'waiting').map((r) => r.id)).toEqual(['4', '5']);
    expect(filterRows(rows, 'existing').map((r) => r.id)).toEqual(['6']);
  });

  it('commit preview counts open rows only; waiting rows that are not denied stay waiting', () => {
    expect(commitPreview(rows)).toEqual({ save: 3, deny: 2, waiting: 1 });
  });

  it('summary lines', () => {
    const counts: JobCounts = {
      total: 32,
      valid: 24,
      warning: 2,
      error: 3,
      duplicate: 2,
      existing: 0,
      conflict: 0,
      waiting: 1,
      created: 0,
      updated: 0,
      failed: 0,
      denied: 0,
      pending: 32,
    };
    expect(summaryLine(counts)).toBe('32 baris · 26 valid · 3 error · 2 duplikat · 1 menunggu registrasi');
    expect(commitSummaryLine({ created: 5, updated: 1, failed: 0, waiting: 2, denied: 3 })).toBe(
      '5 ditambahkan · 1 diperbarui · 0 gagal · 2 menunggu registrasi · 3 ditolak',
    );
  });
});

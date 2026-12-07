// IMP-001: three separate CSV templates with the BR-006 headers. Header line only: no sample
// rows (they would be imported by mistake) and no sample fine amount (BR-006).

export type ImportKind = 'labs' | 'students' | 'assistants';

export const IMPORT_KINDS: ImportKind[] = ['labs', 'students', 'assistants'];

const LAB_HEADERS = [
  'kode_mk',
  'kode_lab',
  'nama_lab',
  'lokasi',
  'latitude',
  'longitude',
  'radius_m',
  'grace_period_min',
  'fine_amount_idr',
] as const;
const PERSON_HEADERS = ['nim', 'nama', 'email', 'kode_lab'] as const;

export const TEMPLATES: Record<
  ImportKind,
  { headers: readonly string[]; filename: string; title: string; description: string }
> = {
  labs: {
    headers: LAB_HEADERS,
    filename: 'template_lab.csv',
    title: 'Lab',
    description: 'Kode MK, kode dan nama lab, lokasi, koordinat, radius, toleransi, denda',
  },
  students: {
    headers: PERSON_HEADERS,
    filename: 'template_praktikan.csv',
    title: 'Praktikan',
    description: 'NIM, nama, email dan kode lab Praktikan',
  },
  assistants: {
    headers: PERSON_HEADERS,
    filename: 'template_asprak.csv',
    title: 'Asprak',
    description: 'NIM, nama, email dan kode lab Asprak',
  },
};

export const templateCsv = (kind: ImportKind) => `${TEMPLATES[kind].headers.join(',')}\r\n`;

export const COORDINATE_FIELDS = new Set(['latitude', 'longitude']);

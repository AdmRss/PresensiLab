import { z } from 'zod';

// IMP-001..004, BR-006. The app parses the CSV and sends plain strings; the server normalizes
// and revalidates everything (IMP-003-AC05). Unknown keys are rejected, so a client can never
// send a validation state, action outcome or target ID.

export const MAX_IMPORT_ROWS = 500;

export const IMPORT_TYPES = ['labs', 'students', 'assistants'] as const;
export type ImportType = (typeof IMPORT_TYPES)[number];

// BR-006 template headers, in order.
export const LAB_HEADERS = [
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
export const PERSON_HEADERS = ['nim', 'nama', 'email', 'kode_lab'] as const;

const cell = z.string().max(200);

export const labRowFieldsSchema = z
  .object(Object.fromEntries(LAB_HEADERS.map((h) => [h, cell])) as Record<(typeof LAB_HEADERS)[number], typeof cell>)
  .strict();
export const personRowFieldsSchema = z
  .object(Object.fromEntries(PERSON_HEADERS.map((h) => [h, cell])) as Record<(typeof PERSON_HEADERS)[number], typeof cell>)
  .strict();

export type LabRowFields = z.infer<typeof labRowFieldsSchema>;
export type PersonRowFields = z.infer<typeof personRowFieldsSchema>;
export type RowFields = LabRowFields | PersonRowFields;

const rowNumber = z.number().int().min(1).max(100_000);

const rowsOf = <T extends z.ZodType>(fields: T) =>
  z
    .array(z.object({ rowNumber, fields, columnMismatch: z.boolean().optional() }).strict())
    .min(1)
    .max(MAX_IMPORT_ROWS)
    .refine((rows) => new Set(rows.map((r) => r.rowNumber)).size === rows.length, { message: 'Duplicate rowNumber' });

const jobBase = {
  courseId: z.string().trim().min(1).max(64),
  filename: z.string().trim().min(1).max(120),
};

export const createImportSchema = z.discriminatedUnion('type', [
  z.object({ type: z.literal('labs'), ...jobBase, rows: rowsOf(labRowFieldsSchema) }).strict(),
  z.object({ type: z.literal('students'), ...jobBase, rows: rowsOf(personRowFieldsSchema) }).strict(),
  z.object({ type: z.literal('assistants'), ...jobBase, rows: rowsOf(personRowFieldsSchema) }).strict(),
]);
export type CreateImportInput = z.infer<typeof createImportSchema>;

export const ROW_ACTIONS = ['insert', 'update', 'deny'] as const;
export type RowAction = (typeof ROW_ACTIONS)[number];

// Field keys are checked against the job's template in the service (the type is on the job).
export const patchRowSchema = z
  .object({ fields: z.record(z.string(), cell).optional(), action: z.enum(ROW_ACTIONS).optional() })
  .strict()
  .refine((v) => v.fields !== undefined || v.action !== undefined, { message: 'fields or action is required' });
export type PatchRowInput = z.infer<typeof patchRowSchema>;

export const rowIdsSchema = z
  .object({ rowIds: z.array(z.string().regex(/^\d{1,6}$/)).min(1).max(MAX_IMPORT_ROWS).optional() })
  .strict();
export type RowIdsInput = z.infer<typeof rowIdsSchema>;

export const fieldsSchemaFor = (type: ImportType) => (type === 'labs' ? labRowFieldsSchema : personRowFieldsSchema);

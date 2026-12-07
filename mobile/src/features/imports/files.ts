import * as DocumentPicker from 'expo-document-picker';
import { File, Paths } from 'expo-file-system';
import * as Sharing from 'expo-sharing';

import { TEMPLATES, templateCsv, type ImportKind } from './templates';

// IMP-001 "Unduh template": write the CSV to the app cache and open the Android share sheet,
// where the Aslab can save it (Files, Drive) or send it. Picking reads a copy in the app cache.
// The raw file never leaves the device (BR-006: no Firebase Storage).

export async function shareTemplate(kind: ImportKind): Promise<void> {
  const template = TEMPLATES[kind];
  const file = new File(Paths.cache, template.filename);
  file.create({ overwrite: true });
  await file.write(templateCsv(kind));
  await Sharing.shareAsync(file.uri, {
    mimeType: 'text/csv',
    dialogTitle: `Simpan template ${template.title}`,
  });
}

const CSV_TYPES = ['text/csv', 'text/comma-separated-values', 'text/plain', 'application/vnd.ms-excel', 'application/csv'];

export type PickedCsv = { name: string; text: string };

export async function pickCsv(): Promise<PickedCsv | null> {
  const result = await DocumentPicker.getDocumentAsync({ type: CSV_TYPES, copyToCacheDirectory: true, multiple: false });
  if (result.canceled) return null;
  const asset = result.assets[0];
  if (!asset) return null;
  const text = await new File(asset.uri).text();
  return { name: asset.name, text };
}

export const isCsvName = (name: string) => /\.csv$/i.test(name.trim());

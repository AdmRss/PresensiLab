import { useState } from 'react';
import { Text } from 'react-native';

import { BottomSheet } from '@/components/BottomSheet';
import { Button } from '@/components/Button';
import { CommandStatus } from '@/components/CommandStatus';
import { TextField } from '@/components/TextField';
import { useCommand } from '@/lib/useCommand';
import { colors, typography } from '@/theme/tokens';

import { patchImportRow } from './api';
import { FIELD_LABELS, rowHint, rowLabel } from './rowView';
import { TEMPLATES, type ImportKind } from './templates';
import type { ImportRow } from './types';

// IMP-002 edit row: correct or fill values; the server revalidates the row and the list
// shows the new state from Firestore once the change is committed.
export function RowEditSheet({
  kind,
  jobId,
  row,
  onClose,
}: {
  kind: ImportKind;
  jobId: string;
  row: ImportRow;
  onClose: () => void;
}) {
  const headers = TEMPLATES[kind].headers;
  const [values, setValues] = useState<Record<string, string>>(() =>
    Object.fromEntries(headers.map((h) => [h, row.fields[h] ?? ''])),
  );
  const command = useCommand(patchImportRow);
  const hint = rowHint(row);

  const changed = Object.fromEntries(headers.filter((h) => values[h] !== (row.fields[h] ?? '')).map((h) => [h, values[h] ?? '']));
  const save = async () => {
    const out = await command.run(jobId, row.id, { fields: changed });
    if (out) onClose();
  };

  return (
    <BottomSheet
      visible
      title={`Edit baris ${rowLabel(row.rowNumber)}`}
      onClose={onClose}
      dismissable={!command.running}
      actions={
        <>
          <Button
            label="Simpan perubahan"
            onPress={save}
            loading={command.running}
            disabled={Object.keys(changed).length === 0}
          />
          <Button variant="secondary" label="Batal" onPress={onClose} disabled={command.running} />
        </>
      }
    >
      {hint ? <Text style={[typography.bodyMd, { color: colors.textSecondary }]}>{hint}</Text> : null}
      {headers.map((h) => {
        const spec = FIELD_LABELS[h] ?? { label: h };
        return (
          <TextField
            key={h}
            label={spec.label}
            value={values[h]}
            onChangeText={(text) => setValues((v) => ({ ...v, [h]: text }))}
            mono={spec.mono}
            unit={spec.unit}
            autoCapitalize={h === 'email' ? 'none' : h === 'nama' || h === 'nama_lab' || h === 'lokasi' ? 'words' : 'characters'}
            keyboardType={h === 'email' ? 'email-address' : spec.numeric ? 'numbers-and-punctuation' : 'default'}
            autoCorrect={false}
          />
        );
      })}
      <CommandStatus running={command.running} slow={command.slow} error={command.error} onRetry={command.retry} />
    </BottomSheet>
  );
}

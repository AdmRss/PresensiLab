import { useState } from 'react';
import { Linking, StyleSheet, Text, View } from 'react-native';

import { Button } from '@/components/Button';
import { CommandStatus } from '@/components/CommandStatus';
import { FormSection } from '@/components/FormSection';
import { Banner } from '@/components/States';
import { TextField } from '@/components/TextField';
import type { CommandOptions } from '@/lib/api';
import { useCommand } from '@/lib/useCommand';
import { colors, spacing, typography } from '@/theme/tokens';

import { createLab, updateLab } from './api';
import {
  emptyLabForm,
  labToForm,
  validateLabForm,
  type LabFormErrors,
  type LabFormValues,
} from './labFormModel';
import type { Lab } from './types';
import { useLocationFix } from '@/features/location/useLocationFix';

type Props =
  | { mode: 'create'; courseId: string; onSaved: (lab: Lab) => void }
  | { mode: 'edit'; lab: Lab; onSaved: (lab: Lab) => void };

const submitLab = async (
  options: CommandOptions,
  props: Props,
  values: LabFormValues,
): Promise<Lab | undefined> => {
  const { fields, code } = validateLabForm(values, props.mode);
  if (!fields) return undefined;
  return props.mode === 'create'
    ? createLab(options, { courseId: props.courseId, code, ...fields })
    : updateLab(options, props.lab.id, fields);
};

// LAB-001/005/006 form: identity, location (radius >= 50 m), policy (grace 0-60, fine).
export function LabForm(props: Props) {
  const [values, setValues] = useState<LabFormValues>(
    props.mode === 'edit' ? labToForm(props.lab) : emptyLabForm,
  );
  const [touched, setTouched] = useState(false);
  const command = useCommand(submitLab);
  const location = useLocationFix();

  const { errors } = validateLabForm(values, props.mode);
  const serverErrors: LabFormErrors = Object.fromEntries(
    Object.keys(command.error?.fieldErrors ?? {}).map((key) => [
      key,
      'Nilai ditolak server. Periksa kembali.',
    ]),
  );
  const errorFor = (key: keyof LabFormValues) =>
    (touched ? errors[key] : undefined) ?? serverErrors[key];
  const set = (key: keyof LabFormValues) => (value: string) =>
    setValues((v) => ({ ...v, [key]: value }));

  const useMyLocation = async () => {
    const fix = await location.locate();
    if (fix)
      setValues((v) => ({
        ...v,
        latitude: fix.latitude.toFixed(6),
        longitude: fix.longitude.toFixed(6),
      }));
  };

  const submit = async () => {
    setTouched(true);
    if (Object.keys(errors).length > 0) return;
    const saved = await command.run(props, values);
    if (saved) props.onSaved(saved);
  };

  const loc = location.state;
  return (
    <View style={styles.form}>
      <FormSection title="Identitas" divider={false}>
        <TextField
          label="Kode lab"
          value={values.code}
          onChangeText={set('code')}
          autoCapitalize="characters"
          mono
          editable={props.mode === 'create'}
          helper={
            props.mode === 'create'
              ? 'Unik dan tidak bisa diubah setelah disimpan.'
              : 'Kode lab tidak bisa diubah.'
          }
          error={errorFor('code')}
        />
        <TextField
          label="Nama lab"
          value={values.name}
          onChangeText={set('name')}
          error={errorFor('name')}
        />
        <TextField
          label="Label lokasi"
          value={values.locationLabel}
          onChangeText={set('locationLabel')}
          placeholder="Gedung B lantai 2"
          error={errorFor('locationLabel')}
        />
      </FormSection>

      <FormSection title="Lokasi">
        <Button
          variant="secondary"
          label="Gunakan lokasi saat ini"
          onPress={useMyLocation}
          loading={loc.status === 'locating'}
        />
        {loc.status === 'done' ? (
          <Text style={[typography.monoSm, styles.ink]}>
            {loc.fix.accuracyM === null
              ? 'Akurasi tidak tersedia'
              : `Akurasi ±${Math.round(loc.fix.accuracyM)} m`}
          </Text>
        ) : null}
        {loc.status === 'error' ? (
          <Banner
            variant="warning"
            text={`${loc.message} Koordinat tetap bisa diisi manual.`}
            action={
              loc.canOpenSettings ? (
                <Button
                  variant="secondary"
                  label="Buka Pengaturan"
                  onPress={() => Linking.openSettings()}
                />
              ) : undefined
            }
          />
        ) : null}
        <TextField
          label="Latitude"
          value={values.latitude}
          onChangeText={set('latitude')}
          keyboardType="numbers-and-punctuation"
          mono
          error={errorFor('latitude')}
        />
        <TextField
          label="Longitude"
          value={values.longitude}
          onChangeText={set('longitude')}
          keyboardType="numbers-and-punctuation"
          mono
          error={errorFor('longitude')}
        />
        <TextField
          label="Radius presensi"
          value={values.radiusM}
          onChangeText={set('radiusM')}
          keyboardType="number-pad"
          mono
          unit="m"
          helper="Minimal 50 m."
          error={errorFor('radiusM')}
        />
      </FormSection>

      <FormSection title="Kebijakan">
        <TextField
          label="Toleransi keterlambatan"
          value={values.gracePeriodMin}
          onChangeText={set('gracePeriodMin')}
          keyboardType="number-pad"
          mono
          unit="menit"
          helper="0–60 menit setelah jadwal mulai."
          error={errorFor('gracePeriodMin')}
        />
        <TextField
          label="Denda keterlambatan"
          value={values.fineAmountIdr}
          onChangeText={set('fineAmountIdr')}
          keyboardType="number-pad"
          mono
          unit="Rp"
          helper="Nominal minimum mengikuti batas Duitku (belum diverifikasi)"
          error={errorFor('fineAmountIdr')}
        />
      </FormSection>

      <CommandStatus {...command} onRetry={command.retry} />
      <Button
        label={props.mode === 'create' ? 'Simpan lab' : 'Simpan perubahan'}
        onPress={submit}
        loading={command.running}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  form: { gap: spacing.lg },
  ink: { color: colors.ink },
});

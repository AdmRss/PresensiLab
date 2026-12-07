import { MaterialCommunityIcons } from '@expo/vector-icons';
import { router } from 'expo-router';
import { useState } from 'react';
import { StyleSheet, Text } from 'react-native';

import { AppBar } from '@/components/AppBar';
import { BottomActionBar } from '@/components/BottomActionBar';
import { Button } from '@/components/Button';
import { CommandStatus } from '@/components/CommandStatus';
import { ListContainer, ListRow } from '@/components/List';
import { Screen } from '@/components/Screen';
import { Banner, EmptyState, Skeleton } from '@/components/States';
import { TextField } from '@/components/TextField';
import { useAuth } from '@/features/auth/AuthProvider';
import { submitLeave } from '@/features/leave/api';
import { useMyLeaves } from '@/features/leave/hooks';
import { eligibleLeaveSessions, REASON_MAX } from '@/features/leave/types';
import { useScope } from '@/features/scope/ScopeProvider';
import { useLabsSessions, useMyAttendanceList, useNow } from '@/features/sessions/hooks';
import { useCommand } from '@/lib/useCommand';
import { formatDate, formatTimeRange } from '@/lib/time';
import { colors, typography } from '@/theme/tokens';

// LEA-001: choose an upcoming session of the own lab and write a reason. The request exists
// only once the server has committed it; the list screen then shows it through its listener.
export default function AjukanIzinScreen() {
  const { user } = useAuth();
  const { memberships } = useScope();
  const labIds = memberships.map((m) => m.labId).filter((id): id is string => !!id);
  const sessions = useLabsSessions(labIds);
  const leaves = useMyLeaves(user?.uid);
  const attendance = useMyAttendanceList(user?.uid);
  const now = useNow();
  const send = useCommand(submitLeave);

  const [sessionId, setSessionId] = useState<string | null>(null);
  const [reason, setReason] = useState('');
  const [touched, setTouched] = useState(false);

  const loading = sessions.loading || leaves.loading || attendance.loading;
  const eligible = eligibleLeaveSessions(sessions.data, leaves.data, attendance.data, now);
  const selected = eligible.find((s) => s.id === sessionId) ?? null;
  const trimmed = reason.trim();
  const reasonError =
    touched && !trimmed
      ? 'Alasan wajib diisi.'
      : trimmed.length > REASON_MAX
        ? `Maksimal ${REASON_MAX} karakter.`
        : undefined;

  const submit = async () => {
    setTouched(true);
    if (!selected || !trimmed || trimmed.length > REASON_MAX) return;
    const result = await send.run(selected.id, trimmed);
    if (result) router.replace({ pathname: '/izin', params: { terkirim: '1' } });
  };

  return (
    <Screen
      keyboard
      header={<AppBar title="Ajukan izin" subtitle="IZIN" back />}
      footer={
        <BottomActionBar safeBottom>
          <Button
            label="Kirim izin"
            onPress={submit}
            disabled={!selected || send.running}
            loading={send.running}
          />
        </BottomActionBar>
      }
    >
      {loading ? <Skeleton rows={3} /> : null}
      {sessions.error || leaves.error || attendance.error ? (
        <Banner variant="error" text="Data sesi tidak bisa dimuat. Periksa koneksi." />
      ) : null}
      {!loading && eligible.length === 0 ? (
        <EmptyState
          title="Tidak ada sesi yang bisa diizinkan"
          text="Izin hanya bisa diajukan sebelum sesi dimulai, satu kali per sesi."
        />
      ) : null}
      {eligible.length > 0 ? (
        <>
          <Text style={[typography.titleMd, styles.ink]}>Pilih sesi</Text>
          <ListContainer>
            {eligible.map((s) => {
              const isSelected = s.id === sessionId;
              return (
                <ListRow
                  key={s.id}
                  title={s.title}
                  subtitle={`${formatDate(s.startAt)} · ${formatTimeRange(s.startAt, s.endAt)}`}
                  left={
                    <MaterialCommunityIcons
                      name={isSelected ? 'radiobox-marked' : 'radiobox-blank'}
                      size={22}
                      color={isSelected ? colors.primary : colors.ink}
                    />
                  }
                  onPress={() => setSessionId(s.id)}
                  accessibilityLabel={`${s.title}${isSelected ? ', dipilih' : ''}`}
                />
              );
            })}
          </ListContainer>
          <TextField
            label="Alasan"
            value={reason}
            onChangeText={setReason}
            onBlur={() => setTouched(true)}
            multiline
            maxLength={REASON_MAX + 50}
            placeholder="Contoh: Demam tinggi sejak semalam, surat dokter menyusul."
            error={reasonError}
            helper={`${trimmed.length}/${REASON_MAX} karakter · izin tidak bisa diajukan ulang`}
          />
        </>
      ) : null}
      <CommandStatus {...send} onRetry={send.retry} />
    </Screen>
  );
}

const styles = StyleSheet.create({
  ink: { color: colors.ink },
});

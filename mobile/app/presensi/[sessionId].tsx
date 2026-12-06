import { router, useLocalSearchParams, type Href } from 'expo-router';
import { useEffect } from 'react';
import { Linking, StyleSheet, Text, View } from 'react-native';

import { AppBar } from '@/components/AppBar';
import { BottomActionBar } from '@/components/BottomActionBar';
import { Button } from '@/components/Button';
import { Screen } from '@/components/Screen';
import { Banner, Skeleton } from '@/components/States';
import { StatusChip } from '@/components/StatusChip';
import { TargetRing } from '@/components/TargetRing';
import { useAuth } from '@/features/auth/AuthProvider';
import { locationChip, isFresh } from '@/features/location/fix';
import { haversineM } from '@/features/location/geo';
import { useLocationFix } from '@/features/location/useLocationFix';
import { checkIn } from '@/features/sessions/api';
import { useMyAttendance, useNow, useSession } from '@/features/sessions/hooks';
import { sessionPhase } from '@/features/sessions/types';
import { messageFor } from '@/lib/errorMessages';
import { formatTimeRange } from '@/lib/time';
import { useCommand } from '@/lib/useCommand';
import { border, colors, radius, spacing, typography } from '@/theme/tokens';

const LOCATION_CODES = new Set([
  'OUTSIDE_RADIUS',
  'LOCATION_INACCURATE',
  'LOCATION_MOCKED',
  'LOCATION_STALE',
  'INVALID_COORDINATES',
]);

// ATT-001/002/003 GPS check-in. The distance shown here is a preview; the server re-checks the
// reading, decides on-time or late from its own clock and commits. Only then do we navigate to
// Bukti presensi, which shows the Stamp from the committed attendance document.
export default function PresensiScreen() {
  const { sessionId } = useLocalSearchParams<{ sessionId: string }>();
  const { user } = useAuth();
  const session = useSession(sessionId);
  const mine = useMyAttendance(sessionId, user?.uid);
  const { state, locate } = useLocationFix();
  const send = useCommand(checkIn);
  const now = useNow(5_000);

  useEffect(() => {
    void locate();
  }, [locate]);

  const s = session.data;
  const snap = s?.policySnapshot ?? null;
  const fix = state.status === 'done' ? state.fix : null;
  const distanceM =
    fix && snap ? haversineM(fix.latitude, fix.longitude, snap.latitude, snap.longitude) : null;
  const chip =
    fix && snap && distanceM !== null ? locationChip(fix, distanceM, snap.radiusM) : null;
  const phase = s ? sessionPhase(s, now) : null;
  const canSend = phase === 'open' && chip === 'valid' && !send.running && !mine.data;

  const submit = async () => {
    if (!sessionId || !fix) return;
    // A reading older than ~20 s is re-acquired first (the server rejects stale readings).
    const reading = isFresh(fix, new Date()) ? fix : await locate();
    if (!reading) return;
    const result = await send.run(sessionId, reading);
    if (result) router.replace(`/bukti/${sessionId}` as Href);
  };

  const header = <AppBar title="Presensi" subtitle={s?.title} back />;
  if (session.loading) {
    return (
      <Screen header={header}>
        <Skeleton rows={4} />
      </Screen>
    );
  }
  if (!s) {
    return (
      <Screen header={header}>
        <Banner variant="error" text="Sesi tidak ditemukan atau tidak bisa dimuat." />
      </Screen>
    );
  }

  const sendError = send.error;
  const locationError = sendError && LOCATION_CODES.has(sendError.code);

  return (
    <Screen
      header={header}
      footer={
        mine.data ? undefined : (
          <BottomActionBar safeBottom>
            <Button
              label="Kirim presensi"
              onPress={submit}
              loading={send.running}
              disabled={!canSend}
            />
            <Button
              variant="secondary"
              label="Perbarui lokasi"
              onPress={() => {
                send.reset();
                void locate();
              }}
              disabled={state.status === 'locating' || send.running}
            />
          </BottomActionBar>
        )
      }
    >
      <Text style={[typography.bodyMd, styles.secondary]}>
        {[snap?.labName, formatTimeRange(s.startAt, s.endAt)].filter(Boolean).join(' · ')}
      </Text>

      {mine.data ? (
        <Banner
          variant="info"
          text="Presensimu untuk sesi ini sudah tercatat."
          action={
            <Button
              variant="secondary"
              label="Lihat bukti"
              onPress={() => router.replace(`/bukti/${s.id}` as Href)}
            />
          }
        />
      ) : null}
      {phase === 'scheduled' ? (
        <Banner variant="warning" text="Sesi belum dibuka oleh Asprak." />
      ) : null}
      {phase === 'overdue' || phase === 'closed' ? (
        <Banner variant="warning" text="Sesi sudah berakhir. Presensi tidak bisa dikirim." />
      ) : null}

      <View style={styles.card}>
        <View style={styles.ring}>
          <TargetRing distanceM={distanceM} radiusM={snap?.radiusM ?? 50} />
        </View>
        {state.status === 'locating' ? (
          <Text style={[typography.bodyMd, styles.ink, styles.center]}>Mencari lokasi…</Text>
        ) : null}
        {distanceM !== null && snap ? (
          <>
            <Text style={[typography.monoLg, styles.ink, styles.center]}>
              {Math.round(distanceM)} m
            </Text>
            <Text style={[typography.bodyMd, styles.secondary, styles.center]}>
              dari titik lab · radius {snap.radiusM} m
            </Text>
            <Text style={[typography.monoSm, styles.secondary, styles.center]}>
              {fix?.accuracyM !== null && fix?.accuracyM !== undefined
                ? `Akurasi ±${Math.round(fix.accuracyM)} m`
                : 'Akurasi tidak diketahui'}
            </Text>
          </>
        ) : null}
        {chip ? (
          <View style={styles.chip}>
            <StatusChip kind="location" status={chip} />
          </View>
        ) : null}
      </View>

      {state.status === 'error' ? (
        <Banner
          variant="error"
          text={state.message}
          action={
            state.canOpenSettings ? (
              <Button
                variant="secondary"
                label="Buka Pengaturan"
                onPress={() => void Linking.openSettings()}
              />
            ) : (
              <Button variant="secondary" label="Coba lagi" onPress={() => void locate()} />
            )
          }
        />
      ) : null}
      {chip === 'outside' && !sendError ? (
        <Banner
          variant="warning"
          text="Kamu berada di luar radius lab. Mendekatlah ke lab, lalu perbarui lokasi."
        />
      ) : null}
      {sendError ? (
        <Banner
          variant="error"
          text={messageFor(sendError.code)}
          action={
            locationError || sendError.retryable ? (
              <Button
                variant="secondary"
                label="Coba lagi"
                onPress={() => {
                  send.reset();
                  if (locationError) void locate();
                  else void submit();
                }}
              />
            ) : undefined
          }
        />
      ) : null}
      {send.running && send.slow ? (
        <Banner variant="warning" text="Server sedang bangun, mohon tunggu…" />
      ) : null}

      <Text style={[typography.bodyMd, styles.secondary]}>
        Waktu presensi dicatat oleh server, bukan oleh ponselmu. Lokasi hanya dikirim bersama
        presensi ini dan tidak disimpan sebagai riwayat.
      </Text>
    </Screen>
  );
}

const styles = StyleSheet.create({
  card: {
    backgroundColor: colors.surface,
    borderWidth: border.width,
    borderColor: colors.ink,
    borderRadius: radius.lg,
    padding: spacing.lg,
    gap: spacing.xs,
  },
  ring: { alignItems: 'center' },
  center: { textAlign: 'center' },
  chip: { flexDirection: 'row', justifyContent: 'center', marginTop: spacing.sm },
  ink: { color: colors.ink },
  secondary: { color: colors.textSecondary },
});

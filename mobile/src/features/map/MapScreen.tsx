import { MaterialCommunityIcons } from '@expo/vector-icons';
import { Camera, Map as MapLibreMap, Marker, type CameraRef } from '@maplibre/maplibre-react-native';
import { useIsFocused } from 'expo-router';
import { useRef, useState } from 'react';
import { Linking, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { AppBar } from '@/components/AppBar';
import { Button } from '@/components/Button';
import { BottomSheet } from '@/components/BottomSheet';
import { IconButton } from '@/components/IconButton';
import { ListContainer, ListRow } from '@/components/List';
import { Screen } from '@/components/Screen';
import { Banner, EmptyState, Skeleton } from '@/components/States';
import { StatusChip } from '@/components/StatusChip';
import type { Lab } from '@/features/labs/types';
import { useWatchedPosition, type WatchState } from '@/features/location/useWatchedPosition';
import { useNow } from '@/features/sessions/hooks';
import { sessionPhase, type Session } from '@/features/sessions/types';
import { formatTimeRange, jakartaDate } from '@/lib/time';
import { border, colors, radius, spacing, typography } from '@/theme/tokens';

import { hasActivity, initialView, labActivity } from './activity';
import { useDaySessions, useMapLabs } from './hooks';
import { MAP_ATTRIBUTION, MAP_STYLE_URL } from './style';

type Props = {
  // Open sessions read "SESI DIBUKA" for Praktikan and "LIVE" for staff (DESIGN §3).
  viewer: 'praktikan' | 'staff';
  back?: boolean; // the Aslab opens the map from the Dashboard (D-033)
};

// MAP-001/002, DESIGN §4 MapMarker: lab markers from `labs`, the user's position while the
// screen is focused, and a lab BottomSheet with today's current and next sessions.
export function MapScreen({ viewer, back }: Props) {
  const focused = useIsFocused();
  const now = useNow(30_000);
  const labs = useMapLabs(focused);
  const sessions = useDaySessions(focused ? jakartaDate(now) : null);
  const { state: position, retry: retryPosition } = useWatchedPosition(focused);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [mapFailed, setMapFailed] = useState(false);
  const camera = useRef<CameraRef>(null);
  // Tabs own the bottom inset; the Aslab's stack route has no tab bar, so keep clear of the
  // system navigation bar there.
  const insets = useSafeAreaInsets();

  const selected = labs.data.find((l) => l.id === selectedId) ?? null;
  const view = initialView(labs.data);
  const userPosition = position.status === 'watching' ? position.position : null;

  const header = <AppBar title="Peta" subtitle="LAB PRAKTIKUM · HARI INI" back={back} />;

  if (labs.loading) {
    return (
      <Screen header={header}>
        <Skeleton rows={4} />
      </Screen>
    );
  }
  if (labs.error || !view) {
    return (
      <Screen header={header}>
        {labs.error ? (
          <Banner variant="error" text="Data lab tidak dapat dimuat. Periksa koneksi lalu buka ulang Peta." />
        ) : (
          <EmptyState title="Belum ada lab" text="Lab akan tampil di peta setelah dibuat oleh Aslab." />
        )}
      </Screen>
    );
  }

  return (
    <Screen
      header={header}
      scroll={false}
      contentStyle={{ paddingBottom: spacing.md + (back ? insets.bottom : 0) }}
    >
      <View style={styles.banners}>
        {position.status === 'error' ? (
          <Banner
            variant="warning"
            text={positionProblemText(position)}
            action={
              position.canOpenSettings ? (
                <Button variant="text" label="Buka Pengaturan" onPress={() => void Linking.openSettings()} />
              ) : (
                <Button variant="text" label="Coba lagi" onPress={retryPosition} />
              )
            }
          />
        ) : null}
        {mapFailed ? (
          <Banner variant="error" text="Peta dasar tidak dapat dimuat. Penanda lab tetap dapat dipilih." />
        ) : null}
        {sessions.error ? (
          <Banner variant="error" text="Jadwal hari ini tidak dapat dimuat." />
        ) : null}
      </View>

      <View style={styles.mapFrame}>
        <MapLibreMap
          style={styles.map}
          mapStyle={MAP_STYLE_URL}
          attribution
          attributionPosition={{ top: 8, left: 8 }}
          logo={false}
          compass={false}
          onDidFailLoadingMap={() => setMapFailed(true)}
          onDidFinishLoadingMap={() => setMapFailed(false)}
        >
          <Camera
            ref={camera}
            initialViewState={
              view.kind === 'center'
                ? { center: view.center, zoom: view.zoom }
                : { bounds: view.bounds, padding: { top: 48, right: 48, bottom: 48, left: 48 } }
            }
          />
          {labs.data.map((lab) => (
            <Marker
              key={lab.id}
              id={lab.id}
              lngLat={[lab.longitude, lab.latitude]}
              onPress={() => setSelectedId(lab.id)}
            >
              <LabPin selected={lab.id === selectedId} label={lab.name} />
            </Marker>
          ))}
          {userPosition ? (
            <Marker id="me" lngLat={[userPosition.longitude, userPosition.latitude]}>
              <View style={styles.userDot} accessibilityLabel="Posisi Anda" />
            </Marker>
          ) : null}
        </MapLibreMap>
        <Text style={[typography.labelMd, styles.attribution]} accessibilityRole="text">
          {MAP_ATTRIBUTION}
        </Text>
        {userPosition ? (
          <View style={styles.mapControls}>
            <IconButton
              icon="crosshairs-gps"
              label="Ke posisi saya"
              onPress={() =>
                camera.current?.easeTo({
                  center: [userPosition.longitude, userPosition.latitude],
                  duration: 300,
                })
              }
            />
          </View>
        ) : null}
      </View>

      {selected ? (
        <LabSheet
          lab={selected}
          sessions={sessions.data}
          loading={sessions.loading}
          now={now}
          viewer={viewer}
          onClose={() => setSelectedId(null)}
        />
      ) : null}
    </Screen>
  );
}

// The map works without the user's position, so the shared location texts ("…untuk
// melanjutkan") are reworded for this screen.
function positionProblemText(state: Extract<WatchState, { status: 'error' }>): string {
  switch (state.problem) {
    case 'PERMISSION_DENIED':
      return 'Izin lokasi ditolak, jadi posisi Anda tidak ditampilkan. Peta dan jadwal lab tetap bisa dipakai.';
    case 'PERMISSION_BLOCKED':
      return 'Izin lokasi ditolak permanen. Izinkan lokasi di Pengaturan untuk melihat posisi Anda; peta tetap bisa dipakai.';
    case 'SERVICES_OFF':
      return 'Layanan lokasi (GPS) mati, jadi posisi Anda tidak ditampilkan. Peta tetap bisa dipakai.';
    default:
      return 'Posisi Anda belum didapat. Peta tetap bisa dipakai.';
  }
}

function LabPin({ selected, label }: { selected: boolean; label: string }) {
  const size = selected ? 36 : 28;
  return (
    <View
      accessibilityRole="button"
      accessibilityLabel={`Lab ${label}`}
      style={[styles.pin, { width: size, height: size, borderRadius: size / 2 }]}
    >
      <MaterialCommunityIcons name="flask-outline" size={selected ? 20 : 16} color={colors.onPrimary} />
    </View>
  );
}

function LabSheet({
  lab,
  sessions,
  loading,
  now,
  viewer,
  onClose,
}: {
  lab: Lab;
  sessions: Session[];
  loading: boolean;
  now: Date;
  viewer: 'praktikan' | 'staff';
  onClose: () => void;
}) {
  const activity = labActivity(sessions, lab.id, now);
  const row = (s: Session) => (
    <ListRow
      key={s.id}
      title={s.title}
      subtitle={`${s.classLabel} · ${formatTimeRange(s.startAt, s.endAt)}`}
      right={<StatusChip kind="session" status={sessionPhase(s, now)} viewer={viewer} />}
    />
  );
  return (
    <BottomSheet
      visible
      title={lab.name}
      onClose={onClose}
      actions={<Button variant="secondary" label="Tutup" onPress={onClose} />}
    >
      <View style={styles.labMeta}>
        <MaterialCommunityIcons name="map-marker-outline" size={18} color={colors.ink} />
        <Text style={[typography.bodyMd, styles.ink, styles.flex]}>{lab.locationLabel}</Text>
        <Text style={[typography.monoSm, styles.secondary]}>{lab.code}</Text>
      </View>
      {loading ? (
        <Skeleton rows={2} />
      ) : hasActivity(activity) ? (
        <>
          {activity.current.length ? (
            <View style={styles.section}>
              <Text style={[typography.labelMd, styles.secondary]}>SEDANG BERLANGSUNG</Text>
              <ListContainer>{activity.current.map(row)}</ListContainer>
            </View>
          ) : null}
          {activity.next ? (
            <View style={styles.section}>
              <Text style={[typography.labelMd, styles.secondary]}>BERIKUTNYA HARI INI</Text>
              <ListContainer>{row(activity.next)}</ListContainer>
            </View>
          ) : null}
        </>
      ) : (
        <EmptyState title="Tidak ada praktikum" text="Tidak ada praktikum di lab ini hari ini." />
      )}
    </BottomSheet>
  );
}

const styles = StyleSheet.create({
  banners: { gap: spacing.sm },
  mapFrame: {
    flex: 1,
    borderWidth: border.width,
    borderColor: colors.ink,
    borderRadius: radius.lg,
    overflow: 'hidden',
    backgroundColor: colors.paperGrey,
  },
  map: { flex: 1 },
  attribution: {
    position: 'absolute',
    left: 0,
    bottom: 0,
    paddingHorizontal: spacing.sm,
    paddingVertical: 2,
    backgroundColor: colors.surface,
    color: colors.ink,
    borderTopRightRadius: radius.sm,
  },
  mapControls: { position: 'absolute', top: spacing.sm, right: spacing.sm },
  pin: {
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.primary,
    borderWidth: border.width,
    borderColor: colors.ink,
  },
  userDot: {
    width: 16,
    height: 16,
    borderRadius: 8,
    backgroundColor: colors.accent,
    borderWidth: 2,
    borderColor: colors.ink,
  },
  labMeta: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  section: { gap: spacing.sm },
  ink: { color: colors.ink },
  secondary: { color: colors.textSecondary },
  flex: { flex: 1 },
});

import { router, useLocalSearchParams, type Href } from 'expo-router';
import { View } from 'react-native';

import { AppBar } from '@/components/AppBar';
import { BottomActionBar } from '@/components/BottomActionBar';
import { Button } from '@/components/Button';
import { MemoSlip } from '@/components/MemoSlip';
import { Screen } from '@/components/Screen';
import { Banner, EmptyState, Skeleton } from '@/components/States';
import { Stamp } from '@/components/Stamp';
import { StatusChip } from '@/components/StatusChip';
import { useAuth } from '@/features/auth/AuthProvider';
import { useMyLeaves } from '@/features/leave/hooks';
import type { LeaveRequest } from '@/features/leave/types';
import { formatDate, formatTime } from '@/lib/time';
import { spacing } from '@/theme/tokens';

// Daftar izin (LEA-001/003): own requests as MemoSlips. A Stamp appears only for an approval
// the server has committed (the listener reads the decided document).
export default function IzinSayaScreen() {
  const { user } = useAuth();
  const { terkirim } = useLocalSearchParams<{ terkirim?: string }>();
  const leaves = useMyLeaves(user?.uid);

  return (
    <Screen
      header={<AppBar title="Izin saya" subtitle="IZIN" back />}
      footer={
        <BottomActionBar safeBottom>
          <Button label="Ajukan izin" onPress={() => router.push('/ajukan-izin' as Href)} />
        </BottomActionBar>
      }
    >
      {terkirim ? (
        <Banner variant="info" text="Izin terkirim dan tercatat di server. Menunggu keputusan Asprak." />
      ) : null}
      {leaves.loading ? <Skeleton rows={3} height={96} /> : null}
      {leaves.error ? <Banner variant="error" text="Daftar izin tidak bisa dimuat. Periksa koneksi." /> : null}
      {!leaves.loading && !leaves.error && leaves.data.length === 0 ? (
        <EmptyState title="Belum ada izin" text="Izin yang kamu ajukan akan muncul di sini." />
      ) : null}
      <View style={{ gap: spacing.lg, paddingTop: spacing.sm }}>
        {leaves.data.map((l) => (
          <MemoSlip
            key={l.id}
            title={l.sessionTitle}
            meta={meta(l)}
            body={l.reason}
            status={
              l.status === 'approved' ? (
                <Stamp kind="leave_approved" compact />
              ) : (
                <StatusChip kind="leave" status={l.status} />
              )
            }
          />
        ))}
      </View>
    </Screen>
  );
}

function meta(l: LeaveRequest) {
  const parts = [
    l.sessionStartAt ? `${formatDate(l.sessionStartAt)} · ${formatTime(l.sessionStartAt)} WIB` : null,
    l.status === 'withdrawn' ? 'dibatalkan karena presensi tercatat' : null,
  ];
  return parts.filter(Boolean).join(' · ');
}

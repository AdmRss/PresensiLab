import { useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';

import { Avatar, ListContainer, ListRow } from '@/components/List';
import { StatBlock, StatGrid } from '@/components/StatBlock';
import { Banner, Chip, EmptyState, Skeleton } from '@/components/States';
import { StatusChip } from '@/components/StatusChip';
import { TextField } from '@/components/TextField';
import { formatTime } from '@/lib/time';
import { colors, spacing, typography } from '@/theme/tokens';

import {
  deriveRoster,
  filterRoster,
  rosterStats,
  type RosterMember,
  type RosterStatus,
} from './roster';
import type { AttendanceRecord, SessionPhase } from './types';

type Props = {
  members: RosterMember[];
  records: AttendanceRecord[];
  phase: SessionPhase;
  loading: boolean;
  error: boolean;
};

const FILTERS: { key: RosterStatus | 'all'; label: string }[] = [
  { key: 'all', label: 'Semua' },
  { key: 'on_time', label: 'Hadir' },
  { key: 'late', label: 'Terlambat' },
  { key: 'excused', label: 'Izin' },
  { key: 'pending', label: 'Belum' },
];

const avatarTint: Record<RosterStatus, string> = {
  on_time: colors.primaryTint,
  late: colors.highlightTint,
  excused: colors.accentTint,
  pending: colors.paperGrey,
  absent: colors.surface,
};

// ATT-004/005 live roster: StatBlocks, search, filter chips and rows with status chips. Every
// row comes from committed Firestore data (listeners), never from a local guess.
export function RosterView({ members, records, phase, loading, error }: Props) {
  const [search, setSearch] = useState('');
  const [filter, setFilter] = useState<RosterStatus | 'all'>('all');
  const rows = deriveRoster(members, records, phase);
  const stats = rosterStats(rows);
  const shown = filterRoster(rows, search, filter);
  const missingLabel = phase === 'closed' ? 'Tidak hadir' : 'Belum';

  return (
    <View style={styles.root}>
      <StatGrid>
        <StatBlock label="Hadir" value={stats.on_time} tint={colors.primaryTint} />
        <StatBlock label="Terlambat" value={stats.late} tint={colors.highlightTint} />
        <StatBlock label="Izin" value={stats.excused} tint={colors.accentTint} />
        <StatBlock
          label={missingLabel}
          value={stats.pending + stats.absent}
          tint={colors.paperGrey}
        />
      </StatGrid>
      <TextField label="Cari" value={search} onChangeText={setSearch} placeholder="Nama atau NIM" />
      <View style={styles.filters}>
        {FILTERS.map((f) => (
          <Chip
            key={f.key}
            label={f.key === 'pending' ? missingLabel : f.label}
            selected={filter === f.key}
            onPress={() => setFilter(f.key)}
          />
        ))}
      </View>
      {loading ? <Skeleton rows={4} /> : null}
      {error ? <Banner variant="error" text="Rekap tidak bisa dimuat. Periksa koneksi." /> : null}
      {!loading && !error && shown.length === 0 ? (
        <EmptyState title={rows.length === 0 ? 'Belum ada Praktikan' : 'Tidak ada yang cocok'} />
      ) : null}
      {shown.length > 0 ? (
        <ListContainer>
          {shown.map((row) => (
            <ListRow
              key={row.uid}
              title={row.name}
              subtitle={`NIM ${row.nim}${row.checkedInAt ? ` · ${formatTime(row.checkedInAt)} WIB` : ''}`}
              left={<Avatar name={row.name} tint={avatarTint[row.status]} />}
              right={<StatusChip kind="attendance" status={row.status} />}
            />
          ))}
        </ListContainer>
      ) : null}
      <Text style={[typography.bodyMd, styles.secondary]}>
        Waktu presensi dicatat oleh server. Rekap diperbarui otomatis.
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { gap: spacing.md },
  filters: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm },
  secondary: { color: colors.textSecondary },
});

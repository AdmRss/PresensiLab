import { router } from 'expo-router';
import { StyleSheet, Text } from 'react-native';

import { AppBar } from '@/components/AppBar';
import { Button } from '@/components/Button';
import { ListContainer, ListRow } from '@/components/List';
import { Screen } from '@/components/Screen';
import { Banner, EmptyState, Skeleton } from '@/components/States';
import { formatRupiah } from '@/features/labs/format';
import { useCourseLabs, useCourseName } from '@/features/labs/hooks';
import { labHref } from '@/features/labs/routes';
import type { Lab } from '@/features/labs/types';
import { useScope } from '@/features/scope/ScopeProvider';
import { colors, typography } from '@/theme/tokens';

// LAB-001: Aslab's labs in the active managed course (live listener).
export default function LabListScreen() {
  const { activeCourseId } = useScope();
  const courseName = useCourseName(activeCourseId);
  const { data: labs, loading, error } = useCourseLabs(activeCourseId);
  const active = labs.filter((l) => !l.archived);
  const archived = labs.filter((l) => l.archived);
  const open = (lab: Lab) => router.push(labHref(lab.id));

  return (
    <Screen
      header={
        <AppBar title="Lab" subtitle={[activeCourseId, courseName].filter(Boolean).join(' · ')} />
      }
    >
      <Button label="Tambah lab" onPress={() => router.push('/aslab/lab/new')} />
      {loading ? <Skeleton rows={3} /> : null}
      {error ? (
        <Banner variant="error" text="Daftar lab tidak bisa dimuat. Periksa koneksi." />
      ) : null}
      {!loading && !error && active.length === 0 ? (
        <EmptyState title="Belum ada lab" text="Tambahkan lab pertama untuk mata kuliah ini." />
      ) : null}
      {active.length > 0 ? (
        <ListContainer>
          {active.map((lab) => (
            <ListRow
              key={lab.id}
              title={lab.name}
              subtitle={`${lab.code} · ${lab.radiusM} m · ${lab.gracePeriodMin} menit · ${formatRupiah(lab.fineAmountIdr)}`}
              chevron
              onPress={() => open(lab)}
            />
          ))}
        </ListContainer>
      ) : null}
      {archived.length > 0 ? (
        <>
          <Text style={[typography.titleMd, styles.ink]}>Diarsipkan</Text>
          <ListContainer>
            {archived.map((lab) => (
              <ListRow
                key={lab.id}
                title={lab.name}
                subtitle={`${lab.code} · DIARSIPKAN`}
                chevron
                onPress={() => open(lab)}
              />
            ))}
          </ListContainer>
        </>
      ) : null}
    </Screen>
  );
}

const styles = StyleSheet.create({ ink: { color: colors.ink } });

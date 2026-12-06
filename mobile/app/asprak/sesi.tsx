import { StyleSheet, Text } from 'react-native';

import { AppBar } from '@/components/AppBar';
import { ListContainer, ListRow } from '@/components/List';
import { Screen } from '@/components/Screen';
import { EmptyState, Skeleton } from '@/components/States';
import { useLab } from '@/features/labs/hooks';
import { useScope, type ScopeDoc } from '@/features/scope/ScopeProvider';
import { colors, typography } from '@/theme/tokens';

// Placeholder Sesi for this slice: the labs this Asprak is assigned to.
export default function SesiScreen() {
  const { assignments } = useScope();
  return (
    <Screen header={<AppBar title="Sesi" subtitle="ASPRAK" />}>
      <Text style={[typography.titleMd, styles.ink]}>Lab yang kamu pegang</Text>
      <ListContainer>
        {assignments.map((a) => (
          <AssignmentRow key={a.id} assignment={a} />
        ))}
      </ListContainer>
      <EmptyState
        title="Segera hadir"
        text="Membuka dan menutup sesi dibangun pada tahap berikutnya."
      />
    </Screen>
  );
}

function AssignmentRow({ assignment }: { assignment: ScopeDoc }) {
  const { data: lab, loading } = useLab(assignment.labId);
  if (loading) return <Skeleton rows={1} />;
  return (
    <ListRow title={lab?.name ?? 'Lab'} subtitle={`${lab?.code ?? ''} · ${assignment.courseId}`} />
  );
}

const styles = StyleSheet.create({ ink: { color: colors.ink } });

import { router, useLocalSearchParams } from 'expo-router';

import { AppBar } from '@/components/AppBar';
import { Screen } from '@/components/Screen';
import { Banner, Skeleton } from '@/components/States';
import { useLab } from '@/features/labs/hooks';
import { LabForm } from '@/features/labs/LabForm';

export default function EditLabScreen() {
  const { labId } = useLocalSearchParams<{ labId: string }>();
  const { data: lab, loading, error } = useLab(labId);
  return (
    <Screen keyboard header={<AppBar title="Ubah lab" subtitle={lab?.code} back />}>
      {loading ? <Skeleton rows={5} /> : null}
      {error || (!loading && !lab) ? (
        <Banner variant="error" text="Lab tidak ditemukan atau tidak bisa dimuat." />
      ) : null}
      {lab && lab.archived ? (
        <Banner variant="warning" text="Lab ini sudah diarsipkan dan tidak bisa diubah." />
      ) : null}
      {lab && !lab.archived ? (
        <LabForm mode="edit" lab={lab} onSaved={() => router.back()} />
      ) : null}
    </Screen>
  );
}

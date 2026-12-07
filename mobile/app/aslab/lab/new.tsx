import { router } from 'expo-router';

import { AppBar } from '@/components/AppBar';
import { Screen } from '@/components/Screen';
import { EmptyState } from '@/components/States';
import { LabForm } from '@/features/labs/LabForm';
import { labHref } from '@/features/labs/routes';
import { useScope } from '@/features/scope/ScopeProvider';

export default function NewLabScreen() {
  const { activeCourseId } = useScope();
  return (
    <Screen keyboard header={<AppBar title="Tambah lab" subtitle={activeCourseId ?? undefined} back />}>
      {activeCourseId ? (
        <LabForm
          mode="create"
          courseId={activeCourseId}
          onSaved={(lab) => router.replace(labHref(lab.id))}
        />
      ) : (
        <EmptyState
          title="Tidak ada mata kuliah"
          text="Akunmu belum mengelola mata kuliah apa pun."
        />
      )}
    </Screen>
  );
}

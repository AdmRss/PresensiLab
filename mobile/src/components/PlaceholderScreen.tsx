import type { ReactNode } from 'react';

import { AppBar } from './AppBar';
import { Screen } from './Screen';
import { EmptyState } from './States';

// Tabs whose features belong to later slices.
export function PlaceholderScreen({ title, children }: { title: string; children?: ReactNode }) {
  return (
    <Screen header={<AppBar title={title} />}>
      {children}
      <EmptyState title="Segera hadir" text="Fitur ini dibangun pada tahap berikutnya." />
    </Screen>
  );
}

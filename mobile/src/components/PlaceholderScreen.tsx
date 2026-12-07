import type { ReactNode } from 'react';

import { AppBar } from './AppBar';
import { Screen } from './Screen';
import { EmptyState } from './States';

// Tabs whose features belong to later slices.
export function PlaceholderScreen({
  title,
  right,
  children,
}: {
  title: string;
  right?: ReactNode;
  children?: ReactNode;
}) {
  return (
    <Screen header={<AppBar title={title} right={right} />}>
      {children}
      <EmptyState title="Segera hadir" text="Fitur ini dibangun pada tahap berikutnya." />
    </Screen>
  );
}

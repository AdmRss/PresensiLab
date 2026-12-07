import { useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { IconButton } from '@/components/IconButton';
import { SegmentedControl } from '@/components/SegmentedControl';
import { colors, spacing, touchTarget, typography } from '@/theme/tokens';

import { PERIOD_OPTIONS, periodLabel, periodRange, shiftPeriod, type PeriodKind } from './period';

// Hari / Minggu / Bulan plus ‹ › to step to earlier or later periods (DASH-002 history).
export function usePeriod(initialKind: PeriodKind = 'week', initialAnchor?: Date) {
  const [kind, setKind] = useState<PeriodKind>(initialKind);
  const [anchor, setAnchor] = useState<Date>(() => initialAnchor ?? new Date());
  const period = periodRange(kind, anchor);
  return {
    kind,
    anchor,
    period,
    setKind,
    step: (delta: number) => setAnchor((a) => shiftPeriod(kind, a, delta)),
    reset: () => setAnchor(new Date()),
  };
}

export function PeriodBar({ state }: { state: ReturnType<typeof usePeriod> }) {
  return (
    <View style={styles.wrap}>
      <SegmentedControl options={PERIOD_OPTIONS} value={state.kind} onChange={state.setKind} />
      <View style={styles.row}>
        <IconButton icon="chevron-left" label="Periode sebelumnya" onPress={() => state.step(-1)} />
        <Pressable
          style={styles.label}
          onPress={state.reset}
          accessibilityRole="button"
          accessibilityLabel={`${periodLabel(state.kind, state.period)}. Ketuk untuk kembali ke periode sekarang`}
        >
          <Text style={[typography.monoMd, styles.ink]}>{periodLabel(state.kind, state.period)}</Text>
        </Pressable>
        <IconButton icon="chevron-right" label="Periode berikutnya" onPress={() => state.step(1)} />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { gap: spacing.sm },
  row: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  label: { flex: 1, minHeight: touchTarget, alignItems: 'center', justifyContent: 'center' },
  ink: { color: colors.ink },
});

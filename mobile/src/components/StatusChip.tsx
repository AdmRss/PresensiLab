import { StyleSheet, Text, View } from 'react-native';

import {
  border,
  motion,
  radius,
  sessionOpenLabel,
  spacing,
  statusChips,
  typography,
} from '@/theme/tokens';

type Chips = typeof statusChips;
export type ChipKind = keyof Chips;

type Props<K extends ChipKind> = {
  kind: K;
  status: keyof Chips[K];
  // Open sessions read "● SESI DIBUKA" for Praktikan and "● LIVE" for Asprak/Aslab (DESIGN §3).
  viewer?: 'praktikan' | 'staff';
  label?: string;
};

// DESIGN §3 StatusChip: monoSm uppercase on a tint, 1.5 dp border, radius 6. Same status,
// same chip everywhere. The open-session chip is the only rotated one (−6°).
export function StatusChip<K extends ChipKind>({
  kind,
  status,
  viewer = 'staff',
  label,
}: Props<K>) {
  const chip = statusChips[kind][status] as {
    label: string;
    bg: string;
    border: string;
    text: string;
    dashed?: boolean;
  };
  const isOpen = kind === 'session' && status === 'open';
  const text = label ?? (isOpen ? sessionOpenLabel[viewer] : chip.label);
  return (
    <View
      style={[
        styles.chip,
        { backgroundColor: chip.bg, borderColor: chip.border },
        chip.dashed && styles.dashed,
        isOpen && styles.rotated,
      ]}
      accessibilityLabel={text.replace('●', '').replace('✕', '').trim()}
    >
      <Text style={[typography.monoSm, { color: chip.text }]}>{text}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  chip: {
    alignSelf: 'flex-start',
    borderWidth: border.width,
    borderRadius: radius.sm,
    paddingHorizontal: spacing.sm,
    paddingVertical: 2,
  },
  dashed: { borderStyle: 'dashed' },
  rotated: { transform: [{ rotate: motion.liveChipRotation }] },
});

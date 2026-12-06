import type { ReactNode } from 'react';
import { StyleSheet, Text, View } from 'react-native';

import { border, colors, radius, spacing, typography } from '@/theme/tokens';

type Props = {
  eyebrow?: string; // e.g. "SENIN · 7 DES 2026" (monoSm)
  title: string;
  lines?: string[]; // secondary lines (bodyMd)
  seat?: string; // "P8" or the class label, displayLg primary at the right
  chip?: ReactNode;
  stub?: ReactNode; // bottom stub below the perforation
};

// DESIGN §4 TicketCard: surface, ink border, radius 10; top section, perforation row
// (half-circle notches filled with the background + dashed ink line), bottom stub.
export function TicketCard({ eyebrow, title, lines = [], seat, chip, stub }: Props) {
  return (
    <View style={styles.card}>
      <View style={styles.top}>
        <View style={styles.main}>
          {eyebrow ? <Text style={[typography.monoSm, styles.secondary]}>{eyebrow}</Text> : null}
          <Text style={[typography.headlineMd, styles.ink]}>{title}</Text>
          {lines.map((line) => (
            <Text key={line} style={[typography.bodyMd, styles.secondary]}>
              {line}
            </Text>
          ))}
          {chip ? <View style={styles.chip}>{chip}</View> : null}
        </View>
        {seat ? (
          <Text style={[typography.displayLg, styles.seat]} numberOfLines={1}>
            {seat}
          </Text>
        ) : null}
      </View>
      {stub ? (
        <>
          <View style={styles.perforation}>
            <View style={[styles.notch, styles.notchLeft]} />
            <View style={styles.dash} />
            <View style={[styles.notch, styles.notchRight]} />
          </View>
          <View style={styles.stub}>{stub}</View>
        </>
      ) : null}
    </View>
  );
}

const NOTCH_W = 12;
const NOTCH_H = 24;

const styles = StyleSheet.create({
  card: {
    backgroundColor: colors.surface,
    borderWidth: border.width,
    borderColor: colors.ink,
    borderRadius: radius.lg,
    overflow: 'hidden',
  },
  top: { flexDirection: 'row', padding: spacing.lg, gap: spacing.md },
  main: { flex: 1, gap: spacing.xs },
  chip: { marginTop: spacing.sm },
  seat: { color: colors.primary, maxWidth: 120 },
  perforation: { height: NOTCH_H, justifyContent: 'center' },
  dash: {
    marginHorizontal: NOTCH_W + spacing.xs,
    borderTopWidth: border.width,
    borderColor: colors.ink,
    borderStyle: 'dashed',
  },
  notch: {
    position: 'absolute',
    width: NOTCH_W * 2,
    height: NOTCH_H,
    borderRadius: NOTCH_H / 2,
    backgroundColor: colors.background,
    borderWidth: border.width,
    borderColor: colors.ink,
  },
  notchLeft: { left: -NOTCH_W - border.width },
  notchRight: { right: -NOTCH_W - border.width },
  stub: { padding: spacing.lg, gap: spacing.sm },
  ink: { color: colors.ink },
  secondary: { color: colors.textSecondary },
});

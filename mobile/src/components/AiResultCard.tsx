import { StyleSheet, Text, View } from 'react-native';

import { border, colors, radius, spacing, typography } from '@/theme/tokens';

import { Button } from './Button';

type Props =
  | { state: 'analyzing' }
  | { state: 'unavailable'; onRetry?: () => void; retrying?: boolean }
  | { state: 'ready'; category: string; sentiment: string };

// DESIGN §4 AiResultCard: dashed 1.5 dp ink border, surface fill, "SARAN AI" label, neutral
// chips (paperGrey/ink, never status colours) and the disclaimer. It must never look like a
// decision: the Asprak decides, with or without it (LEA-002, D-031).
export function AiResultCard(props: Props) {
  return (
    <View style={styles.card} accessibilityLabel="Saran AI, hanya informasi pendukung">
      <Text style={[typography.monoSm, styles.ink]}>SARAN AI</Text>
      {props.state === 'analyzing' ? (
        <Text style={[typography.bodyMd, styles.ink]}>Menganalisis…</Text>
      ) : null}
      {props.state === 'unavailable' ? (
        <View style={styles.row}>
          <Text style={[typography.bodyMd, styles.ink, styles.flex]}>AI tidak tersedia</Text>
          {props.onRetry ? (
            <Button
              variant="text"
              label="Coba lagi"
              onPress={props.onRetry}
              loading={props.retrying}
            />
          ) : null}
        </View>
      ) : null}
      {props.state === 'ready' ? (
        <View style={styles.chips}>
          <NeutralChip label={props.category} />
          <NeutralChip label={props.sentiment} />
        </View>
      ) : null}
      <Text style={[typography.bodyMd, styles.secondary]}>
        Hanya informasi pendukung. Keputusan tetap di Asprak.
      </Text>
    </View>
  );
}

function NeutralChip({ label }: { label: string }) {
  return (
    <View style={styles.chip}>
      <Text style={[typography.monoSm, styles.ink]}>{label}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    backgroundColor: colors.surface,
    borderWidth: border.width,
    borderStyle: 'dashed',
    borderColor: colors.ink,
    borderRadius: radius.md,
    padding: spacing.md,
    gap: spacing.sm,
  },
  row: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  flex: { flex: 1 },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm },
  chip: {
    backgroundColor: colors.paperGrey,
    borderWidth: border.width,
    borderColor: colors.ink,
    borderRadius: radius.sm,
    paddingHorizontal: spacing.sm,
    paddingVertical: 2,
  },
  ink: { color: colors.ink },
  secondary: { color: colors.textSecondary },
});

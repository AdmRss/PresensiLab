import { ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { border, colors, offsetShadow, radius, spacing, statusChips, touchTarget, typography } from '@/theme/tokens';

// Foundation screen: proves the fonts and tokens from docs/DESIGN.md load on device.
// It is a placeholder, not a product feature, and is replaced by the role-aware shell.

const sampleChips = [statusChips.attendance.on_time, statusChips.attendance.late, statusChips.attendance.excused];

export default function FoundationScreen() {
  return (
    <SafeAreaView style={styles.screen}>
      <ScrollView contentContainerStyle={styles.content}>
        <Text style={[typography.monoSm, styles.secondary]}>SENIN · 7 DES 2026</Text>
        <Text style={[typography.displayLg, styles.ink]}>PresensiLab</Text>
        <Text style={[typography.bodyMd, styles.secondary]}>
          Pemeriksaan tema: font dan token desain. Belum ada fitur di layar ini.
        </Text>

        <View style={styles.card}>
          <Text style={[typography.headlineMd, styles.ink]}>Contoh kartu praktikum</Text>
          <Text style={[typography.monoMd, styles.ink]}>08.00–10.00 WIB</Text>
          <Text style={[typography.monoSm, styles.secondary]}>NIM 0012345678</Text>
          <Text style={[typography.titleMd, styles.ink]}>Status presensi</Text>
          <View style={styles.chipRow}>
            {sampleChips.map((chip) => (
              <View
                key={chip.label}
                style={[styles.chip, { backgroundColor: chip.bg, borderColor: chip.border }]}
              >
                <Text style={[typography.monoSm, { color: chip.text }]}>{chip.label}</Text>
              </View>
            ))}
          </View>
        </View>

        <View style={styles.buttonWrap}>
          <View style={styles.buttonOffset} />
          <View style={styles.button}>
            <Text style={[typography.labelLg, styles.onPrimary]}>Contoh tombol utama</Text>
          </View>
        </View>
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.background },
  content: { padding: spacing.page, gap: spacing.md },
  ink: { color: colors.ink },
  secondary: { color: colors.textSecondary },
  onPrimary: { color: colors.onPrimary },
  card: {
    backgroundColor: colors.surface,
    borderColor: colors.ink,
    borderWidth: border.width,
    borderRadius: radius.lg,
    padding: spacing.lg,
    gap: spacing.sm,
  },
  chipRow: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm },
  chip: {
    borderWidth: border.width,
    borderRadius: radius.sm,
    paddingHorizontal: spacing.sm,
    paddingVertical: spacing.xs,
  },
  buttonWrap: { marginTop: spacing.sm, marginRight: offsetShadow.x, marginBottom: offsetShadow.y },
  buttonOffset: {
    position: 'absolute',
    top: offsetShadow.y,
    left: offsetShadow.x,
    right: -offsetShadow.x,
    bottom: -offsetShadow.y,
    backgroundColor: offsetShadow.color,
    borderRadius: radius.md,
  },
  button: {
    minHeight: touchTarget,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.primary,
    borderColor: colors.ink,
    borderWidth: border.width,
    borderRadius: radius.md,
    paddingHorizontal: spacing.lg,
  },
});

import { Pressable, StyleSheet, Text, View } from 'react-native';

import {
  border,
  colors,
  offsetShadow,
  radius,
  spacing,
  touchTarget,
  typography,
} from '@/theme/tokens';

type Variant = 'primary' | 'secondary' | 'destructive' | 'text';

type Props = {
  label: string;
  onPress: () => void;
  variant?: Variant;
  disabled?: boolean;
  loading?: boolean;
};

// DESIGN §4 Button. Primary has the 2 dp ink offset that disappears on press; destructive is
// ink-filled (not pink). Loading replaces the label with "Memproses…" and disables the button.
export function Button({ label, onPress, variant = 'primary', disabled, loading }: Props) {
  const inactive = disabled || loading;
  const text = loading ? 'Memproses…' : label;

  if (variant === 'text') {
    return (
      <Pressable
        accessibilityRole="button"
        onPress={onPress}
        disabled={inactive}
        style={styles.textButton}
        hitSlop={8}
      >
        <Text style={[typography.labelLg, styles.textLabel, inactive && styles.disabledLabel]}>
          {text}
        </Text>
      </Pressable>
    );
  }

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ disabled: !!inactive, busy: !!loading }}
      onPress={onPress}
      disabled={inactive}
      style={styles.wrap}
    >
      {({ pressed }) => {
        const showOffset = variant === 'primary' && !inactive && !pressed;
        return (
          <>
            {showOffset ? <View style={styles.offset} /> : null}
            <View
              style={[
                styles.button,
                variantStyles[variant],
                inactive && styles.disabled,
                variant === 'primary' && pressed && !inactive && styles.pressedShift,
              ]}
            >
              <Text
                style={[typography.labelLg, labelStyles[variant], inactive && styles.disabledLabel]}
              >
                {text}
              </Text>
            </View>
          </>
        );
      }}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  wrap: { marginRight: offsetShadow.x, marginBottom: offsetShadow.y },
  offset: {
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
    paddingHorizontal: spacing.lg,
    borderWidth: border.width,
    borderColor: colors.ink,
    borderRadius: radius.md,
  },
  pressedShift: {
    transform: [{ translateX: offsetShadow.x }, { translateY: offsetShadow.y }],
  },
  disabled: { backgroundColor: colors.paperGrey },
  disabledLabel: { color: colors.textSecondary },
  textButton: { minHeight: touchTarget, justifyContent: 'center' },
  textLabel: { color: colors.primary, textDecorationLine: 'underline' },
});

const variantStyles = StyleSheet.create({
  primary: { backgroundColor: colors.primary },
  secondary: { backgroundColor: colors.surface },
  destructive: { backgroundColor: colors.ink },
  text: {},
});

const labelStyles = StyleSheet.create({
  primary: { color: colors.onPrimary },
  secondary: { color: colors.ink },
  destructive: { color: colors.onPrimary },
  text: { color: colors.primary },
});

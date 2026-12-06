import type { ReactNode } from 'react';
import {
  KeyboardAvoidingView,
  Modal,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { border, colors, radius, spacing, typography } from '@/theme/tokens';

type Props = {
  visible: boolean;
  title: string;
  onClose: () => void;
  children: ReactNode;
  actions?: ReactNode; // full-width buttons, primary first
  dismissable?: boolean; // false while a command is running
};

// DESIGN §4 BottomSheet: surface, ink top border, top radius 16, 32×4 drag handle, title
// headlineMd, actions at the bottom, backdrop ink 40%. Built on RN Modal (no extra library).
export function BottomSheet({
  visible,
  title,
  onClose,
  children,
  actions,
  dismissable = true,
}: Props) {
  const insets = useSafeAreaInsets();
  const close = () => {
    if (dismissable) onClose();
  };
  return (
    <Modal
      visible={visible}
      transparent
      animationType="fade"
      onRequestClose={close}
      statusBarTranslucent
      navigationBarTranslucent
    >
      <KeyboardAvoidingView behavior="padding" style={styles.root}>
        <Pressable style={styles.backdrop} onPress={close} accessibilityLabel="Tutup" />
        <View style={[styles.sheet, { paddingBottom: spacing.lg + insets.bottom }]}>
          <View style={styles.handle} />
          <Text style={[typography.headlineMd, styles.title]}>{title}</Text>
          <ScrollView contentContainerStyle={styles.body} keyboardShouldPersistTaps="handled">
            {children}
          </ScrollView>
          {actions ? <View style={styles.actions}>{actions}</View> : null}
        </View>
      </KeyboardAvoidingView>
    </Modal>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, justifyContent: 'flex-end' },
  backdrop: { ...StyleSheet.absoluteFill, backgroundColor: colors.backdrop },
  sheet: {
    maxHeight: '88%',
    backgroundColor: colors.surface,
    borderTopWidth: border.width,
    borderColor: colors.ink,
    borderTopLeftRadius: radius.sheet,
    borderTopRightRadius: radius.sheet,
    paddingHorizontal: spacing.page,
    paddingTop: spacing.sm,
    gap: spacing.md,
  },
  handle: {
    alignSelf: 'center',
    width: 32,
    height: 4,
    borderRadius: 2,
    backgroundColor: colors.ink,
  },
  title: { color: colors.ink },
  body: { gap: spacing.md },
  actions: { gap: spacing.sm },
});

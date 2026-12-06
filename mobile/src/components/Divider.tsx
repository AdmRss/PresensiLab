import { StyleSheet, View } from 'react-native';

import { border, colors } from '@/theme/tokens';

// Dashed 1.5 dp ink rule (DESIGN §2 borders). Android only draws dashed borders on full
// boxes, so a dashed box is clipped to its top edge.
export function Divider() {
  return (
    <View style={styles.clip}>
      <View style={styles.dashed} />
    </View>
  );
}

const styles = StyleSheet.create({
  clip: { height: border.width, overflow: 'hidden' },
  dashed: {
    height: border.width * 4,
    borderWidth: border.width,
    borderColor: colors.ink,
    borderStyle: 'dashed',
  },
});

import { useRef, useState, type ReactNode } from 'react';
import {
  ScrollView,
  StyleSheet,
  View,
  type LayoutChangeEvent,
  type NativeScrollEvent,
  type NativeSyntheticEvent,
} from 'react-native';

import { colors, spacing } from '@/theme/tokens';

// One horizontal row of filter Chips that shows it scrolls: the last visible chip is cut off at
// the content edge, and a fade in the background colour covers the right edge until the end is
// reached. Stacked strips stand in for a gradient (no extra native module).
const FADE_STEPS = [0.15, 0.35, 0.6, 0.85];
const STEP_WIDTH = 8;

export function ChipRow({ children }: { children: ReactNode }) {
  const [more, setMore] = useState(false);
  const size = useRef({ content: 0, view: 0, x: 0 });

  const update = () => {
    const { content, view, x } = size.current;
    setMore(content - (x + view) > 4);
  };
  const onLayout = (e: LayoutChangeEvent) => {
    size.current.view = e.nativeEvent.layout.width;
    update();
  };
  const onContentSizeChange = (width: number) => {
    size.current.content = width;
    update();
  };
  const onScroll = (e: NativeSyntheticEvent<NativeScrollEvent>) => {
    size.current.x = e.nativeEvent.contentOffset.x;
    update();
  };

  return (
    <View>
      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        contentContainerStyle={styles.row}
        onLayout={onLayout}
        onContentSizeChange={onContentSizeChange}
        onScroll={onScroll}
        scrollEventThrottle={32}
      >
        {children}
      </ScrollView>
      {more ? (
        <View pointerEvents="none" style={styles.fade}>
          {FADE_STEPS.map((opacity) => (
            <View key={opacity} style={[styles.step, { opacity }]} />
          ))}
        </View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  row: { gap: spacing.sm, paddingVertical: spacing.xs, paddingRight: spacing.lg },
  fade: { position: 'absolute', top: 0, bottom: 0, right: 0, flexDirection: 'row' },
  step: { width: STEP_WIDTH, backgroundColor: colors.background },
});

import { MaterialCommunityIcons } from '@expo/vector-icons';
import { Tabs, type BottomTabBarProps } from 'expo-router/js-tabs';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { border, colors, spacing, typography } from '@/theme/tokens';

import type { IconName } from './IconButton';

export type TabSpec = {
  name: string;
  title: string;
  icon: IconName;
  activeIcon: IconName;
};

// Role-aware tab layout using the DESIGN §4 BottomNav: surface, ink top border, 5 items,
// min height 60, 22 dp icon + labelMd, active item in primary with a filled icon.
export function RoleTabs({ tabs }: { tabs: TabSpec[] }) {
  return (
    <Tabs
      screenOptions={{ headerShown: false }}
      tabBar={(props) => <BottomNav {...props} tabs={tabs} />}
    >
      {tabs.map((tab) => (
        <Tabs.Screen key={tab.name} name={tab.name} options={{ title: tab.title }} />
      ))}
    </Tabs>
  );
}

function BottomNav({ state, navigateToTab, tabs }: BottomTabBarProps & { tabs: TabSpec[] }) {
  const insets = useSafeAreaInsets();
  return (
    <View style={[styles.bar, { paddingBottom: insets.bottom }]}>
      {state.routes.map((route, index) => {
        const tab = tabs.find((t) => t.name === route.name);
        if (!tab) return null;
        const focused = state.index === index;
        const color = focused ? colors.primary : colors.textSecondary;
        const onPress = () => {
          if (!focused) navigateToTab(route.key);
        };
        return (
          <Pressable
            key={route.key}
            accessibilityRole="tab"
            accessibilityState={{ selected: focused }}
            accessibilityLabel={tab.title}
            onPress={onPress}
            style={styles.item}
          >
            <MaterialCommunityIcons
              name={focused ? tab.activeIcon : tab.icon}
              size={22}
              color={color}
            />
            <Text style={[typography.labelMd, { color }]}>{tab.title}</Text>
          </Pressable>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  bar: {
    flexDirection: 'row',
    backgroundColor: colors.surface,
    borderTopWidth: border.width,
    borderTopColor: colors.ink,
  },
  item: {
    flex: 1,
    minHeight: 60,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 2,
    paddingVertical: spacing.xs,
  },
});

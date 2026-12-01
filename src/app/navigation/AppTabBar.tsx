import type { BottomTabBarProps } from '@react-navigation/bottom-tabs'
import { StyleSheet, Text, View } from 'react-native'
import { Pressable } from '../../components/Pressable'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import { CountBadge } from '../../components/CountBadge'
import { colors, spacing, typography } from '../../theme/tokens'

/** Tab bar duoi tuy bien kieu app di dong: tab dang chon co vien pill nhat sau icon + nhan, tab khac chi icon + nhan nho, badge do goc icon; tu cong them safe-area day. */
export function AppTabBar({ state, descriptors, navigation }: BottomTabBarProps) {
  const insets = useSafeAreaInsets()
  return (
    <View style={[styles.bar, { paddingBottom: Math.max(insets.bottom, spacing.sp2) }]}>
      {state.routes.map((route, index) => {
        const { options } = descriptors[route.key]
        const focused = state.index === index
        const color = focused ? colors.brandStrong : colors.textFaint
        const label = typeof options.title === 'string' ? options.title : route.name
        const badge = options.tabBarBadge

        function onPress() {
          const event = navigation.emit({ type: 'tabPress', target: route.key, canPreventDefault: true })
          if (!focused && !event.defaultPrevented) navigation.navigate(route.name, route.params)
        }

        if (route.name === 'PosterPost') {
          // Nut hanh dong giua (kieu Grab/Shopee): vong tron brand dac, khong co pill nen/nhan chon tab.
          return (
            <Pressable key={route.key} onPress={onPress} accessibilityRole="button" accessibilityLabel={label} style={styles.item}>
              <View style={styles.centerBtn}>{options.tabBarIcon?.({ focused: false, color: colors.textOnBrand, size: 26 })}</View>
              <Text style={[styles.label, { color: colors.brandStrong }, styles.labelActive]} numberOfLines={1} allowFontScaling={false}>{label}</Text>
            </Pressable>
          )
        }

        return (
          <Pressable key={route.key} onPress={onPress} accessibilityRole="button" accessibilityLabel={options.tabBarAccessibilityLabel} accessibilityState={{ selected: focused }} style={styles.item}>
            <View style={styles.pill}>
              {focused ? <View style={styles.pillBg} /> : null}
              {options.tabBarIcon?.({ focused, color, size: 22 })}
              {badge != null ? <CountBadge count={badge} style={styles.badge} /> : null}
            </View>
            <Text style={[styles.label, { color }, focused && styles.labelActive]} numberOfLines={1} allowFontScaling={false}>{label}</Text>
          </Pressable>
        )
      })}
    </View>
  )
}

const styles = StyleSheet.create({
  bar: { flexDirection: 'row', backgroundColor: colors.surfaceCard, borderTopWidth: 1, borderTopColor: colors.borderSubtle, paddingTop: spacing.sp2 },
  item: { flex: 1, alignItems: 'center', gap: spacing.sp1, minHeight: spacing.tapMin, paddingHorizontal: spacing.sp1 },
  pill: { width: 60, height: 32, borderRadius: 16, alignItems: 'center', justifyContent: 'center' },
  // Nen highlight la View rieng, mount moi moi lan tab duoc chon: gan backgroundColor + borderRadius len View da ton tai co the mat bo goc tren Android (Fabric).
  pillBg: { position: 'absolute', top: 0, right: 0, bottom: 0, left: 0, borderRadius: 16, backgroundColor: colors.brandTintStrong },
  centerBtn: { width: 52, height: 32, borderRadius: 16, backgroundColor: colors.brand, alignItems: 'center', justifyContent: 'center' },
  // 11px (nho hon xs 12) vi 5 tab chi con ~72dp/tab; tab dang chon doi mau + SemiBold, khong dung Bold de chu khong phinh rong sat tab ben canh.
  label: { fontFamily: typography.fontMedium, fontSize: 11, lineHeight: 16 },
  labelActive: { fontFamily: typography.fontSemibold },
  badge: { position: 'absolute', top: -2, right: 6 },
})

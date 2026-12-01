import { ScrollView, StyleSheet, Text, View } from 'react-native'
import { Pressable } from './Pressable'
import { colors, radius, spacing, typography } from '../theme/tokens'

interface FilterPillsProps<T extends string> {
  items: { value: T, label: string, count?: number, alert?: boolean, badge?: number }[]
  value: T
  onChange: (v: T) => void
}

/** Dai loc ngang dang pill (thay cho thanh tab gach chan kieu web): pill dang chon to dac mau brand, co so dem tron.
 *  `badge` (>0) ve cham tron so o GOC TREN PHAI cua pill (vd so tin chua doc), khac `count` nam trong pill. */
export function FilterPills<T extends string>({ items, value, onChange }: FilterPillsProps<T>) {
  return (
    <ScrollView horizontal showsHorizontalScrollIndicator={false} style={styles.scroll} contentContainerStyle={styles.content}>
      {items.map((it) => {
        const active = it.value === value
        return (
          <Pressable key={it.value} onPress={() => onChange(it.value)} style={({ pressed }) => [styles.pill, active && styles.pillActive, pressed && !active && styles.pressed]}>
            <Text style={[styles.label, active && styles.labelActive]} numberOfLines={1}>{it.label}</Text>
            {it.badge != null && it.badge > 0 ? (
              <View style={styles.badge} accessibilityLabel={`${it.badge} chưa đọc`}>
                <Text style={styles.badgeText}>{it.badge > 9 ? '9+' : it.badge}</Text>
              </View>
            ) : null}
            {it.count != null ? (
              <View style={[styles.count, active && styles.countActive, it.alert && styles.countAlert]}>
                <Text style={[styles.countText, (it.alert || active) && styles.countTextOn]}>{it.count}</Text>
              </View>
            ) : null}
          </Pressable>
        )
      })}
    </ScrollView>
  )
}

const styles = StyleSheet.create({
  // flexShrink 0: danh sach ben duoi dai hon man hinh khong duoc ep dai loc xep lai (pill bi cat day).
  scroll: { flexGrow: 0, flexShrink: 0 },
  content: { gap: spacing.sp2, paddingHorizontal: spacing.gutterMobile, paddingVertical: spacing.sp3 },
  pill: { minHeight: spacing.controlHSm + 4, flexDirection: 'row', alignItems: 'center', gap: spacing.sp2, paddingHorizontal: spacing.sp4, borderRadius: radius.pill, backgroundColor: colors.surfaceCard, borderWidth: 1, borderColor: colors.border },
  pillActive: { backgroundColor: colors.brand, borderColor: colors.brand },
  pressed: { backgroundColor: colors.bgSunken },
  label: { fontFamily: typography.fontMedium, fontSize: typography.sm.fontSize, lineHeight: typography.sm.lineHeight, color: colors.textBody },
  labelActive: { fontFamily: typography.fontSemibold, color: colors.textOnBrand },
  count: { minWidth: 20, height: 20, paddingHorizontal: 6, borderRadius: radius.pill, backgroundColor: colors.bgSunken, alignItems: 'center', justifyContent: 'center' },
  countActive: { backgroundColor: colors.brandStrong },
  countAlert: { backgroundColor: colors.danger },
  countText: { fontFamily: typography.fontSemibold, fontSize: typography.xs.fontSize, lineHeight: typography.xs.fontSize + 2, includeFontPadding: false, color: colors.textMuted, transform: [{ translateY: -1 }] },
  badge: { position: 'absolute', top: -6, right: -4, minWidth: 18, height: 18, paddingHorizontal: 5, borderRadius: radius.pill, backgroundColor: colors.danger, alignItems: 'center', justifyContent: 'center' },
  badgeText: { fontFamily: typography.fontSemibold, fontSize: typography.xs.fontSize, lineHeight: typography.xs.fontSize + 2, includeFontPadding: false, color: colors.textOnBrand, transform: [{ translateY: -1 }] },
  countTextOn: { color: colors.textOnBrand },
})

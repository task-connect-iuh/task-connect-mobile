import { StyleSheet, Text, View } from 'react-native'
import type { StyleProp, ViewStyle } from 'react-native'
import { colors, typography } from '../theme/tokens'

interface CountBadgeProps {
  count: number | string
  /** Vi tri tuyet doi (goc icon) do noi dung tu dat. */
  style?: StyleProp<ViewStyle>
}

/**
 * Badge so dem do tron (tin nhan chua doc, viec can xu ly, thong bao chua doc). Be Vietnam Pro chua cho dau thanh tieng
 * Viet o phia tren chu nen chu so ve hoi thap hon tam vong tron - nang chu so len 1dp (translateY) de can giua bang mat.
 * Khong phong theo co chu he thong de so khong tran khoi vong tron.
 */
export function CountBadge({ count, style }: CountBadgeProps) {
  const label = typeof count === 'number' && count > 99 ? '99+' : String(count)
  return (
    <View style={[styles.badge, style]}>
      <Text style={styles.text} allowFontScaling={false}>{label}</Text>
    </View>
  )
}

const styles = StyleSheet.create({
  badge: { minWidth: 18, height: 18, paddingHorizontal: 4, borderRadius: 9, backgroundColor: colors.danger, alignItems: 'center', justifyContent: 'center' },
  // lineHeight = chieu cao vong tron de hop chu khong bi day lech; translateY -1 bu phan khoang trong danh cho dau o tren.
  text: { fontFamily: typography.fontBold, fontSize: 11, lineHeight: 18, includeFontPadding: false, textAlignVertical: 'center', textAlign: 'center', color: colors.textOnBrand, transform: [{ translateY: -1 }] },
})

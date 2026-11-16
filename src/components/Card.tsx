import type { ReactNode } from 'react'
import { StyleSheet, View } from 'react-native'
import { borderWidth, colors, radius, spacing } from '../theme/tokens'

type CardTone = 'plain' | 'money' | 'sunken' | 'brand' | 'flat'

const TONE_STYLE = {
  plain: null,
  money: { backgroundColor: colors.moneyTint, borderColor: colors.moneyTintStrong },
  sunken: { backgroundColor: colors.bgSunken },
  brand: { backgroundColor: colors.brandTint },
  // flat: khong khung/khong padding - form Auth nam thang tren nen giay kieu app di dong.
  flat: { backgroundColor: 'transparent', borderWidth: 0, padding: 0 },
} as const

/** Card dung chung, cac tong plain/money/sunken/brand cua @ds (chua co inverse - them khi co man dung toi). */
export function Card({ children, tone = 'plain' }: { children: ReactNode, tone?: CardTone }) {
  return <View style={[styles.card, TONE_STYLE[tone]]}>{children}</View>
}

const styles = StyleSheet.create({
  card: {
    backgroundColor: colors.surfaceCard,
    borderWidth: borderWidth.hair,
    borderColor: colors.borderSubtle,
    borderRadius: radius.xl,
    padding: spacing.sp5,
  },
})

import type { ReactNode } from 'react'
import { StyleSheet } from 'react-native'
import { borderWidth, colors, radius, spacing } from '../theme/tokens'
import { FadeInView } from './FadeInView'

type CardTone = 'plain' | 'money' | 'sunken' | 'brand' | 'flat'

const TONE_STYLE = {
  plain: null,
  money: { backgroundColor: colors.moneyTint, borderColor: colors.moneyTintStrong },
  sunken: { backgroundColor: colors.bgSunken },
  brand: { backgroundColor: colors.brandTint },
  // flat: khong khung/khong padding - form Auth nam thang tren nen giay kieu app di dong.
  flat: { backgroundColor: 'transparent', borderWidth: 0, padding: 0 },
} as const

/** Card dung chung, cac tong plain/money/sunken/brand cua @ds (chua co inverse - them khi co man dung toi).
 *  Mac dinh xuat hien mem mot lan khi mount (FadeInView, ban mobile cua scroll-reveal web); truyen
 *  animated={false} o noi noi dung phai hien ngay (the trong khung chat, so lieu dang cho). */
export function Card({ children, tone = 'plain', animated = true }: { children: ReactNode, tone?: CardTone, animated?: boolean }) {
  return <FadeInView enabled={animated} style={[styles.card, TONE_STYLE[tone]]}>{children}</FadeInView>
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

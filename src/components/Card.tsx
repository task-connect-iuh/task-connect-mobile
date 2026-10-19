import type { ReactNode } from 'react'
import { StyleSheet, View } from 'react-native'
import { borderWidth, colors, radius, spacing } from '../theme/tokens'

/** Card dung chung, tong "plain" trong 5 tong cua @ds (plain/brand/money/sunken/inverse) -
 *  cac man Auth hien chi can tong plain, cac tong con lai them khi co man dung toi. */
export function Card({ children }: { children: ReactNode }) {
  return <View style={styles.card}>{children}</View>
}

const styles = StyleSheet.create({
  card: {
    backgroundColor: colors.surfaceCard,
    borderWidth: borderWidth.base,
    borderColor: colors.border,
    borderRadius: radius.lg,
    padding: spacing.sp5,
  },
})

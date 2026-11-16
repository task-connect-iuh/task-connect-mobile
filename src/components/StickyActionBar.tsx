import type { ReactNode } from 'react'
import { StyleSheet, View } from 'react-native'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import { colors, spacing } from '../theme/tokens'

/** Thanh hanh dong dinh day man hinh (CTA chinh nam tam ngon cai nhu Grab/Facebook), tu cong them safe-area day. */
export function StickyActionBar({ children }: { children: ReactNode }) {
  const insets = useSafeAreaInsets()
  return <View style={[styles.bar, { paddingBottom: Math.max(insets.bottom, spacing.sp3) }]}>{children}</View>
}

const styles = StyleSheet.create({
  bar: { flexDirection: 'row', gap: spacing.sp3, paddingHorizontal: spacing.gutterMobile, paddingTop: spacing.sp3, backgroundColor: colors.surfaceCard, borderTopWidth: 1, borderTopColor: colors.borderSubtle },
})

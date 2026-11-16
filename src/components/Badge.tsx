import type { ReactNode } from 'react'
import { StyleSheet, Text, View } from 'react-native'
import { Feather } from '@expo/vector-icons'
import { colors, radius, spacing, typography } from '../theme/tokens'

type BadgeTone = 'success' | 'neutral' | 'warning' | 'danger' | 'brand' | 'info'

interface BadgeProps {
  children: ReactNode
  tone?: BadgeTone
  icon?: keyof typeof Feather.glyphMap
}

const TONE_STYLES: Record<BadgeTone, { bg: string, fg: string }> = {
  success: { bg: colors.successTint, fg: colors.brandStrong },
  neutral: { bg: colors.bgSunken, fg: colors.textMuted },
  warning: { bg: colors.warningTint, fg: colors.warning },
  danger: { bg: colors.dangerTint, fg: colors.danger },
  brand: { bg: colors.brandTint, fg: colors.brandStrong },
  info: { bg: colors.brandTint, fg: colors.brandStrong },
}

/** Pill nho hien trang thai/nhan, bam theo hop dong Badge cua @ds (5 tong), co the co icon. */
export function Badge({ children, tone = 'neutral', icon }: BadgeProps) {
  const toneStyle = TONE_STYLES[tone]
  return (
    <View style={[styles.base, { backgroundColor: toneStyle.bg }]}>
      {icon && <Feather name={icon} size={12} color={toneStyle.fg} />}
      <Text style={[styles.label, { color: toneStyle.fg }]} numberOfLines={1}>{children}</Text>
    </View>
  )
}

const styles = StyleSheet.create({
  base: {
    alignSelf: 'flex-start',
    borderRadius: radius.pill,
    paddingHorizontal: spacing.sp3,
    paddingVertical: spacing.sp1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sp1,
  },
  label: { fontFamily: typography.fontMedium, fontSize: typography.xs.fontSize, lineHeight: typography.xs.lineHeight },
})

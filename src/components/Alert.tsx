import type { ReactNode } from 'react'
import { StyleSheet, Text, View } from 'react-native'
import { borderWidth, colors, radius, spacing, typography } from '../theme/tokens'

type AlertTone = 'info' | 'success' | 'warning' | 'danger'

interface AlertProps {
  tone: AlertTone
  title: string
  children?: ReactNode
  /** Nut phu tuy chon (vd mo dialog) - hien canh phai cua title, bam theo hop dong Alert cua @ds. */
  action?: ReactNode
  /** Noi dung phu nam trong khung, duoi phan chu (vd nut hanh dong) - khac children vi children nam trong <Text>. */
  footer?: ReactNode
}

const TONE_STYLES: Record<AlertTone, { bg: string, border: string, fg: string }> = {
  info: { bg: colors.infoTint, border: colors.info, fg: colors.info },
  success: { bg: colors.successTint, border: colors.brand, fg: colors.brandStrong },
  warning: { bg: colors.warningTint, border: colors.warning, fg: colors.warning },
  danger: { bg: colors.dangerTint, border: colors.danger, fg: colors.danger },
}

/** Banner thong bao tone + title + noi dung tuy chon + nut phu tuy chon, bam theo hop dong
 *  Alert cua @ds (5 tong tren web, bo "money" vi man Ho so khong dung toi). */
export function Alert({ tone, title, children, action, footer }: AlertProps) {
  const toneStyle = TONE_STYLES[tone]
  return (
    <View style={[styles.base, { backgroundColor: toneStyle.bg, borderColor: toneStyle.border }]}>
      <View style={styles.header}>
        <Text style={[styles.title, { color: toneStyle.fg }]}>{title}</Text>
        {action}
      </View>
      {children ? <Text style={styles.body}>{children}</Text> : null}
      {footer}
    </View>
  )
}

const styles = StyleSheet.create({
  base: {
    borderWidth: borderWidth.base,
    borderRadius: radius.lg,
    padding: spacing.sp4,
    gap: spacing.sp2,
  },
  header: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: spacing.sp3 },
  title: { fontFamily: typography.fontSemibold, fontSize: typography.body.fontSize, lineHeight: typography.body.lineHeight, flex: 1 },
  body: { fontFamily: typography.fontCore, fontSize: typography.sm.fontSize, color: colors.textBody, lineHeight: typography.sm.lineHeight },
})

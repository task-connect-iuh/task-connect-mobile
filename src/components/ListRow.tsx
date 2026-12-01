import type { ReactNode } from 'react'
import { StyleSheet, Text, View } from 'react-native'
import { Pressable } from './Pressable'
import { Feather } from '@expo/vector-icons'
import { colors, radius, spacing, typography } from '../theme/tokens'

type IconName = keyof typeof Feather.glyphMap
type RowTone = 'brand' | 'money' | 'danger' | 'warning' | 'neutral'

const TONE: Record<RowTone, { bg: string, fg: string }> = {
  brand: { bg: colors.brandTint, fg: colors.brandStrong },
  money: { bg: colors.moneyTint, fg: colors.moneyStrong },
  danger: { bg: colors.dangerTint, fg: colors.danger },
  // --warning (amber-500) la token canh bao rieng, khong phai --money (xem tokens.js).
  warning: { bg: colors.warningTint, fg: colors.amber700 },
  neutral: { bg: colors.bgSunken, fg: colors.textMuted },
}

interface ListRowProps {
  icon?: IconName
  tone?: RowTone
  title: string
  subtitle?: string
  /** Noi dung ben phai (badge, so tien...) - mac dinh la mui ten khi co onPress. */
  trailing?: ReactNode
  onPress?: () => void
  /** Hang cuoi nhom thi tat gach chan duoi. */
  last?: boolean
  /** Dong phu mo nhat thu 3 (vd ten nhom dich vu). */
  meta?: string
  /** So dong toi da cua subtitle (mac dinh 2). */
  subtitleLines?: number
}

/** Hang danh sach kieu app di dong: o icon tron mau nhat + 2 dong chu + gach chan hairline, thay cho the vuong co vien. */
export function ListRow({ icon, tone = 'brand', title, subtitle, trailing, onPress, last, meta, subtitleLines = 2 }: ListRowProps) {
  const t = TONE[tone]
  return (
    <Pressable
      onPress={onPress}
      disabled={!onPress}
      style={({ pressed }) => [styles.row, !last && styles.divider, pressed && styles.pressed]}
    >
      {icon ? (
        <View style={[styles.iconWrap, { backgroundColor: t.bg }]}>
          <Feather name={icon} size={20} color={t.fg} />
        </View>
      ) : null}
      <View style={styles.body}>
        <Text style={styles.title} numberOfLines={1}>{title}</Text>
        {subtitle ? <Text style={styles.subtitle} numberOfLines={subtitleLines} textBreakStrategy="balanced">{subtitle}</Text> : null}
        {meta ? <Text style={styles.meta} numberOfLines={1}>{meta}</Text> : null}
      </View>
      {trailing ?? (onPress ? <Feather name="chevron-right" size={20} color={colors.textFaint} /> : null)}
    </Pressable>
  )
}

/** Khoi bo tron chua nhieu ListRow lien tiep (nen trang tren nen giay am, khong vien dam). */
export function RowGroup({ children }: { children: ReactNode }) {
  return <View style={styles.group}>{children}</View>
}

const styles = StyleSheet.create({
  group: { backgroundColor: colors.surfaceCard, borderRadius: radius.xl, overflow: 'hidden' },
  row: { minHeight: spacing.tapMin + spacing.sp4, flexDirection: 'row', alignItems: 'center', gap: spacing.sp3, paddingHorizontal: spacing.sp4, paddingVertical: spacing.sp3 },
  divider: { borderBottomWidth: 1, borderBottomColor: colors.borderSubtle },
  pressed: { backgroundColor: colors.bgSunken },
  iconWrap: { width: 44, height: 44, borderRadius: radius.pill, alignItems: 'center', justifyContent: 'center' },
  body: { flex: 1, gap: 2 },
  title: { fontFamily: typography.fontSemibold, fontSize: typography.body.fontSize, lineHeight: typography.body.lineHeight, color: colors.textTitle },
  meta: { fontFamily: typography.fontCore, fontSize: typography.xs.fontSize, lineHeight: typography.xs.lineHeight, color: colors.textFaint },
  subtitle: { fontFamily: typography.fontCore, fontSize: typography.sm.fontSize, lineHeight: typography.sm.lineHeight, color: colors.textMuted },
})

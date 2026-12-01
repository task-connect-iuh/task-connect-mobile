import { StyleSheet, Text, View } from 'react-native'
import { Pressable } from './Pressable'
import { Feather } from '@expo/vector-icons'
import { colors, radius, spacing, typography } from '../theme/tokens'

interface CollapsibleSectionHeaderProps {
  title: string
  count: number
  subtitle?: string | null
  open: boolean
  onToggle: () => void
}

/**
 * Tieu de 1 khoi bam de dong/mo (chevron xuong/phai + "Tieu de (N)" + dong phu) - port
 * components/CollapsibleSectionHeader.tsx cua web (2026-11-04), dung cho 2 khoi "Da ung tuyen"/
 * "Dang hoi them" o tab "Dang ghep viec" cua TaskerMyJobsScreen.
 */
export function CollapsibleSectionHeader({ title, count, subtitle, open, onToggle }: CollapsibleSectionHeaderProps) {
  return (
    <Pressable
      onPress={onToggle}
      accessibilityRole="button"
      accessibilityState={{ expanded: open }}
      style={({ pressed }) => [styles.row, pressed && styles.pressed]}
    >
      <Feather name={open ? 'chevron-down' : 'chevron-right'} size={18} color={colors.textMuted} />
      <View style={styles.textCol}>
        <Text style={styles.title}>{`${title} (${count})`}</Text>
        {subtitle ? <Text style={styles.subtitle}>{subtitle}</Text> : null}
      </View>
    </Pressable>
  )
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: spacing.sp2, paddingVertical: spacing.sp1, borderRadius: radius.md },
  pressed: { backgroundColor: colors.bgSunken },
  textCol: { flex: 1 },
  title: { fontFamily: typography.fontBold, fontSize: typography.h3.fontSize, lineHeight: typography.h3.lineHeight, letterSpacing: typography.h3.letterSpacing, color: colors.textTitle },
  subtitle: { fontFamily: typography.fontCore, fontSize: typography.sm.fontSize, lineHeight: typography.sm.lineHeight, color: colors.textMuted },
})

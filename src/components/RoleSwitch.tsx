import { StyleSheet, Text, View } from 'react-native'
import { Pressable } from './Pressable'
import { Feather } from '@expo/vector-icons'
import { useAuthStore } from '../stores/authStore'
import type { Role } from '../stores/authStore'
import { colors, radius, spacing, typography } from '../theme/tokens'

const SEGMENTS: { role: Role, label: string, icon: keyof typeof Feather.glyphMap }[] = [
  { role: 'poster', label: 'Đăng việc', icon: 'edit-3' },
  { role: 'tasker', label: 'Nhận việc', icon: 'briefcase' },
]

/** Toggle doi vai tro Poster/Tasker dang segmented pill (kieu chuyen tai khoan cua Facebook/Grab); chi hien khi tai khoan co du ca 2 vai tro. */
export function RoleSwitch() {
  const roles = useAuthStore((s) => s.session?.account.roles)
  const activeRole = useAuthStore((s) => s.activeRole)
  const setActiveRole = useAuthStore((s) => s.setActiveRole)

  if (!roles?.includes('poster') || !roles.includes('tasker')) return null

  return (
    <View style={styles.track}>
      {SEGMENTS.map((seg) => {
        const active = activeRole === seg.role
        return (
          <Pressable
            key={seg.role}
            onPress={() => !active && setActiveRole(seg.role)}
            accessibilityRole="button"
            accessibilityState={{ selected: active }}
            style={({ pressed }) => [styles.segment, active && styles.segmentActive, pressed && !active && styles.segmentPressed]}
          >
            <Feather name={seg.icon} size={16} color={active ? colors.textOnBrand : colors.textMuted} />
            <Text style={[styles.label, active && styles.labelActive]}>{seg.label}</Text>
          </Pressable>
        )
      })}
    </View>
  )
}

const styles = StyleSheet.create({
  track: { flexDirection: 'row', padding: spacing.sp1, borderRadius: radius.pill, backgroundColor: colors.bgSunken },
  segment: { flex: 1, minHeight: spacing.tapMin, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: spacing.sp2, borderRadius: radius.pill },
  segmentActive: { backgroundColor: colors.brand },
  segmentPressed: { backgroundColor: colors.paper2 },
  label: { fontFamily: typography.fontSemibold, fontSize: typography.sm.fontSize, lineHeight: typography.sm.lineHeight, color: colors.textMuted },
  labelActive: { color: colors.textOnBrand },
})

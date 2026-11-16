import { StyleSheet, Text, View } from 'react-native'
import { Feather } from '@expo/vector-icons'
import { colors, radius, spacing, typography } from '../theme/tokens'

interface EmptyStateProps {
  icon?: keyof typeof Feather.glyphMap
  title: string
  message?: string
}

/** Trang thai rong kieu app di dong: icon trong vong tron nhat + tieu de + mo ta, canh giua. */
export function EmptyState({ icon = 'inbox', title, message }: EmptyStateProps) {
  return (
    <View style={styles.wrap}>
      <View style={styles.circle}>
        <Feather name={icon} size={26} color={colors.brandStrong} />
      </View>
      <Text style={styles.title}>{title}</Text>
      {message ? <Text style={styles.message} textBreakStrategy="balanced">{message}</Text> : null}
    </View>
  )
}

const styles = StyleSheet.create({
  wrap: { alignItems: 'center', paddingVertical: spacing.sp10, paddingHorizontal: spacing.sp6, gap: spacing.sp2 },
  circle: { width: 72, height: 72, borderRadius: radius.pill, backgroundColor: colors.brandTint, alignItems: 'center', justifyContent: 'center', marginBottom: spacing.sp2 },
  title: { fontFamily: typography.fontBold, fontSize: typography.bodyLg.fontSize, lineHeight: typography.bodyLg.lineHeight, color: colors.textTitle, textAlign: 'center' },
  message: { fontFamily: typography.fontCore, fontSize: typography.body.fontSize, lineHeight: typography.body.lineHeight, color: colors.textMuted, textAlign: 'center' },
})

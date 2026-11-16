import type { ReactNode } from 'react'
import { StyleSheet, Text, View } from 'react-native'
import { colors, spacing, typography } from '../theme/tokens'

interface FieldProps {
  label: string
  required?: boolean
  hint?: string
  error?: string
  children: ReactNode
}

/** Wrapper label + hint + error dung chung cho moi field KHONG phai TextField thuan (Select,
 *  nhom Chip...) - TextField tu ve label rieng, khong dung Field nay boc ngoai no. */
export function Field({ label, required, hint, error, children }: FieldProps) {
  return (
    <View style={styles.wrapper}>
      <Text style={styles.label}>
        {label}
        {required ? <Text style={styles.required}> *</Text> : null}
      </Text>
      {children}
      {hint && !error ? <Text style={styles.hint}>{hint}</Text> : null}
      {error ? <Text style={styles.error}>{error}</Text> : null}
    </View>
  )
}

const styles = StyleSheet.create({
  wrapper: { gap: spacing.sp1 },
  label: { fontFamily: typography.fontMedium, fontSize: typography.label.fontSize, color: colors.textMuted },
  required: { color: colors.danger },
  hint: { fontFamily: typography.fontCore, fontSize: typography.xs.fontSize, lineHeight: typography.xs.lineHeight, color: colors.textFaint },
  error: { fontFamily: typography.fontMedium, fontSize: typography.sm.fontSize, lineHeight: typography.sm.lineHeight, color: colors.danger },
})

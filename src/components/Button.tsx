import type { ReactNode } from 'react'
import { ActivityIndicator, Pressable, StyleSheet, Text } from 'react-native'
import { colors, radius, spacing, typography } from '../theme/tokens'

interface ButtonProps {
  children: ReactNode
  onPress: () => void
  disabled?: boolean
  loading?: boolean
  variant?: 'primary' | 'danger' | 'ghost'
}

/** Nut dung chung, bam theo hop dong Button cua @ds (radius lg, border 2px cho variant
 *  ngoai, press = translateY(1px) - hover khong ap dung tren cam ung, xem 23-mobile.md). */
export function Button({ children, onPress, disabled, loading, variant = 'primary' }: ButtonProps) {
  return (
    <Pressable
      onPress={onPress}
      disabled={disabled || loading}
      style={({ pressed }) => [
        styles.base,
        variant === 'primary' && styles.primary,
        variant === 'danger' && styles.danger,
        variant === 'ghost' && styles.ghost,
        pressed && !disabled && styles.pressed,
        (disabled || loading) && styles.disabled,
      ]}
    >
      {loading
        ? <ActivityIndicator color={variant === 'ghost' ? colors.brand : colors.textOnBrand} />
        : <Text style={[styles.label, variant === 'ghost' && styles.labelGhost]}>{children}</Text>}
    </Pressable>
  )
}

const styles = StyleSheet.create({
  base: {
    minHeight: spacing.controlH,
    borderRadius: radius.lg,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: spacing.sp5,
  },
  primary: { backgroundColor: colors.brand },
  danger: { backgroundColor: colors.danger },
  ghost: { backgroundColor: 'transparent' },
  pressed: { transform: [{ translateY: 1 }] },
  disabled: { backgroundColor: colors.paper2 },
  label: { color: colors.textOnBrand, fontFamily: typography.fontSemibold, fontSize: typography.body.fontSize },
  labelGhost: { color: colors.brand },
})

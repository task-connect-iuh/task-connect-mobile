import type { ReactNode } from 'react'
import { ActivityIndicator, StyleSheet, Text, View } from 'react-native'
import { Pressable } from './Pressable'
import { borderWidth, colors, radius, spacing, typography } from '../theme/tokens'

interface ButtonProps {
  children: ReactNode
  onPress: () => void
  disabled?: boolean
  loading?: boolean
  /** "secondary" la "nut vien" theo 20-design-system.md (border 2px, nen trong suot) - khac
   *  "ghost" (khong border, chi doi nen khi hover/press). Truoc 2026-10-19 chua co variant
   *  nay du DS co nhac toi, chi lam khi thuc su can (nut Google). */
  variant?: 'primary' | 'danger' | 'ghost' | 'secondary'
  /** Icon tuy chon hien ben trai chu, vd logo Google - xem GoogleAuthButton.tsx. */
  icon?: ReactNode
}

const DARK_LABEL_VARIANTS: ButtonProps['variant'][] = ['ghost', 'secondary']

/** Nut dung chung, bam theo hop dong Button cua @ds (pill tron kieu app di dong, cao 56, border hairline cho variant
 *  ngoai, press = translateY(1px) - hover khong ap dung tren cam ung, xem 23-mobile.md). */
export function Button({ children, onPress, disabled, loading, variant = 'primary', icon }: ButtonProps) {
  const darkLabel = DARK_LABEL_VARIANTS.includes(variant)
  return (
    <Pressable
      onPress={onPress}
      disabled={disabled || loading}
      style={({ pressed }) => [
        styles.base,
        variant === 'primary' && styles.primary,
        variant === 'danger' && styles.danger,
        variant === 'ghost' && styles.ghost,
        variant === 'secondary' && styles.secondary,
        pressed && !disabled && styles.pressed,
        (disabled || loading) && styles.disabled,
      ]}
    >
      {loading
        ? <ActivityIndicator color={darkLabel ? colors.brand : colors.textOnBrand} />
        : (
            <View style={styles.row}>
              {icon}
              <Text style={[styles.label, darkLabel && styles.labelDark, disabled && styles.labelDisabled]} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.8}>{children}</Text>
            </View>
          )}
    </Pressable>
  )
}

const styles = StyleSheet.create({
  base: {
    minHeight: spacing.controlHLg,
    borderRadius: radius.pill,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: spacing.sp4,
  },
  // maxWidth + label flexShrink: nhan dai trong nut hep tu thu nho (1 dong) thay vi xuong dong le 1-2 chu.
  row: { flexDirection: 'row', alignItems: 'center', gap: spacing.sp2, maxWidth: '100%' },
  primary: { backgroundColor: colors.brand },
  danger: { backgroundColor: colors.danger },
  ghost: { backgroundColor: 'transparent' },
  secondary: { backgroundColor: colors.surfaceCard, borderWidth: borderWidth.hair, borderColor: colors.borderBrand },
  pressed: { transform: [{ translateY: 1 }] },
  disabled: { backgroundColor: colors.paper2 },
  label: { flexShrink: 1, color: colors.textOnBrand, fontFamily: typography.fontSemibold, fontSize: typography.body.fontSize, lineHeight: typography.body.lineHeight },
  labelDark: { color: colors.brand },
  // Chu sang (textOnBrand) tren nen paper2 gan nhu khong doc duoc - disabled dung chu mo theo 20-design-system.md.
  labelDisabled: { color: colors.textMuted },
})

import type { ReactNode } from 'react'
import { StyleSheet, Text } from 'react-native'
import { Pressable } from './Pressable'
import { borderWidth, colors, radius, spacing, typography } from '../theme/tokens'

interface ChipProps {
  children: ReactNode
  selected?: boolean
  onPress: () => void
  disabled?: boolean
}

/** Chip chon duoc (nhom dich vu, ngay trong tuan, che do lich) - bam theo hop dong Chip cua
 *  @ds, doi nen/border sang brand khi selected thay vi hover (cam ung khong co hover). */
export function Chip({ children, selected, onPress, disabled }: ChipProps) {
  return (
    <Pressable
      onPress={onPress}
      disabled={disabled}
      style={({ pressed }) => [
        styles.base,
        selected && styles.selected,
        pressed && !disabled && styles.pressed,
        disabled && styles.disabled,
      ]}
    >
      <Text style={[styles.label, selected && styles.labelSelected]} numberOfLines={1}>{children}</Text>
    </Pressable>
  )
}

const styles = StyleSheet.create({
  base: {
    minHeight: spacing.controlHSm,
    borderRadius: radius.pill,
    borderWidth: borderWidth.hair,
    borderColor: colors.border,
    backgroundColor: colors.surfaceCard,
    paddingHorizontal: spacing.sp4,
    alignItems: 'center',
    justifyContent: 'center',
  },
  selected: { backgroundColor: colors.brand, borderColor: colors.brand },
  pressed: { transform: [{ translateY: 1 }] },
  disabled: { opacity: 0.6 },
  label: { fontFamily: typography.fontMedium, fontSize: typography.sm.fontSize, lineHeight: typography.sm.lineHeight, color: colors.textBody },
  labelSelected: { fontFamily: typography.fontSemibold, color: colors.textOnBrand },
})

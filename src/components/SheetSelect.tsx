import { useState } from 'react'
import { StyleSheet, Text, View } from 'react-native'
import { Pressable } from './Pressable'
import { Feather } from '@expo/vector-icons'
import { BottomSheet } from './BottomSheet'
import { colors, radius, spacing, typography } from '../theme/tokens'

type IconName = keyof typeof Feather.glyphMap

export interface SheetOption<T extends string> {
  value: T
  label: string
  icon?: IconName
}

interface SheetSelectProps<T extends string> {
  /** Tieu de tam chon (vd "Nhóm dịch vụ"). */
  title: string
  value: T
  options: SheetOption<T>[]
  onChange: (value: T) => void
  /** 'chip' = pill nho cho dai loc (hien nhan dang chon + mui ten), 'field' = o day du cho form. */
  variant?: 'chip' | 'field'
  /** Nhan khi chua chon gi (chi dung cho variant field). */
  placeholder?: string
  /** Gia tri "mac dinh" cua bo loc - khac gia tri nay thi chip to mau brand de bao dang loc. */
  defaultValue?: T
  icon?: IconName
  disabled?: boolean
  error?: boolean
}

/**
 * O chon gon kieu app di dong: bam mo BottomSheet liet ke lua chon (icon + nhan + dau tich), chon xong tu dong.
 * Thay cho dai chip ngang/luoi chip khi co nhieu lua chon (loc Tim viec, nhom dich vu khi Dang viec) - gon 1 dong,
 * nhan dai khong bi cat.
 */
export function SheetSelect<T extends string>({
  title, value, options, onChange, variant = 'chip', placeholder = 'Chọn', defaultValue, icon, disabled, error,
}: SheetSelectProps<T>) {
  const [open, setOpen] = useState(false)
  const selected = options.find((o) => o.value === value)
  const active = variant === 'chip' && defaultValue !== undefined && value !== defaultValue

  return (
    <>
      <Pressable
        onPress={() => !disabled && setOpen(true)}
        disabled={disabled}
        accessibilityRole="button"
        accessibilityLabel={`${title}: ${selected?.label ?? placeholder}`}
        style={({ pressed }) => [
          variant === 'chip' ? styles.chip : styles.field,
          active && styles.chipActive,
          error && styles.fieldError,
          pressed && !active && styles.pressed,
          disabled && styles.disabled,
        ]}
      >
        {icon || selected?.icon ? (
          <Feather name={(icon ?? selected?.icon) as IconName} size={16} color={active ? colors.textOnBrand : colors.brandStrong} />
        ) : null}
        <Text
          style={[variant === 'chip' ? styles.chipText : styles.fieldText, !selected && styles.placeholder, active && styles.chipTextActive]}
          numberOfLines={1}
        >
          {selected?.label ?? placeholder}
        </Text>
        <Feather name="chevron-down" size={16} color={active ? colors.textOnBrand : colors.textMuted} />
      </Pressable>

      <BottomSheet visible={open} title={title} onClose={() => setOpen(false)}>
        <View style={styles.list}>
          {options.map((o) => {
            const on = o.value === value
            return (
              <Pressable
                key={o.value}
                onPress={() => { onChange(o.value); setOpen(false) }}
                accessibilityRole="radio"
                accessibilityState={{ checked: on }}
                style={({ pressed }) => [styles.option, on && styles.optionOn, pressed && !on && styles.pressed]}
              >
                {o.icon ? (
                  <View style={[styles.optionIcon, on && styles.optionIconOn]}>
                    <Feather name={o.icon} size={18} color={on ? colors.textOnBrand : colors.brandStrong} />
                  </View>
                ) : null}
                <Text style={[styles.optionText, on && styles.optionTextOn]}>{o.label}</Text>
                {on ? <Feather name="check" size={20} color={colors.brand} /> : null}
              </Pressable>
            )
          })}
        </View>
      </BottomSheet>
    </>
  )
}

const styles = StyleSheet.create({
  chip: { flexShrink: 1, flexDirection: 'row', alignItems: 'center', gap: spacing.sp1, minHeight: spacing.controlHSm + 4, paddingHorizontal: spacing.sp3, borderRadius: radius.pill, backgroundColor: colors.surfaceCard, borderWidth: 1, borderColor: colors.border },
  chipActive: { backgroundColor: colors.brand, borderColor: colors.brand },
  chipText: { flexShrink: 1, fontFamily: typography.fontMedium, fontSize: typography.sm.fontSize, lineHeight: typography.sm.lineHeight, color: colors.textBody },
  chipTextActive: { fontFamily: typography.fontSemibold, color: colors.textOnBrand },
  field: { flexDirection: 'row', alignItems: 'center', gap: spacing.sp2, minHeight: spacing.controlH, paddingHorizontal: spacing.sp4, borderRadius: radius.lg, backgroundColor: colors.surfaceCard, borderWidth: 1, borderColor: colors.border },
  fieldError: { borderColor: colors.danger, borderWidth: 2 },
  fieldText: { flex: 1, fontFamily: typography.fontCore, fontSize: typography.body.fontSize, lineHeight: typography.body.lineHeight, color: colors.textBody },
  placeholder: { color: colors.textFaint },
  pressed: { backgroundColor: colors.bgSunken },
  disabled: { backgroundColor: colors.paper2 },
  list: { gap: spacing.sp1 },
  option: { flexDirection: 'row', alignItems: 'center', gap: spacing.sp3, minHeight: spacing.tapMin + 4, paddingHorizontal: spacing.sp3, borderRadius: radius.lg },
  optionOn: { backgroundColor: colors.brandTint },
  optionIcon: { width: 36, height: 36, borderRadius: radius.pill, backgroundColor: colors.brandTint, alignItems: 'center', justifyContent: 'center' },
  optionIconOn: { backgroundColor: colors.brand },
  optionText: { flex: 1, fontFamily: typography.fontMedium, fontSize: typography.body.fontSize, lineHeight: typography.body.lineHeight, color: colors.textBody },
  optionTextOn: { fontFamily: typography.fontSemibold, color: colors.brandStrong },
})

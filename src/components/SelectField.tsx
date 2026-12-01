import { useState } from 'react'
import { FlatList, Modal, StyleSheet, Text, View } from 'react-native'
import { Pressable } from './Pressable'
import { Feather } from '@expo/vector-icons'
import { borderWidth, colors, radius, spacing, typography } from '../theme/tokens'

export interface SelectOption {
  value: string
  label: string
}

interface SelectFieldProps {
  value: string
  options: SelectOption[]
  onChange: (value: string) => void
  placeholder?: string
  disabled?: boolean
  style?: object
}

/**
 * "O chon" mo Modal liet ke option - thay the cho <select> web (RN khong co component nay),
 * dung chung cho Ban kinh lam viec, Loai dia diem, va lam nguyen lieu cho TimeSelect (gio/phut).
 * Khong them thu vien picker nao, chi dung Modal + FlatList thuan cua RN core. Vien, bo goc va mui ten
 * giong TextField/SheetSelect de cac o trong cung form nhin dong nhat.
 */
export function SelectField({ value, options, onChange, placeholder = 'Chưa chọn', disabled, style }: SelectFieldProps) {
  const [open, setOpen] = useState(false)
  const selectedLabel = options.find((o) => o.value === value)?.label

  return (
    <>
      <Pressable
        onPress={() => !disabled && setOpen(true)}
        disabled={disabled}
        accessibilityRole="button"
        style={({ pressed }) => [styles.control, pressed && styles.controlPressed, disabled && styles.disabled, style]}
      >
        <Text style={[styles.text, selectedLabel ? styles.valueText : styles.placeholderText]} numberOfLines={1}>
          {selectedLabel ?? placeholder}
        </Text>
        <Feather name="chevron-down" size={16} color={colors.textMuted} />
      </Pressable>

      <Modal visible={open} transparent animationType="fade" onRequestClose={() => setOpen(false)}>
        <Pressable noFeedback style={styles.backdrop} onPress={() => setOpen(false)}>
          <Pressable noFeedback style={styles.sheet} onPress={(e) => e.stopPropagation()}>
            <FlatList
              data={options}
              keyExtractor={(item) => item.value}
              renderItem={({ item }) => (
                <Pressable
                  style={({ pressed }) => [styles.option, item.value === value && styles.optionSelected, pressed && styles.optionPressed]}
                  onPress={() => { onChange(item.value); setOpen(false) }}
                >
                  <Text style={[styles.optionText, item.value === value && styles.optionTextSelected]}>{item.label}</Text>
                </Pressable>
              )}
            />
          </Pressable>
        </Pressable>
      </Modal>
    </>
  )
}

const styles = StyleSheet.create({
  control: {
    minHeight: spacing.controlH,
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sp1,
    borderWidth: borderWidth.hair,
    borderColor: colors.border,
    borderRadius: radius.lg,
    paddingHorizontal: spacing.sp3,
    backgroundColor: colors.surfaceCard,
  },
  controlPressed: { backgroundColor: colors.bgSunken },
  disabled: { backgroundColor: colors.paper2 },
  text: { flex: 1, fontFamily: typography.fontCore, fontSize: typography.body.fontSize, lineHeight: typography.body.lineHeight },
  valueText: { color: colors.textBody },
  placeholderText: { color: colors.textFaint },
  backdrop: { flex: 1, backgroundColor: 'rgba(20,32,28,0.4)', justifyContent: 'flex-end' },
  sheet: {
    backgroundColor: colors.surfaceCard,
    borderTopLeftRadius: radius.xl,
    borderTopRightRadius: radius.xl,
    maxHeight: '60%',
    paddingVertical: spacing.sp2,
  },
  option: { paddingHorizontal: spacing.sp5, paddingVertical: spacing.sp4 },
  optionPressed: { backgroundColor: colors.bgSunken },
  optionSelected: { backgroundColor: colors.brandTint },
  optionText: { fontFamily: typography.fontMedium, fontSize: typography.body.fontSize, lineHeight: typography.body.lineHeight, color: colors.textBody },
  optionTextSelected: { color: colors.brandStrong },
})

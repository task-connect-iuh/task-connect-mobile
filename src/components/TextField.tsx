import { useState } from 'react'
import type { TextInputProps } from 'react-native'
import { StyleSheet, Text, TextInput, View } from 'react-native'
import { Pressable } from './Pressable'
import { Feather } from '@expo/vector-icons'
import { borderWidth, colors, radius, spacing, typography } from '../theme/tokens'

interface TextFieldProps extends TextInputProps {
  label: string
  /** Loi rieng cua o nay (khac loi chung ca form) - vien doi mau danger + hien dong chu do
   *  ngay duoi o, bam theo Field cua @ds (xem task-connect-fe/features/auth/*.tsx). */
  error?: string
  /** Hien nut bieu tuong con mat (Feather eye/eye-off) long trong o, tu quan ly
   *  secureTextEntry - tuong duong PasswordInput.tsx cua web. Moi o tu giu trang thai an/hien
   *  rieng. */
  isPassword?: boolean
}

/** Input dung chung, bam theo hop dong Input cua @ds (border 2px, radius md, focus doi
 *  mau border sang --focus-ring - khong co outline rieng vi RN khong co :focus CSS). */
export function TextField({ label, error, isPassword, style, ...rest }: TextFieldProps) {
  const [focused, setFocused] = useState(false)
  const [visible, setVisible] = useState(false)

  return (
    <View style={styles.wrapper}>
      <Text style={styles.label}>{label}</Text>
      <View style={styles.inputRow}>
        <TextInput
          style={[
            styles.input,
            isPassword && styles.inputWithToggle,
            focused && styles.inputFocused,
            !!error && styles.inputError,
            style,
          ]}
          placeholderTextColor={colors.textFaint}
          {...rest}
          secureTextEntry={isPassword ? !visible : rest.secureTextEntry}
          onFocus={(e) => { setFocused(true); rest.onFocus?.(e) }}
          onBlur={(e) => { setFocused(false); rest.onBlur?.(e) }}
        />
        {isPassword && (
          <Pressable
            style={styles.toggle}
            hitSlop={8}
            onPress={() => setVisible((v) => !v)}
            accessibilityRole="button"
            accessibilityLabel={visible ? 'Ẩn mật khẩu' : 'Hiện mật khẩu'}
          >
            <Feather name={visible ? 'eye-off' : 'eye'} size={20} color={colors.textMuted} />
          </Pressable>
        )}
      </View>
      {error ? <Text style={styles.errorText}>{error}</Text> : null}
    </View>
  )
}

const styles = StyleSheet.create({
  wrapper: { gap: spacing.sp1 },
  label: {
    fontFamily: typography.fontMedium,
    fontSize: typography.label.fontSize,
    color: colors.textMuted,
  },
  inputRow: { justifyContent: 'center' },
  input: {
    minHeight: spacing.controlH,
    borderWidth: borderWidth.hair,
    borderColor: colors.border,
    borderRadius: radius.lg,
    paddingHorizontal: spacing.sp4,
    fontFamily: typography.fontCore,
    fontSize: typography.body.fontSize,
    color: colors.textBody,
    backgroundColor: colors.surfaceCard,
  },
  inputWithToggle: { paddingRight: spacing.sp4 + 20 + spacing.sp3 },
  inputFocused: { borderColor: colors.focusRing, borderWidth: borderWidth.base },
  inputError: { borderColor: colors.danger, borderWidth: borderWidth.base },
  toggle: { position: 'absolute', right: spacing.sp4, paddingVertical: spacing.sp1 },
  errorText: { fontFamily: typography.fontMedium, fontSize: typography.sm.fontSize, lineHeight: typography.sm.lineHeight, color: colors.danger },
})

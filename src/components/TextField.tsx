import { useState } from 'react'
import type { TextInputProps } from 'react-native'
import { StyleSheet, Text, TextInput, View } from 'react-native'
import { borderWidth, colors, radius, spacing, typography } from '../theme/tokens'

interface TextFieldProps extends TextInputProps {
  label: string
}

/** Input dung chung, bam theo hop dong Input cua @ds (border 2px, radius md, focus doi
 *  mau border sang --focus-ring - khong co outline rieng vi RN khong co :focus CSS). */
export function TextField({ label, style, ...rest }: TextFieldProps) {
  const [focused, setFocused] = useState(false)

  return (
    <View style={styles.wrapper}>
      <Text style={styles.label}>{label}</Text>
      <TextInput
        style={[styles.input, focused && styles.inputFocused, style]}
        placeholderTextColor={colors.textFaint}
        onFocus={(e) => { setFocused(true); rest.onFocus?.(e) }}
        onBlur={(e) => { setFocused(false); rest.onBlur?.(e) }}
        {...rest}
      />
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
  input: {
    minHeight: spacing.controlH,
    borderWidth: borderWidth.base,
    borderColor: colors.border,
    borderRadius: radius.md,
    paddingHorizontal: spacing.sp4,
    fontFamily: typography.fontCore,
    fontSize: typography.body.fontSize,
    color: colors.textBody,
    backgroundColor: colors.surfaceCard,
  },
  inputFocused: { borderColor: colors.focusRing },
})

import { useState } from 'react'
import { StyleSheet, Text, View } from 'react-native'
import { Pressable } from '../../../components/Pressable'
import type { NativeStackScreenProps } from '@react-navigation/native-stack'
import { forgotPassword } from '../../../api/auth'
import { ApiError } from '../../../api/client'
import type { AuthStackParamList } from '../../../app/navigation/types'
import { Button } from '../../../components/Button'
import { Card } from '../../../components/Card'
import { ScreenContainer } from '../../../components/ScreenContainer'
import { TextField } from '../../../components/TextField'
import { colors, spacing, typography } from '../../../theme/tokens'

// Khop dung task-connect-fe/src/pages/ForgotPasswordPage.tsx.
const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[a-z]{2,}$/i

type Props = NativeStackScreenProps<AuthStackParamList, 'ForgotPassword'>

export function ForgotPasswordScreen({ navigation }: Props) {
  const [email, setEmail] = useState('')
  const [emailError, setEmailError] = useState<string | null>(null)
  const [formError, setFormError] = useState<string | null>(null)
  const [submitting, setSubmitting] = useState(false)

  async function handleSubmit() {
    setFormError(null)
    const trimmed = email.trim()
    if (!trimmed) {
      setEmailError('Nhập email của tài khoản.')
      return
    }
    if (!EMAIL_PATTERN.test(trimmed)) {
      setEmailError('Email chưa đúng định dạng.')
      return
    }
    setEmailError(null)

    setSubmitting(true)
    try {
      await forgotPassword({ email: trimmed })
      navigation.navigate('ResetPassword', { email: trimmed })
    } catch (err) {
      setFormError(err instanceof ApiError ? err.message : 'Không kết nối được máy chủ. Kiểm tra mạng rồi thử lại.')
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <ScreenContainer>
      <Text style={styles.title}>Quên mật khẩu</Text>

      <Card tone="flat">
        <View style={styles.form}>
          <TextField
            label="Email"
            autoCapitalize="none"
            keyboardType="email-address"
            value={email}
            onChangeText={(v) => { setEmail(v); setEmailError(null) }}
            error={emailError ?? undefined}
            editable={!submitting}
          />

          {formError ? <Text style={styles.error}>{formError}</Text> : null}

          <Button onPress={handleSubmit} loading={submitting}>Gửi mã đặt lại</Button>
        </View>
      </Card>

      <Pressable onPress={() => navigation.navigate('Login')}>
        <Text style={styles.link}>Quay lại đăng nhập</Text>
      </Pressable>
    </ScreenContainer>
  )
}

const styles = StyleSheet.create({
  title: {
    fontFamily: typography.fontBold,
    fontSize: typography.h1.fontSize, letterSpacing: typography.h1.letterSpacing,
    lineHeight: typography.h1.lineHeight,
    color: colors.textTitle,
    textAlign: 'center',
    marginBottom: spacing.sp4,
  },
  form: { gap: spacing.sp4 },
  error: { fontFamily: typography.fontMedium, color: colors.danger, fontSize: typography.sm.fontSize, lineHeight: typography.sm.lineHeight },
  link: {
    fontFamily: typography.fontMedium,
    color: colors.textLink,
    textAlign: 'center',
    marginTop: spacing.sp2,
  },
})

import { useEffect, useState } from 'react'
import { StyleSheet, Text, View } from 'react-native'
import { Pressable } from '../../../components/Pressable'
import type { NativeStackScreenProps } from '@react-navigation/native-stack'
import { forgotPassword, resetPassword } from '../../../api/auth'
import { ApiError } from '../../../api/client'
import type { AuthStackParamList } from '../../../app/navigation/types'
import { Button } from '../../../components/Button'
import { Card } from '../../../components/Card'
import { ScreenContainer } from '../../../components/ScreenContainer'
import { TextField } from '../../../components/TextField'
import { colors, spacing, typography } from '../../../theme/tokens'

// Khop dung task-connect-fe/src/pages/ResetPasswordPage.tsx.
const PASSWORD_PATTERN = /^(?=.*[a-z])(?=.*[A-Z])(?=.*\d).{8,}$/

// Man hinh nay chi vao duoc ngay sau 1 lan gui ma that su (ForgotPasswordScreen goi
// forgotPassword() roi dieu huong toi day) nen bat dau dem nguoc tu luc mount, giong het
// VerifyEmailScreen.tsx.
const RESEND_COOLDOWN_SECONDS = 60

type Props = NativeStackScreenProps<AuthStackParamList, 'ResetPassword'>

export function ResetPasswordScreen({ route, navigation }: Props) {
  const { email } = route.params
  const [otp, setOtp] = useState('')
  const [newPassword, setNewPassword] = useState('')
  const [confirmNewPassword, setConfirmNewPassword] = useState('')
  const [otpError, setOtpError] = useState<string | null>(null)
  const [passwordError, setPasswordError] = useState<string | null>(null)
  const [confirmError, setConfirmError] = useState<string | null>(null)
  const [formError, setFormError] = useState<string | null>(null)
  const [info, setInfo] = useState<string | null>(null)
  const [submitting, setSubmitting] = useState(false)
  const [resendCooldown, setResendCooldown] = useState(RESEND_COOLDOWN_SECONDS)
  const [resending, setResending] = useState(false)

  useEffect(() => {
    if (resendCooldown === 0) return
    const timer = setTimeout(() => setResendCooldown((s) => s - 1), 1000)
    return () => clearTimeout(timer)
  }, [resendCooldown])

  function validate() {
    let ok = true
    if (!/^\d{6}$/.test(otp)) {
      setOtpError('Nhập đủ 6 chữ số.')
      ok = false
    } else {
      setOtpError(null)
    }
    if (!newPassword) {
      setPasswordError('Nhập mật khẩu mới.')
      ok = false
    } else if (!PASSWORD_PATTERN.test(newPassword)) {
      setPasswordError('Cần ít nhất 8 ký tự, có chữ hoa, chữ thường và số.')
      ok = false
    } else {
      setPasswordError(null)
    }
    if (!confirmNewPassword) {
      setConfirmError('Nhập lại mật khẩu.')
      ok = false
    } else if (confirmNewPassword !== newPassword) {
      setConfirmError('Hai mật khẩu chưa khớp nhau.')
      ok = false
    } else {
      setConfirmError(null)
    }
    return ok
  }

  async function handleSubmit() {
    setFormError(null)
    if (!validate()) return

    setSubmitting(true)
    try {
      await resetPassword({ email, otp, newPassword, confirmNewPassword })
      navigation.navigate('Login')
    } catch (err) {
      setFormError(err instanceof ApiError ? err.message : 'Không kết nối được máy chủ. Kiểm tra mạng rồi thử lại.')
    } finally {
      setSubmitting(false)
    }
  }

  async function handleResend() {
    setFormError(null)
    setInfo(null)
    setResending(true)
    try {
      const response = await forgotPassword({ email })
      setResendCooldown(response.retryAfterSeconds)
      setInfo('Đã gửi mã mới. Kiểm tra hộp thư email của bạn.')
    } catch (err) {
      setFormError(err instanceof ApiError ? err.message : 'Gửi lại mã thất bại.')
    } finally {
      setResending(false)
    }
  }

  return (
    <ScreenContainer>
      <Text style={styles.title}>Đặt lại mật khẩu</Text>
      <Text style={styles.subtitle}>Mã xác minh đã được gửi tới {email}</Text>

      <Card tone="flat">
        <View style={styles.form}>
          <TextField
            label="Mã OTP"
            keyboardType="number-pad"
            maxLength={6}
            value={otp}
            onChangeText={(v) => { setOtp(v.replace(/\D/g, '').slice(0, 6)); setOtpError(null) }}
            error={otpError ?? undefined}
            editable={!submitting}
          />
          <TextField
            label="Mật khẩu mới"
            isPassword
            value={newPassword}
            onChangeText={(v) => { setNewPassword(v); setPasswordError(null) }}
            error={passwordError ?? undefined}
            editable={!submitting}
          />
          <TextField
            label="Xác nhận mật khẩu mới"
            isPassword
            value={confirmNewPassword}
            onChangeText={(v) => { setConfirmNewPassword(v); setConfirmError(null) }}
            error={confirmError ?? undefined}
            editable={!submitting}
          />

          {formError ? <Text style={styles.error}>{formError}</Text> : null}
          {info ? <Text style={styles.info}>{info}</Text> : null}

          <Button onPress={handleSubmit} loading={submitting}>Đặt lại mật khẩu</Button>
          <Button onPress={handleResend} variant="ghost" loading={resending} disabled={resendCooldown > 0}>
            {resendCooldown > 0 ? `Gửi lại mã (${resendCooldown}s)` : 'Gửi lại mã'}
          </Button>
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
  },
  subtitle: {
    fontFamily: typography.fontCore,
    fontSize: typography.body.fontSize, lineHeight: typography.body.lineHeight,
    color: colors.textMuted,
    textAlign: 'center',
    marginBottom: spacing.sp4,
  },
  form: { gap: spacing.sp4 },
  error: { fontFamily: typography.fontMedium, color: colors.danger, fontSize: typography.sm.fontSize, lineHeight: typography.sm.lineHeight },
  info: { fontFamily: typography.fontMedium, color: colors.success, fontSize: typography.sm.fontSize, lineHeight: typography.sm.lineHeight },
  link: {
    fontFamily: typography.fontMedium,
    color: colors.textLink,
    textAlign: 'center',
    marginTop: spacing.sp2,
  },
})

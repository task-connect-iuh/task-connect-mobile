import { useEffect, useState } from 'react'
import { StyleSheet, Text, View } from 'react-native'
import type { NativeStackScreenProps } from '@react-navigation/native-stack'
import { resendVerification, verifyEmail } from '../../../api/auth'
import { ApiError } from '../../../api/client'
import type { AuthStackParamList } from '../../../app/navigation/types'
import { Button } from '../../../components/Button'
import { Card } from '../../../components/Card'
import { ScreenContainer } from '../../../components/ScreenContainer'
import { TextField } from '../../../components/TextField'
import { colors, spacing, typography } from '../../../theme/tokens'

// Khop dung task-connect-fe/src/pages/VerifyEmailPage.tsx. Man hinh nay chi vao duoc ngay
// sau 1 lan gui ma that su (register() hoac auto-resend tu LoginScreen khi EMAIL_NOT_VERIFIED)
// nen bat dau dem nguoc tu luc mount, khong doi bam "Gui lai ma" lan dau moi dem.
const RESEND_COOLDOWN_SECONDS = 60

type Props = NativeStackScreenProps<AuthStackParamList, 'VerifyEmail'>

export function VerifyEmailScreen({ route, navigation }: Props) {
  const { email, entryNotice } = route.params
  const [otp, setOtp] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [info, setInfo] = useState<string | null>(entryNotice ?? null)
  const [submitting, setSubmitting] = useState(false)
  const [resendCooldown, setResendCooldown] = useState(RESEND_COOLDOWN_SECONDS)
  const [resending, setResending] = useState(false)

  useEffect(() => {
    if (resendCooldown === 0) return
    const timer = setTimeout(() => setResendCooldown((s) => s - 1), 1000)
    return () => clearTimeout(timer)
  }, [resendCooldown])

  async function handleSubmit() {
    setError(null)
    setSubmitting(true)
    try {
      await verifyEmail({ email, otp })
      navigation.navigate('Login')
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Xác minh thất bại.')
    } finally {
      setSubmitting(false)
    }
  }

  async function handleResend() {
    setError(null)
    setInfo(null)
    setResending(true)
    try {
      // retryAfterSeconds: backend tra dung cooldown that su (60s, OTP_RESEND_COOLDOWN ben
      // AuthService.java) - dung gia tri nay thay vi hardcode lai RESEND_COOLDOWN_SECONDS,
      // phong truong hop backend doi gia tri ma FE khong sua kip.
      const response = await resendVerification({ email })
      setResendCooldown(response.retryAfterSeconds)
      setInfo('Đã gửi lại mã xác minh.')
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Gửi lại mã thất bại.')
    } finally {
      setResending(false)
    }
  }

  return (
    <ScreenContainer>
      <Text style={styles.title}>Xác minh email</Text>
      <Text style={styles.subtitle}>Mã xác minh đã được gửi tới {email}</Text>

      <Card tone="flat">
        <View style={styles.form}>
          <TextField
            label="Mã OTP"
            keyboardType="number-pad"
            maxLength={6}
            value={otp}
            onChangeText={(v) => { setOtp(v.replace(/\D/g, '').slice(0, 6)); setError(null) }}
            editable={!submitting}
          />

          {error ? <Text style={styles.error}>{error}</Text> : null}
          {info ? <Text style={styles.info}>{info}</Text> : null}

          <Button onPress={handleSubmit} loading={submitting} disabled={otp.length < 6}>Xác minh</Button>
          <Button onPress={handleResend} variant="ghost" loading={resending} disabled={resendCooldown > 0}>
            {resendCooldown > 0 ? `Gửi lại mã (${resendCooldown}s)` : 'Gửi lại mã'}
          </Button>
        </View>
      </Card>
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
})

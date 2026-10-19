import { useState } from 'react'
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

type Props = NativeStackScreenProps<AuthStackParamList, 'VerifyEmail'>

export function VerifyEmailScreen({ route, navigation }: Props) {
  const { email } = route.params
  const [otp, setOtp] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [info, setInfo] = useState<string | null>(null)
  const [submitting, setSubmitting] = useState(false)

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
    try {
      await resendVerification({ email })
      setInfo('Đã gửi lại mã xác minh.')
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Gửi lại mã thất bại.')
    }
  }

  return (
    <ScreenContainer>
      <Text style={styles.title}>Xác minh email</Text>
      <Text style={styles.subtitle}>Mã xác minh đã được gửi tới {email}</Text>

      <Card>
        <View style={styles.form}>
          <TextField label="Mã OTP" keyboardType="number-pad" value={otp} onChangeText={setOtp} />

          {error ? <Text style={styles.error}>{error}</Text> : null}
          {info ? <Text style={styles.info}>{info}</Text> : null}

          <Button onPress={handleSubmit} loading={submitting}>Xác minh</Button>
          <Button onPress={handleResend} variant="ghost">Gửi lại mã</Button>
        </View>
      </Card>
    </ScreenContainer>
  )
}

const styles = StyleSheet.create({
  title: {
    fontFamily: typography.fontBlack,
    fontSize: typography.h1.fontSize,
    lineHeight: typography.h1.lineHeight,
    color: colors.textTitle,
    textAlign: 'center',
  },
  subtitle: {
    fontFamily: typography.fontCore,
    fontSize: typography.body.fontSize,
    color: colors.textMuted,
    textAlign: 'center',
    marginBottom: spacing.sp4,
  },
  form: { gap: spacing.sp4 },
  error: { fontFamily: typography.fontMedium, color: colors.danger, fontSize: typography.sm.fontSize },
  info: { fontFamily: typography.fontMedium, color: colors.success, fontSize: typography.sm.fontSize },
})

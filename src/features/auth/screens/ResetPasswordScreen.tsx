import { useState } from 'react'
import { Pressable, StyleSheet, Text, View } from 'react-native'
import type { NativeStackScreenProps } from '@react-navigation/native-stack'
import { resetPassword } from '../../../api/auth'
import { ApiError } from '../../../api/client'
import type { AuthStackParamList } from '../../../app/navigation/types'
import { Button } from '../../../components/Button'
import { Card } from '../../../components/Card'
import { ScreenContainer } from '../../../components/ScreenContainer'
import { TextField } from '../../../components/TextField'
import { colors, spacing, typography } from '../../../theme/tokens'

type Props = NativeStackScreenProps<AuthStackParamList, 'ResetPassword'>

export function ResetPasswordScreen({ route, navigation }: Props) {
  const { email } = route.params
  const [otp, setOtp] = useState('')
  const [newPassword, setNewPassword] = useState('')
  const [confirmNewPassword, setConfirmNewPassword] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [submitting, setSubmitting] = useState(false)

  async function handleSubmit() {
    setError(null)
    setSubmitting(true)
    try {
      await resetPassword({ email, otp, newPassword, confirmNewPassword })
      navigation.navigate('Login')
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Đặt lại mật khẩu thất bại.')
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <ScreenContainer>
      <Text style={styles.title}>Đặt lại mật khẩu</Text>
      <Text style={styles.subtitle}>Mã xác minh đã được gửi tới {email}</Text>

      <Card>
        <View style={styles.form}>
          <TextField label="Mã OTP" keyboardType="number-pad" value={otp} onChangeText={setOtp} />
          <TextField label="Mật khẩu mới" secureTextEntry value={newPassword} onChangeText={setNewPassword} />
          <TextField
            label="Xác nhận mật khẩu mới"
            secureTextEntry
            value={confirmNewPassword}
            onChangeText={setConfirmNewPassword}
          />

          {error ? <Text style={styles.error}>{error}</Text> : null}

          <Button onPress={handleSubmit} loading={submitting}>Đặt lại mật khẩu</Button>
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
  link: {
    fontFamily: typography.fontMedium,
    color: colors.textLink,
    textAlign: 'center',
    marginTop: spacing.sp2,
  },
})

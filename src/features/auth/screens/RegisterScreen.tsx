import { useState } from 'react'
import { Pressable, StyleSheet, Text, View } from 'react-native'
import type { NativeStackScreenProps } from '@react-navigation/native-stack'
import { register } from '../../../api/auth'
import type { TokenResponse } from '../../../api/auth'
import { ApiError } from '../../../api/client'
import { sessionFromTokenResponse, useAuthStore } from '../../../stores/authStore'
import type { AuthStackParamList } from '../../../app/navigation/types'
import { Button } from '../../../components/Button'
import { Card } from '../../../components/Card'
import { ScreenContainer } from '../../../components/ScreenContainer'
import { TextField } from '../../../components/TextField'
import { colors, spacing, typography } from '../../../theme/tokens'
import { GoogleAuthButton } from '../GoogleAuthButton'

type Props = NativeStackScreenProps<AuthStackParamList, 'Register'>

export function RegisterScreen({ navigation }: Props) {
  const setSession = useAuthStore((state) => state.setSession)
  const [fullName, setFullName] = useState('')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [confirmPassword, setConfirmPassword] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [submitting, setSubmitting] = useState(false)

  async function handleSubmit() {
    setError(null)
    setSubmitting(true)
    try {
      // Dang ky luon xin ca 2 vai tro (quy uoc giong task-connect-fe) - chon vai tro dang
      // hoat dong thuc su la viec cua man hinh khac, khong phai luc dang ky.
      await register({ fullName, email, password, confirmPassword, roles: ['TASK_POSTER', 'TASKER'] })
      navigation.navigate('VerifyEmail', { email })
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Đăng ký thất bại.')
    } finally {
      setSubmitting(false)
    }
  }

  // Dang ky bang Google khac dang ky bang mat khau: tai khoan Google vao thang ACTIVE, khong
  // qua OTP - dang nhap that su ngay thay vi sang man VerifyEmail (bam theo task-connect-fe/
  // src/pages/RegisterPage.tsx handleGoogleSuccess).
  function handleGoogleSuccess(tokens: TokenResponse) {
    setError(null)
    setSession(sessionFromTokenResponse(tokens), undefined, tokens.needsPhoneVerification)
  }

  function handleGoogleError(err: unknown) {
    setError(err instanceof ApiError ? err.message : 'Đăng ký bằng Google thất bại.')
  }

  return (
    <ScreenContainer>
      <Text style={styles.title}>Đăng ký</Text>

      <Card>
        <View style={styles.form}>
          <TextField label="Họ và tên" value={fullName} onChangeText={setFullName} />
          <TextField
            label="Email"
            autoCapitalize="none"
            keyboardType="email-address"
            value={email}
            onChangeText={setEmail}
          />
          <TextField label="Mật khẩu" secureTextEntry value={password} onChangeText={setPassword} />
          <TextField label="Xác nhận mật khẩu" secureTextEntry value={confirmPassword} onChangeText={setConfirmPassword} />

          {error ? <Text style={styles.error}>{error}</Text> : null}

          <Button onPress={handleSubmit} loading={submitting}>Đăng ký</Button>
        </View>
      </Card>

      <GoogleAuthButton onSuccess={handleGoogleSuccess} onError={handleGoogleError} label="Đăng ký với Google" />

      <Pressable onPress={() => navigation.navigate('Login')}>
        <Text style={styles.link}>Đã có tài khoản? Đăng nhập</Text>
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

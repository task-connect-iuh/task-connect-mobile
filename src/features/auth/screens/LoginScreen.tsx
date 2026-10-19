import { useState } from 'react'
import { Pressable, StyleSheet, Text, View } from 'react-native'
import type { NativeStackScreenProps } from '@react-navigation/native-stack'
import { login } from '../../../api/auth'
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

type Props = NativeStackScreenProps<AuthStackParamList, 'Login'>

export function LoginScreen({ navigation }: Props) {
  const setSession = useAuthStore((state) => state.setSession)
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [submitting, setSubmitting] = useState(false)

  async function handleSubmit() {
    setError(null)
    setSubmitting(true)
    try {
      const tokens = await login({ email, password })
      setSession(sessionFromTokenResponse(tokens), undefined, tokens.needsPhoneVerification)
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Đăng nhập thất bại.')
    } finally {
      setSubmitting(false)
    }
  }

  function handleGoogleSuccess(tokens: TokenResponse) {
    setError(null)
    setSession(sessionFromTokenResponse(tokens), undefined, tokens.needsPhoneVerification)
  }

  function handleGoogleError(err: unknown) {
    setError(err instanceof ApiError ? err.message : 'Đăng nhập Google thất bại.')
  }

  return (
    <ScreenContainer>
      <Text style={styles.brand}>TaskConnect</Text>
      <Text style={styles.title}>Đăng nhập</Text>

      <Card>
        <View style={styles.form}>
          <TextField
            label="Email hoặc số điện thoại"
            autoCapitalize="none"
            keyboardType="email-address"
            value={email}
            onChangeText={setEmail}
          />
          <TextField label="Mật khẩu" secureTextEntry value={password} onChangeText={setPassword} />

          {error ? <Text style={styles.error}>{error}</Text> : null}

          <Button onPress={handleSubmit} loading={submitting}>Đăng nhập</Button>
        </View>
      </Card>

      <GoogleAuthButton onSuccess={handleGoogleSuccess} onError={handleGoogleError} />

      <Pressable onPress={() => navigation.navigate('ForgotPassword')}>
        <Text style={styles.link}>Quên mật khẩu?</Text>
      </Pressable>
      <Pressable onPress={() => navigation.navigate('Register')}>
        <Text style={styles.link}>Chưa có tài khoản? Đăng ký</Text>
      </Pressable>
    </ScreenContainer>
  )
}

const styles = StyleSheet.create({
  brand: {
    fontFamily: typography.fontBlack,
    fontSize: typography.h3.fontSize,
    color: colors.brand,
    textAlign: 'center',
  },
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

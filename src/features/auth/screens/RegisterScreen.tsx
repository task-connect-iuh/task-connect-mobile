import { useState } from 'react'
import { StyleSheet, Text, View } from 'react-native'
import { Pressable } from '../../../components/Pressable'
import type { NativeStackScreenProps } from '@react-navigation/native-stack'
import { register } from '../../../api/auth'
import type { TokenResponse } from '../../../api/auth'
import { ApiError } from '../../../api/client'
import { sessionFromTokenResponse, useAuthStore } from '../../../stores/authStore'
import { setRefreshToken } from '../../../api/secureStorage'
import type { AuthStackParamList } from '../../../app/navigation/types'
import { Button } from '../../../components/Button'
import { Card } from '../../../components/Card'
import { ScreenContainer } from '../../../components/ScreenContainer'
import { TextField } from '../../../components/TextField'
import { colors, spacing, typography } from '../../../theme/tokens'
import { GoogleAuthButton } from '../GoogleAuthButton'

// Khop dung task-connect-fe/src/pages/RegisterPage.tsx.
const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[a-z]{2,}$/i
const PASSWORD_PATTERN = /^(?=.*[a-z])(?=.*[A-Z])(?=.*\d).{8,}$/

type Props = NativeStackScreenProps<AuthStackParamList, 'Register'>

export function RegisterScreen({ navigation }: Props) {
  const setSession = useAuthStore((state) => state.setSession)
  const [fullName, setFullName] = useState('')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [confirmPassword, setConfirmPassword] = useState('')
  const [nameError, setNameError] = useState<string | null>(null)
  const [emailError, setEmailError] = useState<string | null>(null)
  const [passwordError, setPasswordError] = useState<string | null>(null)
  const [confirmError, setConfirmError] = useState<string | null>(null)
  const [formError, setFormError] = useState<string | null>(null)
  const [submitting, setSubmitting] = useState(false)

  // Khop validate() cua RegisterPage.tsx - bao loi cu the tung o thay vi de backend tra ve
  // COMMON-400-VALIDATION_FAILED chung chung.
  function validate() {
    let ok = true
    const trimmedName = fullName.trim()
    if (!trimmedName) {
      setNameError('Nhập họ và tên.')
      ok = false
    } else if (trimmedName.split(/\s+/).length < 2) {
      setNameError('Ghi đầy đủ họ và tên.')
      ok = false
    } else {
      setNameError(null)
    }

    const trimmedEmail = email.trim()
    if (!trimmedEmail) {
      setEmailError('Nhập email để nhận mã xác minh.')
      ok = false
    } else if (!EMAIL_PATTERN.test(trimmedEmail)) {
      setEmailError('Email chưa đúng định dạng.')
      ok = false
    } else {
      setEmailError(null)
    }

    if (!password) {
      setPasswordError('Tạo mật khẩu.')
      ok = false
    } else if (!PASSWORD_PATTERN.test(password)) {
      setPasswordError('Cần ít nhất 8 ký tự, có chữ hoa, chữ thường và số.')
      ok = false
    } else {
      setPasswordError(null)
    }

    if (!confirmPassword) {
      setConfirmError('Nhập lại mật khẩu.')
      ok = false
    } else if (confirmPassword !== password) {
      setConfirmError('Hai mật khẩu chưa khớp.')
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
      // Dang ky luon xin ca 2 vai tro (quy uoc giong task-connect-fe) - chon vai tro dang
      // hoat dong thuc su la viec cua man hinh khac, khong phai luc dang ky.
      await register({ fullName: fullName.trim(), email: email.trim(), password, confirmPassword, roles: ['TASK_POSTER', 'TASKER'] })
      navigation.navigate('VerifyEmail', { email: email.trim() })
    } catch (err) {
      if (err instanceof ApiError && err.code === 'AUTH-409-EMAIL_EXISTS') {
        setEmailError(err.message)
      } else {
        setFormError(err instanceof ApiError ? err.message : 'Không kết nối được máy chủ. Kiểm tra mạng rồi thử lại.')
      }
    } finally {
      setSubmitting(false)
    }
  }

  // Dang ky bang Google khac dang ky bang mat khau: tai khoan Google vao thang ACTIVE, khong
  // qua OTP - dang nhap that su ngay thay vi sang man VerifyEmail (bam theo task-connect-fe/
  // src/pages/RegisterPage.tsx handleGoogleSuccess).
  async function handleGoogleSuccess(tokens: TokenResponse) {
    setFormError(null)
    await setRefreshToken(tokens.refreshToken)
    setSession(sessionFromTokenResponse(tokens), undefined, tokens.needsPhoneVerification)
  }

  function handleGoogleError(err: unknown) {
    setFormError(err instanceof ApiError ? err.message : 'Đăng ký bằng Google thất bại.')
  }

  return (
    <ScreenContainer>
      <Text style={styles.title}>Đăng ký</Text>

      <Card tone="flat">
        <View style={styles.form}>
          <TextField
            label="Họ và tên"
            value={fullName}
            onChangeText={(v) => { setFullName(v); setNameError(null) }}
            error={nameError ?? undefined}
            editable={!submitting}
          />
          <TextField
            label="Email"
            autoCapitalize="none"
            keyboardType="email-address"
            value={email}
            onChangeText={(v) => { setEmail(v); setEmailError(null) }}
            error={emailError ?? undefined}
            editable={!submitting}
          />
          <TextField
            label="Mật khẩu"
            isPassword
            value={password}
            onChangeText={(v) => { setPassword(v); setPasswordError(null) }}
            error={passwordError ?? undefined}
            editable={!submitting}
          />
          <TextField
            label="Xác nhận mật khẩu"
            isPassword
            value={confirmPassword}
            onChangeText={(v) => { setConfirmPassword(v); setConfirmError(null) }}
            error={confirmError ?? undefined}
            editable={!submitting}
          />

          {formError ? <Text style={styles.error}>{formError}</Text> : null}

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

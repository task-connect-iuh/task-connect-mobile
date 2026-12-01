import { useEffect, useState } from 'react'
import { StyleSheet, Text, View } from 'react-native'
import { Pressable } from '../../../components/Pressable'
import type { NativeStackScreenProps } from '@react-navigation/native-stack'
import { isTwoFactorChallenge, login, resendLoginOtp, resendVerification, verifyLoginOtp } from '../../../api/auth'
import type { TokenResponse, TwoFactorChallengeResponse } from '../../../api/auth'
import { ApiError } from '../../../api/client'
import { sessionFromTokenResponse, useAuthStore } from '../../../stores/authStore'
import { toast } from '../../../stores/toastStore'
import { setRefreshToken } from '../../../api/secureStorage'
import type { AuthStackParamList } from '../../../app/navigation/types'
import { Button } from '../../../components/Button'
import { Card } from '../../../components/Card'
import { ScreenContainer } from '../../../components/ScreenContainer'
import { TextField } from '../../../components/TextField'
import { colors, spacing, typography } from '../../../theme/tokens'
import { GoogleAuthButton } from '../GoogleAuthButton'

// Khop dung task-connect-fe/src/pages/LoginPage.tsx (EMAIL_PATTERN/PHONE_PATTERN) - email
// hoac so dien thoai dang dia phuong (0xxxxxxxxx), backend tu nhan dien.
const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[a-z]{2,}$/i
const PHONE_PATTERN = /^0\d{9}$/

// Khop dung LoginPage.tsx: tu dem o form nay (KHONG doc so lan sai that tu backend - message
// AUTH-401-INVALID_CREDENTIALS luon giong nhau du email co ton tai hay khong, tranh lo thong
// tin tai khoan), chi de canh bao truoc khi cham AUTH-423-ACCOUNT_LOCKED (khoa o lan sai thu 5).
const FAILED_ATTEMPT_WARNING_THRESHOLD = 3

type Props = NativeStackScreenProps<AuthStackParamList, 'Login'>

export function LoginScreen({ navigation }: Props) {
  const setSession = useAuthStore((state) => state.setSession)
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [emailError, setEmailError] = useState<string | null>(null)
  const [passwordError, setPasswordError] = useState<string | null>(null)
  const [formError, setFormError] = useState<string | null>(null)
  const [locked, setLocked] = useState(false)
  const [failedAttempts, setFailedAttempts] = useState(0)
  const [submitting, setSubmitting] = useState(false)
  // Xac thuc hai lop qua email (V109, giong LoginPage.tsx web): dung mat khau xong backend tra thu thach thay vi token.
  const [challenge, setChallenge] = useState<TwoFactorChallengeResponse | null>(null)
  const [otp, setOtp] = useState('')
  const [otpError, setOtpError] = useState<string | null>(null)
  const [otpNotice, setOtpNotice] = useState<string | null>(null)
  const [cooldown, setCooldown] = useState(0)

  useEffect(() => {
    if (cooldown <= 0) return
    const timer = setTimeout(() => setCooldown((s) => s - 1), 1000)
    return () => clearTimeout(timer)
  }, [cooldown])

  // Khop validate() cua LoginPage.tsx - bao loi cu the ngay tai form thay vi de backend tra
  // ve COMMON-400-VALIDATION_FAILED chung chung ("Du lieu gui len khong hop le.").
  function validate() {
    const trimmed = email.trim()
    let ok = true
    if (!trimmed) {
      setEmailError('Nhập email hoặc số điện thoại của bạn.')
      ok = false
    } else if (!EMAIL_PATTERN.test(trimmed) && !PHONE_PATTERN.test(trimmed)) {
      setEmailError('Email hoặc số điện thoại chưa đúng định dạng.')
      ok = false
    } else {
      setEmailError(null)
    }
    if (!password) {
      setPasswordError('Nhập mật khẩu.')
      ok = false
    } else {
      setPasswordError(null)
    }
    return ok
  }

  async function handleSubmit() {
    setFormError(null)
    setLocked(false)
    if (!validate()) return

    setSubmitting(true)
    try {
      const result = await login({ email: email.trim(), password })
      if (isTwoFactorChallenge(result)) {
        setChallenge(result)
        setOtp('')
        setOtpError(null)
        setOtpNotice(null)
        setCooldown(result.resendCooldownSeconds)
        return
      }
      const tokens = result
      await setRefreshToken(tokens.refreshToken)
      setSession(sessionFromTokenResponse(tokens), undefined, tokens.needsPhoneVerification)
      toast.success('Đăng nhập thành công.')
    } catch (err) {
      await handleLoginError(err)
    } finally {
      setSubmitting(false)
    }
  }

  // Khop handleSubmit() cua LoginPage.tsx: AUTH-423-ACCOUNT_LOCKED rieng, AUTH-403-EMAIL_NOT_VERIFIED
  // tu gui lai OTP roi dua sang man VerifyEmail (khong con token nao de set session o day).
  async function handleLoginError(err: unknown) {
    if (err instanceof ApiError && err.code === 'AUTH-423-ACCOUNT_LOCKED') {
      setLocked(true)
      return
    }
    if (err instanceof ApiError && err.code === 'AUTH-403-EMAIL_NOT_VERIFIED') {
      try {
        await resendVerification({ email: email.trim() })
      } catch {
        // Bo qua loi gui lai o day - man VerifyEmail van co nut "Gui lai ma" neu can dung lai.
      }
      navigation.navigate('VerifyEmail', {
        email: email.trim(),
        entryNotice: 'Tài khoản của bạn chưa xác thực email. Chúng tôi vừa gửi mã xác minh mới đến email này.',
      })
      return
    }
    setFormError(err instanceof ApiError ? err.message : 'Không kết nối được máy chủ. Kiểm tra mạng rồi thử lại.')
    if (err instanceof ApiError && err.code === 'AUTH-401-INVALID_CREDENTIALS') {
      setFailedAttempts((count) => count + 1)
    }
  }

  async function handleGoogleSuccess(tokens: TokenResponse) {
    setFormError(null)
    setLocked(false)
    await setRefreshToken(tokens.refreshToken)
    setSession(sessionFromTokenResponse(tokens), undefined, tokens.needsPhoneVerification)
    toast.success('Đăng nhập thành công.')
  }

  function handleGoogleError(err: unknown) {
    // Tai khoan Google luon ACTIVE ngay khi co token thanh cong nen khong co nhanh
    // EMAIL_NOT_VERIFIED o day, giong het web.
    if (err instanceof ApiError && err.code === 'AUTH-423-ACCOUNT_LOCKED') {
      setLocked(true)
      return
    }
    setFormError(err instanceof ApiError ? err.message : 'Đăng nhập Google thất bại.')
  }

  // Thu thach het hieu luc hoan toan (het han / sai qua 5 lan) - quay lai form mat khau kem ly do.
  function restartLogin(message?: string) {
    setChallenge(null)
    setPassword('')
    setFormError(message ?? null)
  }

  /** Buoc 2: gui OTP email, thanh cong thi luu refresh token + set session nhu dang nhap thuong. */
  async function handleVerifyOtp() {
    if (!challenge) return
    if (!/^\d{6}$/.test(otp)) {
      setOtpError('Mã xác minh gồm 6 chữ số.')
      return
    }
    setOtpError(null)
    setSubmitting(true)
    try {
      const tokens = await verifyLoginOtp(challenge.challengeToken, otp)
      await setRefreshToken(tokens.refreshToken)
      setSession(sessionFromTokenResponse(tokens), undefined, tokens.needsPhoneVerification)
      toast.success('Đăng nhập thành công.')
    } catch (err) {
      if (err instanceof ApiError && (err.code === 'AUTH-401-INVALID_LOGIN_CHALLENGE' || err.code === 'AUTH-429-TOO_MANY_LOGIN_OTP_ATTEMPTS')) {
        restartLogin(err.message)
      } else {
        setOtpError(err instanceof ApiError ? err.message : 'Không kết nối được máy chủ. Kiểm tra mạng rồi thử lại.')
      }
    } finally {
      setSubmitting(false)
    }
  }

  /** Gui lai OTP - khoa nut 60s, backend cung tu bo qua neu goi som. */
  async function handleResendOtp() {
    if (!challenge) return
    setOtpError(null)
    setSubmitting(true)
    try {
      const next = await resendLoginOtp(challenge.challengeToken)
      setCooldown(next.resendCooldownSeconds)
      setOtpNotice(`Đã gửi mã mới tới ${next.maskedEmail}.`)
    } catch (err) {
      if (err instanceof ApiError && err.code === 'AUTH-401-INVALID_LOGIN_CHALLENGE') restartLogin(err.message)
      else setOtpError(err instanceof ApiError ? err.message : 'Không gửi lại được mã. Thử lại sau.')
    } finally {
      setSubmitting(false)
    }
  }

  if (challenge) {
    return (
      <ScreenContainer>
        <Text style={styles.title}>Xác thực hai lớp</Text>
        <Text style={styles.subtitle}>
          Chúng tôi vừa gửi mã 6 số tới <Text style={styles.strong}>{challenge.maskedEmail}</Text>. Mã có hiệu lực {Math.round(challenge.expiresInSeconds / 60)} phút.
        </Text>
        <Card tone="flat">
          <View style={styles.form}>
            <TextField
              label="Mã xác minh"
              keyboardType="number-pad"
              maxLength={6}
              autoFocus
              placeholder="• • • • • •"
              value={otp}
              onChangeText={(v) => { setOtp(v.replace(/\D/g, '').slice(0, 6)); setOtpError(null) }}
              error={otpError ?? undefined}
              editable={!submitting}
            />
            {otpNotice && !otpError ? <Text style={styles.notice}>{otpNotice}</Text> : null}
            <Text style={styles.hint}>Không thấy email? Kiểm tra thư mục Spam/Quảng cáo.</Text>
            <Button onPress={() => void handleVerifyOtp()} loading={submitting} disabled={otp.length !== 6}>Xác nhận và đăng nhập</Button>
            <Button variant="ghost" onPress={() => void handleResendOtp()} disabled={submitting || cooldown > 0}>
              {cooldown > 0 ? `Gửi lại mã sau ${cooldown}s` : 'Gửi lại mã'}
            </Button>
          </View>
        </Card>
        <Pressable onPress={() => restartLogin()}>
          <Text style={styles.link}>Quay lại đăng nhập</Text>
        </Pressable>
      </ScreenContainer>
    )
  }

  return (
    <ScreenContainer>
      <Text style={[styles.title, styles.titleCentered]}>Đăng nhập</Text>

      <Card tone="flat">
        <View style={styles.form}>
          <TextField
            label="Email hoặc số điện thoại"
            autoCapitalize="none"
            keyboardType="email-address"
            value={email}
            onChangeText={(v) => { setEmail(v); setEmailError(null); setFailedAttempts(0) }}
            error={emailError ?? undefined}
            editable={!locked && !submitting}
          />
          <TextField
            label="Mật khẩu"
            isPassword
            value={password}
            onChangeText={(v) => { setPassword(v); setPasswordError(null) }}
            error={passwordError ?? undefined}
            editable={!locked && !submitting}
          />

          {locked ? (
            <Text style={styles.error}>
              Tài khoản tạm khoá 15 phút do sai mật khẩu quá nhiều lần. Đặt lại mật khẩu bằng mã gửi qua email để vào lại ngay.
            </Text>
          ) : formError ? (
            <Text style={styles.error}>{formError}</Text>
          ) : null}

          {!locked && formError && failedAttempts >= FAILED_ATTEMPT_WARNING_THRESHOLD ? (
            <Text style={styles.warning}>
              Bạn đã nhập sai nhiều lần liên tiếp. Nếu tiếp tục sai, tài khoản sẽ bị tạm khoá 15 phút sau lần sai thứ 5.
            </Text>
          ) : null}

          <Button onPress={handleSubmit} loading={submitting} disabled={locked}>Đăng nhập</Button>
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
  title: {
    fontFamily: typography.fontBold,
    fontSize: typography.h1.fontSize, letterSpacing: typography.h1.letterSpacing,
    lineHeight: typography.h1.lineHeight,
    color: colors.textTitle,
    marginBottom: spacing.sp2,
  },
  // Giong title cua RegisterScreen: can giua + cach form sp4.
  titleCentered: { textAlign: 'center', marginBottom: spacing.sp4 },
  form: { gap: spacing.sp4 },
  subtitle: { fontFamily: typography.fontCore, fontSize: typography.body.fontSize, lineHeight: typography.body.lineHeight, color: colors.textMuted, marginBottom: spacing.sp4 },
  strong: { fontFamily: typography.fontBold, color: colors.textBody },
  hint: { fontFamily: typography.fontCore, fontSize: typography.xs.fontSize, lineHeight: typography.xs.lineHeight, color: colors.textFaint },
  notice: { fontFamily: typography.fontMedium, fontSize: typography.sm.fontSize, lineHeight: typography.sm.lineHeight, color: colors.success },
  error: { fontFamily: typography.fontMedium, color: colors.danger, fontSize: typography.sm.fontSize, lineHeight: typography.sm.lineHeight },
  warning: { fontFamily: typography.fontMedium, color: colors.amber700, fontSize: typography.sm.fontSize, lineHeight: typography.sm.lineHeight },
  link: {
    fontFamily: typography.fontMedium,
    color: colors.textLink,
    textAlign: 'center',
    marginTop: spacing.sp2,
  },
})

import type { ReactNode } from 'react'
import { useEffect, useRef, useState } from 'react'
import { StyleSheet, Text, View } from 'react-native'
import { Pressable } from '../../components/Pressable'
import { getAuth, signInWithPhoneNumber } from '@react-native-firebase/auth'
import type { ConfirmationResult } from '@react-native-firebase/auth'
import { checkPhoneAvailable } from '../../api/auth'
import { ApiError } from '../../api/client'
import { Button } from '../../components/Button'
import { TextField } from '../../components/TextField'
import { colors, spacing, typography } from '../../theme/tokens'

const PHONE_PATTERN = /^0\d{9}$/
const RESEND_COOLDOWN_SECONDS = 60

/** Quy doi so dang dia phuong (0xxxxxxxxx) sang E.164 (+84xxxxxxxxx) - dang Firebase Auth yeu cau. */
function toE164(localPhone: string) {
  return `+84${localPhone.slice(1)}`
}

const FIREBASE_ERROR_MESSAGES: Record<string, string> = {
  'auth/invalid-phone-number': 'Số điện thoại không hợp lệ.',
  'auth/too-many-requests': 'Bạn thao tác quá nhanh, vui lòng thử lại sau.',
  'auth/invalid-verification-code': 'Mã xác minh không đúng.',
  'auth/code-expired': 'Mã xác minh đã hết hạn, gửi lại mã mới.',
}

/** Anh xa loi thanh thong bao tieng Viet, uu tien ApiError (loi tu backend) roi den ma loi
 *  cua @react-native-firebase/auth - cung cach anh xa voi web (PhoneVerificationFlow.tsx). */
function phoneErrorMessage(error: unknown): string {
  if (error instanceof ApiError) return error.message
  const code = (error as { code?: string } | null)?.code
  if (code && FIREBASE_ERROR_MESSAGES[code]) return FIREBASE_ERROR_MESSAGES[code]
  return 'Không xác minh được số điện thoại. Kiểm tra mạng rồi thử lại.'
}

type Step = 'phone' | 'otp'

interface PhoneVerificationFlowProps {
  initialPhone?: string
  /** Goi sau khi Firebase xac nhan OTP thanh cong, kem so dien thoai (dang dia phuong) va ID
   *  token vua lay duoc - component nay KHONG tu goi API backend, de noi dung (man gate hay
   *  dialog doi so) tu quyet dinh buoc tiep theo, giong het PhoneVerificationFlow.tsx cua web. */
  onVerified: (phoneLocal: string, firebaseIdToken: string) => void | Promise<void>
  /** Nut phu tuy chon hien cung hang voi nut submit cua tung buoc. */
  secondaryAction?: ReactNode
  /** Khi true, khoa initialPhone - an o nhap so, chi con nut "Gui ma xac minh" gui thang toi
   *  so do. Dung cho buoc xac minh lai so HIEN TAI truoc khi cho doi sang so moi (xem
   *  PhoneChangeDialog.tsx). Bat buoc kem initialPhone khi dung co nay. */
  lockPhone?: boolean
}

/**
 * Luong xac minh so dien thoai qua @react-native-firebase/auth (native SDK, dung tinh nang
 * "Phone numbers for testing" cua Firebase de demo, khong gui SMS that) - tach ra tu
 * PhoneVerificationScreen.tsx de dung lai duoc cho PhoneChangeDialog.tsx (man Ho so), bam dung
 * hop dong cua task-connect-fe/src/features/auth/PhoneVerificationFlow.tsx. Khac ban web: dung
 * SDK native nen khong can RecaptchaVerifier (web can vi firebase JS SDK chay tren DOM).
 */
export function PhoneVerificationFlow({ initialPhone, onVerified, secondaryAction, lockPhone }: PhoneVerificationFlowProps) {
  const [step, setStep] = useState<Step>('phone')
  const [phone, setPhone] = useState(initialPhone ?? '')
  const [phoneError, setPhoneError] = useState('')
  const [otp, setOtp] = useState('')
  const [otpError, setOtpError] = useState('')
  const [busy, setBusy] = useState(false)
  const [resendCountdown, setResendCountdown] = useState(0)
  const confirmationRef = useRef<ConfirmationResult | null>(null)

  useEffect(() => {
    if (step !== 'otp') return
    const timer = setInterval(() => setResendCountdown((s) => (s > 0 ? s - 1 : 0)), 1000)
    return () => clearInterval(timer)
  }, [step])

  async function handleSendCode() {
    const trimmed = phone.trim()
    if (!PHONE_PATTERN.test(trimmed)) {
      setPhoneError('Gồm 10 chữ số, bắt đầu bằng 0.')
      return
    }
    setPhoneError('')
    setOtp('')
    setOtpError('')
    setBusy(true)
    try {
      // Bo qua check trung o che do lockPhone: dang xac minh lai chinh so HIEN TAI cua minh.
      if (!lockPhone) {
        await checkPhoneAvailable(trimmed)
      }
      confirmationRef.current = await signInWithPhoneNumber(getAuth(), toE164(trimmed))
      setStep('otp')
      setResendCountdown(RESEND_COOLDOWN_SECONDS)
    } catch (err) {
      setPhoneError(phoneErrorMessage(err))
    } finally {
      setBusy(false)
    }
  }

  async function handleConfirmCode() {
    if (!/^\d{6}$/.test(otp)) {
      setOtpError('Nhập đủ 6 chữ số.')
      return
    }
    if (!confirmationRef.current) return
    setOtpError('')
    setBusy(true)
    try {
      const credential = await confirmationRef.current.confirm(otp)
      if (!credential) throw new Error('missing credential')
      const idToken = await credential.user.getIdToken()
      await onVerified(phone.trim(), idToken)
    } catch (err) {
      setOtpError(phoneErrorMessage(err))
    } finally {
      setBusy(false)
    }
  }

  return (
    <View style={styles.form}>
      {step === 'phone' && (
        lockPhone
          ? (
              <>
                <Text style={styles.info}>
                  Chúng tôi sẽ gửi mã xác minh đến số điện thoại hiện tại của bạn ({phone}) để xác nhận chính bạn là người yêu cầu đổi số.
                </Text>
                {phoneError ? <Text style={styles.error}>{phoneError}</Text> : null}
                <View style={styles.actionsRow}>
                  {secondaryAction}
                  <Button onPress={() => void handleSendCode()} loading={busy}>Gửi mã xác minh</Button>
                </View>
              </>
            )
          : (
              <>
                <TextField
                  label="Số điện thoại"
                  placeholder="0901234567"
                  keyboardType="phone-pad"
                  value={phone}
                  onChangeText={(v) => { setPhone(v); setPhoneError('') }}
                  editable={!busy}
                  error={phoneError}
                />
                <View style={styles.actionsRow}>
                  {secondaryAction}
                  <Button onPress={() => void handleSendCode()} loading={busy}>Gửi mã xác minh</Button>
                </View>
              </>
            )
      )}

      {step === 'otp' && (
        <>
          <Text style={styles.info}>Chúng tôi đã gửi mã xác minh đến {phone.trim()}.</Text>
          <TextField
            label="Mã xác minh"
            placeholder="000000"
            keyboardType="number-pad"
            maxLength={6}
            value={otp}
            onChangeText={(v) => { setOtp(v.replace(/\D/g, '').slice(0, 6)); setOtpError('') }}
            editable={!busy}
            error={otpError}
          />
          <View style={styles.actionsRow}>
            {secondaryAction}
            <Button onPress={() => void handleConfirmCode()} loading={busy} disabled={otp.length < 6}>Xác nhận</Button>
          </View>
          {resendCountdown > 0
            ? <Text style={styles.info}>Gửi lại mã sau {resendCountdown}s.</Text>
            : <Pressable onPress={() => void handleSendCode()} disabled={busy}><Text style={styles.link}>Gửi lại mã</Text></Pressable>}
          {!lockPhone && (
            <Pressable onPress={() => { setStep('phone'); setOtp(''); setOtpError('') }} disabled={busy}>
              <Text style={styles.link}>Sửa lại số điện thoại</Text>
            </Pressable>
          )}
        </>
      )}
    </View>
  )
}

const styles = StyleSheet.create({
  form: { gap: spacing.sp4 },
  actionsRow: { flexDirection: 'row', justifyContent: 'flex-end', alignItems: 'center', gap: spacing.sp3 },
  error: { fontFamily: typography.fontMedium, color: colors.danger, fontSize: typography.sm.fontSize, lineHeight: typography.sm.lineHeight },
  info: { fontFamily: typography.fontCore, color: colors.textMuted, fontSize: typography.sm.fontSize, lineHeight: typography.sm.lineHeight },
  link: { fontFamily: typography.fontMedium, color: colors.textLink, textAlign: 'center' },
})

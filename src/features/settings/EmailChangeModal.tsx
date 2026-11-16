import { useEffect, useState } from 'react'
import { Modal, ScrollView, StyleSheet, Text, View } from 'react-native'
import { confirmEmailChange, requestEmailChange, requestNewEmailForChange, verifyOldEmailForChange } from '../../api/auth'
import { ApiError } from '../../api/client'
import { Alert } from '../../components/Alert'
import { Button } from '../../components/Button'
import { KeyboardSafeView } from '../../components/KeyboardSafeView'
import { TextField } from '../../components/TextField'
import { colors, radius, spacing, typography } from '../../theme/tokens'

type Step = 'intro' | 'verify-old' | 'new-email' | 'verify-new' | 'success'

// Cung 60s voi web EmailChangeDialog.tsx - khop OTP_RESEND_COOLDOWN phia backend (AuthService.requestEmailChange()).
const RESEND_COOLDOWN_SECONDS = 60

/** Ma loi bao token doi email da het hieu luc hoan toan (het han/sai qua nhieu lan) - phai gui lai tu buoc 1. */
const RESTART_REQUIRED_CODES = new Set([
  'AUTH-404-EMAIL_CHANGE_NOT_REQUESTED',
  'AUTH-429-TOO_MANY_EMAIL_CHANGE_OTP_ATTEMPTS',
])

interface EmailChangeModalProps {
  visible: boolean
  currentEmail: string
  onClose: () => void
  /** Goi sau khi doi email thanh cong, kem email moi - SecuritySection tu cap nhat lai state hien thi. */
  onChanged: (newEmail: string) => void
}

/**
 * Modal doi email (mobile, port tu task-connect-fe/src/components/EmailChangeDialog.tsx, 2026-11-11) - cung luong 4 buoc:
 * (1) nguoi dung tu bam gui OTP toi email HIEN TAI (khong tu gui khi mo modal), (2) nhap OTP do, (3) nhap email MOI -
 * backend gui OTP rieng toi dia chi do, (4) nhap OTP email moi thi moi doi that su. Backend tu gui thong bao toi ca 2 email.
 */
export function EmailChangeModal({ visible, currentEmail, onClose, onChanged }: EmailChangeModalProps) {
  const [step, setStep] = useState<Step>('intro')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [oldOtp, setOldOtp] = useState('')
  const [oldCooldown, setOldCooldown] = useState(0)
  const [newEmail, setNewEmail] = useState('')
  const [newEmailError, setNewEmailError] = useState('')
  const [newOtp, setNewOtp] = useState('')
  const [newCooldown, setNewCooldown] = useState(0)

  useEffect(() => {
    if (oldCooldown === 0) return
    const timer = setTimeout(() => setOldCooldown((s) => s - 1), 1000)
    return () => clearTimeout(timer)
  }, [oldCooldown])

  useEffect(() => {
    if (newCooldown === 0) return
    const timer = setTimeout(() => setNewCooldown((s) => s - 1), 1000)
    return () => clearTimeout(timer)
  }, [newCooldown])

  // Moi lan mo lai modal bat dau tu buoc 1 (web unmount dialog khi dong nen tu reset, RN Modal thi giu state).
  useEffect(() => {
    if (!visible) return
    setStep('intro')
    setBusy(false)
    setError('')
    setOldOtp('')
    setOldCooldown(0)
    setNewEmail('')
    setNewEmailError('')
    setNewOtp('')
    setNewCooldown(0)
  }, [visible])

  /** Token doi email het hieu luc - quay ve buoc 1 kem thong bao loi. */
  function restart(message: string) {
    setError(message)
    setStep('intro')
    setOldCooldown(0)
    setNewCooldown(0)
  }

  async function handleSendOld() {
    setError('')
    setBusy(true)
    try {
      await requestEmailChange()
      setStep('verify-old')
      setOldCooldown(RESEND_COOLDOWN_SECONDS)
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Không gửi được mã xác minh. Kiểm tra mạng rồi thử lại.')
    } finally {
      setBusy(false)
    }
  }

  async function handleVerifyOld() {
    if (!/^\d{6}$/.test(oldOtp)) {
      setError('Nhập đủ 6 chữ số.')
      return
    }
    setError('')
    setBusy(true)
    try {
      await verifyOldEmailForChange(oldOtp)
      setStep('new-email')
    } catch (err) {
      if (err instanceof ApiError && RESTART_REQUIRED_CODES.has(err.code ?? '')) restart(err.message)
      else setError(err instanceof ApiError ? err.message : 'Không xác minh được. Kiểm tra mạng rồi thử lại.')
    } finally {
      setBusy(false)
    }
  }

  async function handleSendNew() {
    if (!newEmail.trim()) {
      setNewEmailError('Nhập email mới.')
      return
    }
    setNewEmailError('')
    setError('')
    setBusy(true)
    try {
      await requestNewEmailForChange(newEmail.trim())
      setStep('verify-new')
      setNewCooldown(RESEND_COOLDOWN_SECONDS)
    } catch (err) {
      if (err instanceof ApiError && RESTART_REQUIRED_CODES.has(err.code ?? '')) restart(err.message)
      else setNewEmailError(err instanceof ApiError ? err.message : 'Không gửi được mã xác minh. Kiểm tra mạng rồi thử lại.')
    } finally {
      setBusy(false)
    }
  }

  async function handleConfirmNew() {
    if (!/^\d{6}$/.test(newOtp)) {
      setError('Nhập đủ 6 chữ số.')
      return
    }
    setError('')
    setBusy(true)
    try {
      await confirmEmailChange(newOtp)
      setStep('success')
      onChanged(newEmail.trim())
    } catch (err) {
      if (err instanceof ApiError && RESTART_REQUIRED_CODES.has(err.code ?? '')) restart(err.message)
      else setError(err instanceof ApiError ? err.message : 'Không xác minh được. Kiểm tra mạng rồi thử lại.')
    } finally {
      setBusy(false)
    }
  }

  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={() => !busy && onClose()}>
      <KeyboardSafeView>
        <View style={styles.overlay}>
          <View style={styles.modal}>
            <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
              <View>
                <Text style={styles.title}>Đổi email</Text>
                {step !== 'success'
                  ? <Text style={styles.subtitle}>Xác minh email hiện tại và email mới trước khi đổi.</Text>
                  : null}
              </View>

              {error ? <Alert tone="danger" title="Có lỗi xảy ra">{error}</Alert> : null}

              {step === 'intro' && (
                <>
                  <Text style={styles.body}>
                    Chúng tôi sẽ gửi mã xác minh đến email hiện tại (<Text style={styles.strong}>{currentEmail}</Text>) để xác nhận chính bạn là người yêu cầu.
                  </Text>
                  <Button loading={busy} onPress={() => void handleSendOld()}>Gửi mã xác minh</Button>
                </>
              )}

              {step === 'verify-old' && (
                <>
                  <Text style={styles.body}>
                    Đã gửi mã đến <Text style={styles.strong}>{currentEmail}</Text>. Nhập mã đó để tiếp tục.
                  </Text>
                  <TextField
                    label="Mã xác minh"
                    keyboardType="number-pad"
                    textContentType="oneTimeCode"
                    autoComplete="one-time-code"
                    maxLength={6}
                    placeholder="000000"
                    value={oldOtp}
                    onChangeText={(v) => setOldOtp(v.replace(/\D/g, '').slice(0, 6))}
                    editable={!busy}
                  />
                  <Button loading={busy} disabled={oldOtp.length < 6} onPress={() => void handleVerifyOld()}>Xác nhận</Button>
                  <Button variant="ghost" disabled={busy || oldCooldown > 0} onPress={() => void handleSendOld()}>
                    {oldCooldown > 0 ? `Gửi lại mã (${oldCooldown}s)` : 'Gửi lại mã'}
                  </Button>
                </>
              )}

              {step === 'new-email' && (
                <>
                  <Text style={styles.body}>Đã xác minh email hiện tại. Nhập email mới bạn muốn đổi sang.</Text>
                  <TextField
                    label="Email mới"
                    keyboardType="email-address"
                    autoCapitalize="none"
                    autoCorrect={false}
                    autoComplete="email"
                    value={newEmail}
                    onChangeText={(v) => { setNewEmail(v); setNewEmailError('') }}
                    error={newEmailError || undefined}
                    editable={!busy}
                  />
                  <Button loading={busy} onPress={() => void handleSendNew()}>Gửi mã xác minh</Button>
                </>
              )}

              {step === 'verify-new' && (
                <>
                  <Text style={styles.body}>
                    Đã gửi mã đến <Text style={styles.strong}>{newEmail.trim()}</Text>. Nhập mã đó để hoàn tất đổi email.
                  </Text>
                  <TextField
                    label="Mã xác minh"
                    keyboardType="number-pad"
                    textContentType="oneTimeCode"
                    autoComplete="one-time-code"
                    maxLength={6}
                    placeholder="000000"
                    value={newOtp}
                    onChangeText={(v) => setNewOtp(v.replace(/\D/g, '').slice(0, 6))}
                    editable={!busy}
                  />
                  <Button loading={busy} disabled={newOtp.length < 6} onPress={() => void handleConfirmNew()}>Xác nhận đổi email</Button>
                  <Button variant="ghost" disabled={busy || newCooldown > 0} onPress={() => void handleSendNew()}>
                    {newCooldown > 0 ? `Gửi lại mã (${newCooldown}s)` : 'Gửi lại mã'}
                  </Button>
                </>
              )}

              {step === 'success' && (
                <>
                  <Alert tone="success" title="Đổi email thành công">
                    Email của bạn đã được đổi sang {newEmail.trim()}. Chúng tôi đã gửi thông báo đến cả email cũ và email mới.
                  </Alert>
                  <Button onPress={onClose}>Đóng</Button>
                </>
              )}

              {step !== 'success'
                ? <Button variant="ghost" disabled={busy} onPress={onClose}>Huỷ</Button>
                : null}
            </ScrollView>
          </View>
        </View>
      </KeyboardSafeView>
    </Modal>
  )
}

const styles = StyleSheet.create({
  overlay: { flex: 1, backgroundColor: 'rgba(0,0,0,0.5)', justifyContent: 'center', padding: spacing.gutterMobile },
  modal: { backgroundColor: colors.surfaceCard, borderRadius: radius.lg, maxHeight: '90%' },
  content: { padding: spacing.sp5, gap: spacing.sp3 },
  title: { fontFamily: typography.fontBold, fontSize: typography.bodyLg.fontSize, lineHeight: typography.bodyLg.lineHeight, color: colors.textTitle },
  subtitle: { fontFamily: typography.fontCore, fontSize: typography.xs.fontSize, lineHeight: typography.xs.lineHeight, color: colors.textMuted, marginTop: 2 },
  body: { fontFamily: typography.fontCore, fontSize: typography.sm.fontSize, lineHeight: typography.sm.lineHeight, color: colors.textBody },
  strong: { fontFamily: typography.fontSemibold, color: colors.textTitle },
})

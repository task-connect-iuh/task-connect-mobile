import { useState } from 'react'
import { Modal, StyleSheet, Text, View } from 'react-native'
import { Pressable } from '../../components/Pressable'
import { updatePhone } from '../../api/auth'
import { Alert } from '../../components/Alert'
import { Button } from '../../components/Button'
import { Card } from '../../components/Card'
import { colors, spacing, typography } from '../../theme/tokens'
import { PhoneVerificationFlow } from '../auth/PhoneVerificationFlow'

interface PhoneChangeDialogProps {
  currentPhone: string | null
  onClose: () => void
  /** Goi sau khi doi/them so dien thoai thanh cong, kem so moi - ProfileScreen tu cap nhat lai state hien thi. */
  onChanged: (newPhone: string) => void
}

type Step = 'verify-old' | 'enter-new' | 'success'

/**
 * Modal them/doi so dien thoai trong Ho so - bat buoc xac minh qua Firebase Phone Auth
 * (PhoneVerificationFlow) truoc khi luu, port tu task-connect-fe/src/components/PhoneChangeDialog.tsx.
 * Khi DOI so (currentPhone khac null), them buoc "verify-old" bat buoc xac minh lai chinh so
 * HIEN TAI (lockPhone) truoc khi cho nhap so MOI - day KHONG chi la rao UI: backend
 * AuthService.updatePhone() bat buoc kem oldFirebaseIdToken tuong ung va tu choi neu thieu/sai
 * (AUTH-409-OLD_PHONE_NOT_VERIFIED). Neu la lan dau them so (currentPhone null) thi bo qua
 * buoc nay, vao thang "enter-new".
 */
export function PhoneChangeDialog({ currentPhone, onClose, onChanged }: PhoneChangeDialogProps) {
  const [step, setStep] = useState<Step>(currentPhone ? 'verify-old' : 'enter-new')
  const [oldIdToken, setOldIdToken] = useState('')
  const [savedPhone, setSavedPhone] = useState('')

  function handleOldVerified(_phoneLocal: string, firebaseIdToken: string) {
    setOldIdToken(firebaseIdToken)
    setStep('enter-new')
  }

  async function handleNewVerified(phoneLocal: string, firebaseIdToken: string) {
    await updatePhone(phoneLocal, firebaseIdToken, currentPhone ? oldIdToken : undefined)
    setSavedPhone(phoneLocal)
    setStep('success')
    onChanged(phoneLocal)
  }

  return (
    <Modal visible transparent animationType="fade" onRequestClose={onClose}>
      <View style={styles.backdrop}>
        <Card>
          <View style={styles.header}>
            <Text style={styles.title}>{currentPhone ? 'Đổi số điện thoại' : 'Xác minh số điện thoại'}</Text>
            <Pressable onPress={onClose} hitSlop={8}><Text style={styles.close}>Đóng</Text></Pressable>
          </View>
          {step !== 'success' && (
            <Text style={styles.subtitle}>
              {step === 'verify-old'
                ? 'Xác minh quyền sở hữu số điện thoại hiện tại trước khi đổi sang số mới.'
                : 'Nhận mã xác minh qua SMS để chứng minh bạn sở hữu số điện thoại này.'}
            </Text>
          )}

          <View style={styles.body}>
            {step === 'verify-old' && currentPhone && (
              <PhoneVerificationFlow initialPhone={currentPhone} lockPhone onVerified={handleOldVerified} />
            )}
            {step === 'enter-new' && <PhoneVerificationFlow onVerified={handleNewVerified} />}
            {step === 'success' && (
              <>
                <Alert tone="success" title="Xác minh thành công">
                  Số điện thoại của bạn đã được đổi sang {savedPhone} và xác minh thành công.
                </Alert>
                <Button onPress={onClose}>Đóng</Button>
              </>
            )}
          </View>
        </Card>
      </View>
    </Modal>
  )
}

const styles = StyleSheet.create({
  backdrop: { flex: 1, backgroundColor: 'rgba(20,32,28,0.5)', justifyContent: 'center', padding: spacing.gutterMobile },
  header: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  title: { fontFamily: typography.fontBold, fontSize: typography.h3.fontSize, lineHeight: typography.h3.lineHeight, letterSpacing: typography.h3.letterSpacing, color: colors.textTitle },
  close: { fontFamily: typography.fontMedium, color: colors.textLink },
  subtitle: { fontFamily: typography.fontCore, fontSize: typography.sm.fontSize, lineHeight: typography.sm.lineHeight, color: colors.textMuted, marginTop: spacing.sp2 },
  body: { marginTop: spacing.sp4, gap: spacing.sp4 },
})

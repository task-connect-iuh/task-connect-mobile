import { useCallback, useState } from 'react'
import { ActivityIndicator, ScrollView, StyleSheet, Text, View } from 'react-native'
import { Pressable } from '../../../components/Pressable'
import { SafeAreaView } from 'react-native-safe-area-context'
import { Feather } from '@expo/vector-icons'
import { useFocusEffect } from '@react-navigation/native'
import type { NativeStackScreenProps } from '@react-navigation/native-stack'
import { ApiError } from '../../../api/client'
import { COMMON_BANKS, linkBankAccount } from '../../../api/payment'
import { getMyLatestKyc, getMyLatestKycDetail } from '../../../api/users'
import { Alert } from '../../../components/Alert'
import { Button } from '../../../components/Button'
import { KeyboardSafeView } from '../../../components/KeyboardSafeView'
import { SelectField } from '../../../components/SelectField'
import { TextField } from '../../../components/TextField'
import { toast } from '../../../stores/toastStore'
import { colors, spacing, typography } from '../../../theme/tokens'

type Props = NativeStackScreenProps<any, 'TaskerBankLink'>

// So chu so toi thieu cua so tai khoan - khop kiem tra phia web (ThuNhapPage.tsx handleSubmitLink), backend van kiem tra lai.
const MIN_ACCOUNT_DIGITS = 6

/**
 * Man "Lien ket tai khoan nhan tien" - doi ung Dialog lien ket trong ThuNhapPage.tsx (web), tach thanh man rieng vi o
 * chon ngan hang (SelectField) da la Modal, dat trong BottomSheet se thanh Modal long Modal. Chua KYC VERIFIED thi
 * khoa form va dan sang man KYC (backend nem PAY-409-KYC_NOT_VERIFIED). Thanh cong: toast + quay ve man Thu nhap.
 */
export function TaskerBankLinkScreen({ navigation }: Props) {
  const [kycState, setKycState] = useState<'loading' | 'verified' | 'other'>('loading')
  const [kycFullName, setKycFullName] = useState<string | null>(null)
  const [bin, setBin] = useState(COMMON_BANKS[0].bin)
  const [account, setAccount] = useState('')
  const [holder, setHolder] = useState('')
  const [accountError, setAccountError] = useState('')
  const [holderError, setHolderError] = useState('')
  const [busy, setBusy] = useState(false)

  // Kiem tra lai KYC moi lan focus - Tasker co the vua di xac minh danh tinh roi quay lai man nay.
  useFocusEffect(useCallback(() => {
    let cancelled = false
    getMyLatestKyc()
      .then((k) => {
        if (cancelled) return
        if (k.status !== 'VERIFIED') { setKycState('other'); return }
        setKycState('verified')
        getMyLatestKycDetail().then((d) => { if (!cancelled) setKycFullName(d.fullNameOnId) }).catch(() => {})
      })
      .catch(() => { if (!cancelled) setKycState('other') })
    return () => { cancelled = true }
  }, []))

  /** Kiem tra 2 o roi goi API lien ket; loi ten/trung tai khoan gan vao dung o, loi khac hien toast. */
  const handleSubmit = async () => {
    const digits = account.replace(/\D/g, '')
    const nextAccountError = digits.length < MIN_ACCOUNT_DIGITS ? 'Nhập số tài khoản, chỉ gồm chữ số.' : ''
    const nextHolderError = holder.trim() ? '' : 'Nhập tên chủ tài khoản.'
    setAccountError(nextAccountError)
    setHolderError(nextHolderError)
    if (nextAccountError || nextHolderError) return

    setBusy(true)
    try {
      await linkBankAccount(bin, digits, holder.trim())
      toast.success('Liên kết tài khoản ngân hàng thành công.')
      navigation.goBack()
    } catch (error) {
      if (error instanceof ApiError && error.code === 'PAY-400-BANK_ACCOUNT_NAME_MISMATCH') {
        setHolderError('Tên chủ tài khoản không khớp với tên trên hồ sơ đã xác minh danh tính.')
      } else if (error instanceof ApiError && error.code === 'PAY-409-BANK_ACCOUNT_ALREADY_LINKED') {
        setAccountError('Tài khoản ngân hàng này đã được liên kết trước đó.')
      } else {
        toast.danger(error instanceof ApiError ? error.message : 'Liên kết thất bại, thử lại sau.')
      }
    } finally {
      setBusy(false)
    }
  }

  const locked = kycState !== 'verified'

  return (
    <SafeAreaView style={styles.container} edges={['top', 'bottom', 'left', 'right']}>
      <KeyboardSafeView>
        <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
          <View style={styles.header}>
            <Pressable onPress={() => navigation.goBack()} hitSlop={12} accessibilityLabel="Quay lại">
              <Feather name="arrow-left" size={24} color={colors.textTitle} />
            </Pressable>
            <Text style={styles.headerTitle}>Liên kết tài khoản nhận tiền</Text>
            <View style={styles.headerSpacer} />
          </View>
          <Text style={styles.subtitle}>Tiền công sẽ tự chuyển về tài khoản này khi người đăng xác nhận hoàn tất.</Text>

          {kycState === 'loading' ? <ActivityIndicator color={colors.brand} /> : null}

          {kycState === 'other' ? (
            <Alert
              tone="warning"
              title="Cần xác minh danh tính trước"
              footer={<Button variant="secondary" onPress={() => navigation.navigate('TaskerKyc')}>Đến xác minh</Button>}
            >
              Bạn cần hoàn tất xác minh danh tính (KYC) trước khi liên kết tài khoản ngân hàng.
            </Alert>
          ) : null}

          <View style={styles.field}>
            <Text style={styles.fieldLabel}>Ngân hàng</Text>
            <SelectField value={bin} onChange={setBin} disabled={locked || busy} options={COMMON_BANKS.map((b) => ({ value: b.bin, label: b.name }))} />
          </View>

          <TextField
            label="Số tài khoản"
            placeholder="Ví dụ 0071000123456"
            keyboardType="number-pad"
            value={account}
            onChangeText={(v) => { setAccount(v); setAccountError('') }}
            error={accountError || undefined}
            editable={!locked && !busy}
          />

          <View style={styles.fieldGap}>
            <TextField
              label="Tên chủ tài khoản"
              placeholder="NGUYEN VAN AN"
              autoCapitalize="characters"
              value={holder}
              onChangeText={(v) => { setHolder(v.toUpperCase()); setHolderError('') }}
              error={holderError || undefined}
              editable={!locked && !busy}
            />
            {kycFullName && !holderError ? (
              <Text style={styles.hint}>{`Phải trùng với tên trên hồ sơ đã xác minh: ${kycFullName}. Không phân biệt hoa thường hay dấu.`}</Text>
            ) : null}
          </View>

          <Button onPress={() => void handleSubmit()} loading={busy} disabled={locked || busy}>Liên kết</Button>
          <Button variant="ghost" onPress={() => navigation.goBack()} disabled={busy}>Để sau</Button>
        </ScrollView>
      </KeyboardSafeView>
    </SafeAreaView>
  )
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: colors.bgApp },
  content: { padding: spacing.gutterMobile, gap: spacing.sp4, paddingBottom: spacing.sp10 },
  header: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: spacing.sp3 },
  headerTitle: { flex: 1, textAlign: 'center', fontFamily: typography.fontBold, fontSize: typography.h3.fontSize, lineHeight: typography.h3.lineHeight, letterSpacing: typography.h3.letterSpacing, color: colors.textTitle },
  headerSpacer: { width: 24 },
  subtitle: { fontFamily: typography.fontCore, fontSize: typography.sm.fontSize, lineHeight: typography.sm.lineHeight, color: colors.textMuted, marginTop: -spacing.sp2 },
  field: { gap: spacing.sp2 },
  fieldGap: { gap: spacing.sp1 },
  fieldLabel: { fontFamily: typography.fontSemibold, fontSize: typography.sm.fontSize, lineHeight: typography.sm.lineHeight, color: colors.textBody },
  hint: { fontFamily: typography.fontCore, fontSize: typography.xs.fontSize, lineHeight: typography.xs.lineHeight, color: colors.textMuted },
})

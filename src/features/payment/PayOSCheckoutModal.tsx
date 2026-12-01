import { useRef, useState } from 'react'
import { ActivityIndicator, Linking, Modal, StyleSheet, Text, View } from 'react-native'
import { Pressable } from '../../components/Pressable'
import { SafeAreaView } from 'react-native-safe-area-context'
import { WebView } from 'react-native-webview'
import { Feather } from '@expo/vector-icons'
import { Alert } from '../../components/Alert'
import { Button } from '../../components/Button'
import { formatVnd } from '../../utils/chatFormat'
import { colors, radius, spacing, typography } from '../../theme/tokens'

/** PAID = PayOS da bao thanh toan xong, CANCELLED = nguoi dung bam huy tren PayOS, CLOSED = tu dong man hinh giua duong. */
export type PayOSCheckoutResult = 'PAID' | 'CANCELLED' | 'CLOSED'

interface Props {
  /** checkoutUrl PayOS do BE tra ve (requestEscrowCheckoutLink / topUpExtraCostEscrow / requestPlatformFeeObligationCheckoutLink). */
  url: string
  /** So tien cua phien nay - chi de hien lai o man "da thanh toan", bo qua neu khong co. */
  amount?: number | null
  /** Cau giai thich o man thanh cong, vd "Tien da duoc giu tren he thong...". */
  successNote?: string
  onClose: (result: PayOSCheckoutResult) => void
}

/**
 * Mo trang thanh toan PayOS NGAY TRONG APP (WebView) thay vi Linking.openURL ra trinh duyet ngoai.
 *
 * Ly do: returnUrl/cancelUrl cua PayOS do BE ghep tu APP_FRONTEND_BASE_URL (xem
 * PaymentFacadeImpl.holdInitial()/topUpToTarget(), mac dinh http://localhost:5173) - do la trang cua
 * BAN WEB. Khi Poster thanh toan tu dien thoai, PayOS redirect toi dia chi do va nguoi dung roi vao
 * mot trang localhost khong ton tai tren may ho (loi nguoi dung bao 2026-11-25). Khong doi duoc
 * returnUrl theo kenh goi (BE dung 1 cau hinh cho ca web va mobile), nen mobile CHAN redirect do lai
 * truoc khi no kip tai: isSettlementUrl() nhan ra moi duong dan /payment/...-return|cancel ma BE sinh
 * ra, huy dieu huong va hien ngay man "da thanh toan thanh cong + quay lai ung dung".
 *
 * KHONG tu ket luan trang thai nghiep vu tu day: ket qua PAID chi la PayOS bao thanh toan xong, con
 * tien thuc su vao he thong khi webhook ve (escrow HELD). Noi goi phai tai lai trang thai that sau
 * khi modal dong (cac man dang goi deu da co polling 5s / refresh theo AppState).
 */
export function PayOSCheckoutModal({ url, amount, successNote, onClose }: Props) {
  const [phase, setPhase] = useState<'checkout' | 'PAID' | 'CANCELLED'>('checkout')
  const [loading, setLoading] = useState(true)
  const [failed, setFailed] = useState(false)
  // onShouldStartLoadWithRequest va onNavigationStateChange co the ban cung mot URL (tuy nen tang) -
  // chi xu ly lan dau, de man ket qua khong bi set lai lien tuc.
  const settledRef = useRef(false)

  const settle = (target: string): boolean => {
    if (settledRef.current) return false
    settledRef.current = true
    setPhase(isCancelUrl(target) ? 'CANCELLED' : 'PAID')
    return true
  }

  const handleRequest = (req: { url: string }): boolean => {
    const target = req.url
    if (isSettlementUrl(target)) {
      settle(target)
      return false
    }
    // Link mo app ngan hang (intent://, scheme rieng cua tung bank) - WebView khong tai duoc, phai
    // chuyen cho he dieu hanh.
    if (!/^https?:/i.test(target) && !target.startsWith('about:')) {
      Linking.openURL(target).catch(() => {})
      return false
    }
    return true
  }

  return (
    <Modal visible animationType="slide" onRequestClose={() => onClose(phase === 'checkout' ? 'CLOSED' : phase)}>
      <SafeAreaView style={styles.container} edges={['top', 'bottom', 'left', 'right']}>
        <View style={styles.head}>
          <Pressable onPress={() => onClose(phase === 'checkout' ? 'CLOSED' : phase)} hitSlop={12}>
            <Feather name="x" size={22} color={colors.textMuted} />
          </Pressable>
          <Text style={styles.headTitle}>Thanh toán qua PayOS</Text>
          {amount != null ? <Text style={styles.headAmount}>{formatVnd(amount)}</Text> : null}
        </View>

        {phase === 'checkout' ? (
          <View style={{ flex: 1 }}>
            {failed ? (
              <View style={styles.result}>
                <Alert tone="danger" title="Không mở được trang thanh toán">
                  Kiểm tra lại kết nối mạng rồi thử lại, hoặc mở bằng trình duyệt của máy.
                </Alert>
                <Button variant="secondary" onPress={() => { void Linking.openURL(url) }}>Mở bằng trình duyệt</Button>
                <Button variant="ghost" onPress={() => onClose('CLOSED')}>Đóng</Button>
              </View>
            ) : (
              <>
                <WebView
                  source={{ uri: url }}
                  style={{ flex: 1 }}
                  onShouldStartLoadWithRequest={handleRequest}
                  onNavigationStateChange={(state) => { if (isSettlementUrl(state.url)) settle(state.url) }}
                  onLoadEnd={() => setLoading(false)}
                  onError={() => { setLoading(false); setFailed(true) }}
                  // Trang PayOS co nut mo app ngan hang/QR - can JS va lam viec nhu mot trinh duyet thuong.
                  javaScriptEnabled
                  domStorageEnabled
                  setSupportMultipleWindows={false}
                />
                {loading ? (
                  <View style={styles.loadingOverlay}>
                    <ActivityIndicator size="large" color={colors.brand} />
                    <Text style={styles.muted}>Đang mở trang thanh toán...</Text>
                  </View>
                ) : null}
              </>
            )}
          </View>
        ) : phase === 'PAID' ? (
          <View style={styles.result}>
            <View style={styles.tick}>
              <Feather name="check" size={40} color={colors.textOnBrand} />
            </View>
            <Text style={styles.resultTitle}>Đã thanh toán thành công</Text>
            {amount != null ? <Text style={styles.resultAmount}>{formatVnd(amount)}</Text> : null}
            <Text style={styles.resultNote}>
              {successNote ?? 'PayOS đã ghi nhận giao dịch. Hãy quay lại ứng dụng, trạng thái sẽ tự cập nhật trong vài giây.'}
            </Text>
            <Button onPress={() => onClose('PAID')} icon={<Feather name="arrow-left" size={16} color={colors.textOnBrand} />}>
              Quay lại ứng dụng
            </Button>
          </View>
        ) : (
          <View style={styles.result}>
            <Alert tone="warning" title="Bạn đã huỷ thanh toán">
              Giao dịch chưa được thực hiện, bạn chưa bị trừ tiền. Có thể thanh toán lại khi sẵn sàng.
            </Alert>
            <Button onPress={() => onClose('CANCELLED')}>Quay lại ứng dụng</Button>
          </View>
        )}
      </SafeAreaView>
    </Modal>
  )
}

/**
 * Nhan ra returnUrl/cancelUrl ma BE ghep cho PayOS - khop toan bo cac duong dan dang sinh ra o
 * PaymentFacadeImpl (/payment/return, /payment/cancel, /payment/topup-return, /payment/topup-cancel,
 * /payment/platform-fee-return, /payment/platform-fee-cancel) va ComplaintFacadeImpl
 * (/complaints/{id}/refund-return|refund-cancel). KHONG so khop theo host: APP_FRONTEND_BASE_URL khac
 * nhau giua may dev (localhost) va moi truong that, mobile khong biet gia tri do.
 */
function isSettlementUrl(target: string): boolean {
  return /\/payment\/(return|cancel|topup-return|topup-cancel|platform-fee-return|platform-fee-cancel)\b/.test(target)
    || /\/refund-(return|cancel)\b/.test(target)
}

/**
 * Phan biet duong dan cancelUrl voi returnUrl (xem PaymentFacadeImpl: /payment/cancel vs
 * /payment/return, /payment/topup-cancel vs /payment/topup-return, ...). KHONG duoc quet chuoi con
 * "cancel" tren toan bo URL: PayOS tu gan them query rieng vao CA URL thanh cong, trong do co tham so
 * "cancel=false" - neu chi test /cancel/i se khop nham chuoi con do va bao huy sai ngay ca khi thanh
 * toan thanh cong (loi nguoi dung bao 2026-11-26). Phai doc gia tri cua tham so, khong phai ten.
 */
function isCancelUrl(target: string): boolean {
  if (/\/(payment\/(cancel|topup-cancel|platform-fee-cancel)|refund-cancel)\b/.test(target)) return true
  if (/\/(payment\/(return|topup-return|platform-fee-return)|refund-return)\b/.test(target)) return false
  return /[?&]cancel=true\b/i.test(target) || /status=CANCELLED/i.test(target)
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: colors.bgApp },
  head: { flexDirection: 'row', alignItems: 'center', gap: spacing.sp3, padding: spacing.sp4, backgroundColor: colors.surfaceCard, borderBottomWidth: 1, borderBottomColor: colors.borderSubtle },
  headTitle: { flex: 1, fontFamily: typography.fontBold, fontSize: typography.bodyLg.fontSize, lineHeight: typography.bodyLg.lineHeight, color: colors.textTitle },
  headAmount: { fontFamily: typography.fontBold, fontSize: typography.body.fontSize, lineHeight: typography.body.lineHeight, color: colors.moneyStrong, fontVariant: ['tabular-nums'] },
  loadingOverlay: { position: 'absolute', top: 0, left: 0, right: 0, bottom: 0, alignItems: 'center', justifyContent: 'center', gap: spacing.sp3, backgroundColor: colors.bgApp },
  muted: { fontFamily: typography.fontCore, fontSize: typography.sm.fontSize, lineHeight: typography.sm.lineHeight, color: colors.textMuted },
  result: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: spacing.sp4, padding: spacing.gutterMobile },
  tick: { width: 72, height: 72, borderRadius: radius.pill, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.success },
  resultTitle: { fontFamily: typography.fontBold, fontSize: typography.h3.fontSize, lineHeight: typography.h3.lineHeight, color: colors.textTitle, textAlign: 'center' },
  resultAmount: { fontFamily: typography.fontBlack, fontSize: typography.h2.fontSize, lineHeight: typography.h2.lineHeight, color: colors.moneyStrong, fontVariant: ['tabular-nums'] },
  resultNote: { fontFamily: typography.fontCore, fontSize: typography.body.fontSize, lineHeight: typography.body.lineHeight, color: colors.textBody, textAlign: 'center' },
})

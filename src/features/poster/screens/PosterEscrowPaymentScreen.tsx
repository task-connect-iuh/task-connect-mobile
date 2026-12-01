import { useCallback, useEffect, useState } from 'react'
import { ActivityIndicator, AppState, RefreshControl, ScrollView, StyleSheet, Text, View } from 'react-native'
import { Pressable } from '../../../components/Pressable'
import { SafeAreaView } from 'react-native-safe-area-context'
import type { NativeStackScreenProps } from '@react-navigation/native-stack'
import { Feather } from '@expo/vector-icons'
import { getPosterTask } from '../../../api/poster'
import type { PosterTaskResponse } from '../../../api/poster'
import { requestEscrowCheckoutLink } from '../../../api/booking'
import type { BookingSummaryResponse } from '../../../api/booking'
import { getSystemParameters } from '../../../api/systemParameters'
import { ApiError } from '../../../api/client'
import { Alert } from '../../../components/Alert'
import { Avatar } from '../../../components/Avatar'
import { Button } from '../../../components/Button'
import { Card } from '../../../components/Card'
import { PayOSCheckoutModal } from '../../payment/PayOSCheckoutModal'
import { formatVnd } from '../../../utils/chatFormat'
import { colors, spacing, typography } from '../../../theme/tokens'

type Props = NativeStackScreenProps<any, 'PosterEscrowPayment'>

/** "12:05" - mm:ss cho dem nguoc, khong bao gio am (da clamp o leftSeconds). */
function formatCountdown(totalSeconds: number) {
  const m = Math.floor(totalSeconds / 60)
  const s = totalSeconds % 60
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`
}

/**
 * Man hinh thanh toan escrow UC11 FULL_ESCROW (port ThanhToanTamGiuPage.tsx web, bo nhanh isTopup -
 * man nay chi phuc vu lan thanh toan dau tien cua 1 booking PENDING_ESCROW). Mo tu choose() voi
 * paymentMethod FULL_ESCROW, hoac tu nut "Tiep tuc thanh toan" tren the ung vien khi Poster da chon
 * nhung chua thanh toan xong roi roi man hinh (PosterTaskDetailScreen.tsx).
 *
 * Chi doc 2 nguon: getPosterTask (ten Tasker/tieu de viec, hien it thay doi) va
 * requestEscrowCheckoutLink (idempotent - tra lai checkoutUrl + trang thai escrow THAT: status/
 * escrowExpiresAt/escrowStatus/feeBaseAmount). Khong can getExtraCostSummary vi chi phi phat sinh
 * chi phat sinh duoc SAU khi booking da CONFIRMED (xem 01-domain-glossary.md), luc do Poster da roi
 * man hinh nay roi.
 */
export function PosterEscrowPaymentScreen({ route, navigation }: Props) {
  const taskId = route.params?.taskId as string | undefined
  const applicationId = route.params?.applicationId as string | undefined

  const [task, setTask] = useState<PosterTaskResponse | null>(null)
  const [booking, setBooking] = useState<BookingSummaryResponse | null>(null)
  const [timeoutMinutes, setTimeoutMinutes] = useState<number | null>(null)
  const [loading, setLoading] = useState(true)
  const [refreshing, setRefreshing] = useState(false)
  const [error, setError] = useState('')
  const [now, setNow] = useState(() => Date.now())

  const refresh = useCallback(async () => {
    if (!taskId || !applicationId) {
      setError('Thiếu thông tin công việc hoặc ứng viên.')
      setLoading(false)
      return
    }
    try {
      const [t, b] = await Promise.all([getPosterTask(taskId), requestEscrowCheckoutLink(taskId, applicationId)])
      setTask(t)
      setBooking(b)
      setError('')
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Không tải được thông tin thanh toán.')
    } finally {
      setLoading(false)
    }
  }, [taskId, applicationId])

  useEffect(() => { void refresh() }, [refresh])
  // Tham so he thong chi doc 1 lan - chi dung de hien "Thoi han thanh toan X phut", khong anh huong dem nguoc
  // (dem nguoc doc truc tiep escrowExpiresAt tu server, khong tu tinh tu tham so nay).
  useEffect(() => { getSystemParameters().then((p) => setTimeoutMinutes(p.escrowPaymentTimeoutMinutes)).catch(() => {}) }, [])

  const isPending = booking?.status === 'PENDING_ESCROW'
  // status CANCELLED tach 2 nghia khac nhau qua escrowStatus (khop Javadoc BookingSummary.java): REFUNDED = da tra
  // tien, dang hoan lai (huy sau khi thanh toan); con lai (FAILED) = het han ma chua tung tra, khong bi tru gi.
  const isRefunded = booking?.status === 'CANCELLED' && booking.escrowStatus === 'REFUNDED'
  // Dang cho PayOS xac nhan payout hoan tien da chi xong (EscrowRefundPayoutJob doi chieu moi phut,
  // xem Javadoc refundCompletedAt) - tiep tuc poll de FE tu chuyen "dang hoan" -> "da hoan" (2026-11-26).
  const isAwaitingRefundConfirmation = isRefunded && !booking?.refundCompletedAt

  // Dang cho thanh toan: lam moi moi 5s (bat webhook PayOS doi trang thai) + lam moi ngay khi app quay lai
  // foreground (Poster mo PayOS tren trinh duyet ngoai roi quay lai, giong handlePayPlatformFee cua PostAssignmentFlow.tsx).
  useEffect(() => {
    if (!isPending && !isAwaitingRefundConfirmation) return
    const timer = setInterval(() => void refresh(), 5000)
    const sub = AppState.addEventListener('change', (state) => { if (state === 'active') void refresh() })
    return () => { clearInterval(timer); sub.remove() }
  }, [isPending, isAwaitingRefundConfirmation, refresh])

  // Dong ho dem nguoc 1s/lan trong luc dang cho - de tinh "con lai bao nhieu" tu escrowExpiresAt cua server.
  useEffect(() => {
    if (!isPending) return
    const timer = setInterval(() => setNow(Date.now()), 1000)
    return () => clearInterval(timer)
  }, [isPending])

  const handleRefresh = useCallback(async () => {
    setRefreshing(true)
    await refresh()
    setRefreshing(false)
  }, [refresh])

  // Mo PayOS trong WebView ngay trong app (khong Linking.openURL ra trinh duyet ngoai): returnUrl cua
  // BE tro ve ban web (APP_FRONTEND_BASE_URL) nen tren dien thoai se roi vao trang khong ton tai -
  // PayOSCheckoutModal chan redirect do va hien man "da thanh toan" (xem Javadoc cua modal).
  const [checkoutUrl, setCheckoutUrl] = useState<string | null>(null)
  const handlePay = () => { if (booking?.checkoutUrl) setCheckoutUrl(booking.checkoutUrl) }

  if (loading) {
    return (
      <SafeAreaView style={styles.container} edges={['top', 'bottom', 'left', 'right']}>
        <View style={styles.centerFill}>
          <ActivityIndicator size="large" color={colors.brand} />
          <Text style={styles.loadingText}>Đang tải...</Text>
        </View>
      </SafeAreaView>
    )
  }

  if (!task || !booking) {
    return (
      <SafeAreaView style={styles.container} edges={['top', 'bottom', 'left', 'right']}>
        <View style={styles.content}>
          <Alert tone="danger" title="Không tải được">{error || 'Không tìm thấy thông tin thanh toán.'}</Alert>
          <Button onPress={() => navigation.goBack()}>Quay lại</Button>
        </View>
      </SafeAreaView>
    )
  }

  const isFailed = booking.status === 'CANCELLED' && !isRefunded
  const isHeld = !isPending && !isFailed && !isRefunded

  const expiresAtMs = booking.escrowExpiresAt ? new Date(booking.escrowExpiresAt).getTime() : null
  const leftSeconds = expiresAtMs != null ? Math.max(0, Math.floor((expiresAtMs - now) / 1000)) : null
  // Dem nguoc da ve 0 nhung server chua ket luan (chua kip doi sang CANCELLED) - PaymentEscrowExpiryJob can vai giay
  // de doi soat voi PayOS truoc khi ket luan FAILED, khong duoc coi day la da het han thanh toan (co the PayOS van
  // vua giu duoc dung luc).
  const isSettling = isPending && leftSeconds === 0
  const urgent = leftSeconds != null && leftSeconds > 0 && leftSeconds <= 60

  return (
    <SafeAreaView style={styles.container} edges={['top', 'left', 'right']}>
      <ScrollView
        contentContainerStyle={styles.scrollContent}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={() => void handleRefresh()} colors={[colors.brand]} tintColor={colors.brand} />}
      >
        <Pressable onPress={() => navigation.goBack()} hitSlop={12} style={styles.backRow}>
          <Feather name="arrow-left" size={22} color={colors.textTitle} />
          <Text style={styles.backText}>Chi tiết công việc</Text>
        </Pressable>

        {error ? <Alert tone="danger" title="Không làm mới được">{error}</Alert> : null}

        {isHeld ? (
          <Card tone="money">
            <View style={styles.cardGap}>
              <View style={styles.labelRow}>
                <Feather name="lock" size={15} color={colors.moneyStrong} />
                <Text style={styles.moneyLabel}>Đã giữ trên hệ thống</Text>
              </View>
              <Text style={styles.moneyBig}>{formatVnd(booking.feeBaseAmount)}</Text>
              <Text style={styles.muted}>
                {`Đã giao việc cho ${task.taskerName ?? 'Tasker'}. Tiền được giữ an toàn trên hệ thống đến khi bạn xác nhận hoàn tất.`}
              </Text>
            </View>
          </Card>
        ) : isRefunded ? (
          <Card tone="sunken">
            <View style={styles.cardGap}>
              {booking.refundCompletedAt ? (
                <Alert tone="success" title="Đã hoàn tiền">
                  Lượt chọn này đã huỷ sau khi bạn thanh toán. Tiền đã được hoàn lại cho bạn qua PayOS.
                </Alert>
              ) : (
                <Alert tone="warning" title="Đang hoàn tiền">
                  Lượt chọn này đã huỷ sau khi bạn thanh toán. Tiền đang được hoàn lại cho bạn qua PayOS.
                </Alert>
              )}
            </View>
          </Card>
        ) : isFailed ? (
          <Card tone="sunken">
            <View style={styles.cardGap}>
              <Alert tone="danger" title="Đã hết thời hạn thanh toán">
                Bạn chưa thanh toán kịp trong thời hạn cho phép nên lượt chọn này đã huỷ. Bạn chưa bị trừ tiền nào. Bạn có thể quay lại danh sách ứng viên và chọn lại.
              </Alert>
              <Button onPress={() => navigation.goBack()}>Quay lại chọn người khác</Button>
            </View>
          </Card>
        ) : (
          <Card tone="brand">
            <View style={styles.cardGap}>
              <View style={styles.labelRow}>
                <Feather name="credit-card" size={15} color={colors.brandStrong} />
                <Text style={styles.brandLabel}>Cần bạn thanh toán</Text>
              </View>
              <Text style={styles.moneyBig}>{formatVnd(booking.feeBaseAmount)}</Text>
              <Text style={styles.muted}>
                {`Bạn đã chọn ${task.taskerName ?? 'Tasker'} này. Hoàn tất thanh toán qua PayOS để giữ tiền trên hệ thống và giao việc chính thức.`}
              </Text>

              {leftSeconds != null ? (
                <View style={styles.countdownRow}>
                  <Feather name="clock" size={16} color={urgent ? colors.danger : colors.textMuted} />
                  <Text style={[styles.countdownText, urgent && styles.countdownUrgent]}>
                    {isSettling ? 'Đang đối soát với PayOS...' : `Còn lại ${formatCountdown(leftSeconds)}`}
                  </Text>
                  {timeoutMinutes != null && !isSettling ? (
                    <Text style={styles.muted}>{`(thời hạn ${timeoutMinutes} phút)`}</Text>
                  ) : null}
                </View>
              ) : null}

              <Button onPress={handlePay} disabled={isSettling || !booking.checkoutUrl}
                icon={<Feather name="credit-card" size={16} color={colors.textOnBrand} />}>
                Thanh toán qua PayOS
              </Button>

              {isSettling ? (
                <Alert tone="warning" title="Đã hết thời hạn, đang chờ đối soát">
                  Hệ thống đang xác nhận lại với PayOS, vui lòng đợi trong giây lát rồi kéo xuống để tải lại.
                </Alert>
              ) : !booking.checkoutUrl ? (
                <Alert tone="warning" title="Chưa tạo được link thanh toán">
                  Kéo xuống để tải lại rồi thử lại.
                </Alert>
              ) : urgent ? (
                <Alert tone="danger" title="Sắp hết thời hạn thanh toán">
                  Hoàn tất thanh toán ngay, quá thời hạn lượt chọn này sẽ tự huỷ.
                </Alert>
              ) : null}

              <View style={styles.steps}>
                <Text style={styles.stepLine}>1. Bấm "Thanh toán qua PayOS" để mở trang thanh toán.</Text>
                <Text style={styles.stepLine}>2. Hoàn tất thanh toán trên PayOS (chuyển khoản, QR hoặc thẻ).</Text>
                <Text style={styles.stepLine}>3. Bấm "Quay lại ứng dụng" — trạng thái sẽ tự cập nhật trong vài giây.</Text>
              </View>
            </View>
          </Card>
        )}

        <Card>
          <View style={styles.cardGap}>
            <Text style={styles.sectionTitle}>Tasker</Text>
            <View style={styles.taskerRow}>
              <Avatar name={task.taskerName ?? 'Tasker'} size={44} />
              <View style={{ flex: 1 }}>
                <Text style={styles.taskerName} numberOfLines={1}>{task.taskerName ?? 'Tasker'}</Text>
                <Text style={styles.muted} numberOfLines={1}>{task.title}</Text>
              </View>
            </View>
          </View>
        </Card>
      </ScrollView>

      {checkoutUrl ? (
        <PayOSCheckoutModal
          url={checkoutUrl}
          amount={booking.feeBaseAmount}
          successNote="Tiền đang được giữ trên hệ thống và sẽ chuyển cho Tasker khi bạn xác nhận hoàn tất. Quay lại ứng dụng, trạng thái sẽ tự cập nhật trong vài giây."
          onClose={() => { setCheckoutUrl(null); void refresh() }}
        />
      ) : null}
    </SafeAreaView>
  )
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: colors.bgApp },
  centerFill: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: spacing.sp3 },
  loadingText: { fontFamily: typography.fontCore, fontSize: typography.body.fontSize, lineHeight: typography.body.lineHeight, color: colors.textMuted },
  content: { flex: 1, padding: spacing.gutterMobile, gap: spacing.sp4 },
  scrollContent: { padding: spacing.gutterMobile, paddingBottom: spacing.sp8, gap: spacing.sp4 },
  backRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.sp2 },
  backText: { fontFamily: typography.fontSemibold, fontSize: typography.body.fontSize, lineHeight: typography.body.lineHeight, color: colors.textTitle },
  cardGap: { gap: spacing.sp3 },
  muted: { fontFamily: typography.fontCore, fontSize: typography.sm.fontSize, lineHeight: typography.sm.lineHeight, color: colors.textMuted },
  labelRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.sp2 },
  moneyLabel: { fontFamily: typography.fontSemibold, fontSize: typography.xs.fontSize, lineHeight: typography.xs.lineHeight, color: colors.moneyStrong, textTransform: 'uppercase', letterSpacing: 0.5 },
  brandLabel: { fontFamily: typography.fontSemibold, fontSize: typography.xs.fontSize, lineHeight: typography.xs.lineHeight, color: colors.brandStrong, textTransform: 'uppercase', letterSpacing: 0.5 },
  moneyBig: { fontFamily: typography.fontBlack, fontSize: typography.h2.fontSize, lineHeight: typography.h2.lineHeight, letterSpacing: typography.h2.letterSpacing, color: colors.moneyStrong, fontVariant: ['tabular-nums'] },
  sectionTitle: { fontFamily: typography.fontBold, fontSize: typography.bodyLg.fontSize, lineHeight: typography.bodyLg.lineHeight, color: colors.textTitle },
  countdownRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.sp2, flexWrap: 'wrap' },
  countdownText: { fontFamily: typography.fontBold, fontSize: typography.body.fontSize, lineHeight: typography.body.lineHeight, color: colors.textTitle, fontVariant: ['tabular-nums'] },
  countdownUrgent: { color: colors.danger },
  steps: { gap: spacing.sp1, paddingTop: spacing.sp2 },
  stepLine: { fontFamily: typography.fontCore, fontSize: typography.sm.fontSize, lineHeight: typography.sm.lineHeight, color: colors.textBody },
  taskerRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.sp3 },
  taskerName: { fontFamily: typography.fontSemibold, fontSize: typography.body.fontSize, lineHeight: typography.body.lineHeight, color: colors.textTitle },
})

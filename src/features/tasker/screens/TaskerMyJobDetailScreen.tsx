import { useCallback, useState } from 'react'
import { ActivityIndicator, Image, RefreshControl, ScrollView, StyleSheet, Text, View } from 'react-native'
import { Pressable } from '../../../components/Pressable'
import { SafeAreaView } from 'react-native-safe-area-context'
import { useFocusEffect } from '@react-navigation/native'
import type { NotificationType } from '../../../api/notifications'
import { useNotificationRefresh } from '../../../hooks/useNotificationRefresh'
import type { NativeStackScreenProps } from '@react-navigation/native-stack'
import { Feather } from '@expo/vector-icons'
import { applyFromInquiry, getMyApplications, reconfirmApplication, withdrawApplication } from '../../../api/tasks'
import type { MyApplicationResponse } from '../../../api/tasks'
import { getSystemParameters } from '../../../api/systemParameters'
import { ApiError } from '../../../api/client'
import { Alert } from '../../../components/Alert'
import { toast } from '../../../stores/toastStore'
import { confirmAlert } from '../../../stores/confirmStore'
import { useBankLinked } from '../../../hooks/useBankLinked'
import { BankLinkNotice } from '../../../components/BankLinkNotice'
import { Avatar } from '../../../components/Avatar'
import { Badge } from '../../../components/Badge'
import { UrgentBadge } from '../../../components/UrgentBadge'
import { Button } from '../../../components/Button'
import { Card } from '../../../components/Card'
import { StickyActionBar } from '../../../components/StickyActionBar'
import { LifecycleTracker } from '../../../components/LifecycleTracker'
import { TaskInfoModal } from '../../../components/TaskInfoModal'
import { PriceNegotiationPanel } from '../components/PriceNegotiationPanel'
import { PostAssignmentActionBar, PostAssignmentBody, usePostAssignmentFlow } from '../../booking/PostAssignmentFlow'
import { AssignedPartyCard } from '../../booking/AssignedPartyCard'
import { colors, spacing, typography } from '../../../theme/tokens'
import { formatDistance } from '../../../utils/distance'
import { LOCATION_TYPE_LABELS } from '../../../utils/locationType'
import { confirmDespiteScheduleConflict } from '../../../utils/scheduleConflict'
import { isTaskOverdue } from '../../../utils/taskTiming'
import {
  applicationLifecycleStep, applicationMatchingHint, applicationStatusBadge, endedCopy, formatBudget, formatVnd,
  formatWeekdayTime, isApplicationDimmed, nextStepCopy,
} from '../applicationStatus'

type Props = NativeStackScreenProps<any, 'TaskerMyJobDetail'>

// Khop SUPPLIES_STATUS_LABELS cua web (task-connect-fe/src/utils/suppliesStatus.ts).
const SUPPLIES_LABEL = {
  FULL: 'Tôi đã có sẵn vật tư',
  PARTIAL: 'Có một phần, cần mang thêm',
  UNKNOWN: 'Chưa rõ, cần Tasker tư vấn',
}

function formatDateTime(iso: string) {
  return new Date(iso).toLocaleString('vi-VN')
}

/**
 * Chi tiet 1 don ung tuyen/viec da nhan (Tasker) - tuong ung nhanh "da ung tuyen" cua
 * TaskerJobDetailPage.tsx (AppliedJobView) tren web. Mobile 1 cot thay vi 2 cot + rail phai; the
 * so tien (rail phai) gop thanh the "Ban se nhan" trong luong chinh; "Xem chi tiet" (dialog) thanh
 * the "Thong tin cong viec" ngay trong trang. Viec da nhan (co booking) hien PostAssignmentFlow
 * (di chuyen, lam, bao xong, giai ngan, danh gia - xem features/booking) thay cho the trang thai tinh.
 */
// Loai push lam doi noi dung chi tiet don cua Tasker luc dang mo san - port REALTIME_REFRESH_TYPES cua TaskerJobDetailPage.tsx (web)
// cong them cac moc sau giao viec (nghiem thu, giai ngan, chi phi phat sinh, de xuat gia/doi lich, danh gia) - xem useNotificationRefresh.
const DETAIL_REFRESH_TYPES = new Set<NotificationType>([
  'TASK_TIME_CHANGED_NEEDS_RECONFIRM', 'TASK_APPLICATION_REJECTED', 'TASK_APPLICATION_REJECTED_AUTO',
  'TASK_APPLICATION_REJECTED_BY_ADMIN', 'TASK_ASSIGNED', 'TASK_CANCELLED', 'TASK_EXPIRED', 'TASK_OVERDUE_APPLICANT', 'BOOKING_COMPLETED', 'PAYMENT_RELEASED',
  // Them 2026-11-16 (hop nhat luong moi) - don dang mo co the chuyen INVITE_EXPIRED/INVITE_REVOKED
  // ngay tren man chi tiet nay ma khong can thoat ra.
  'TASK_INVITE_EXPIRED', 'TASK_INVITE_REVOKED',
  'EXTRA_COST_APPROVED', 'EXTRA_COST_REJECTED', 'PRICE_PROPOSAL_ACCEPTED', 'PRICE_PROPOSAL_REJECTED',
  'RESCHEDULE_PROPOSAL_CREATED', 'RESCHEDULE_PROPOSAL_ACCEPTED', 'RESCHEDULE_PROPOSAL_REJECTED', 'RESCHEDULE_PROPOSAL_EXPIRED',
  'REVIEW_INVITED', 'REVIEW_RECEIVED', 'TASK_CLOSED',
])

export function TaskerMyJobDetailScreen({ route, navigation }: Props) {
  const applicationId = route.params?.applicationId as string | undefined

  const [app, setApp] = useState<MyApplicationResponse | null>(null)
  const [platformFeeRate, setPlatformFeeRate] = useState<number | null>(null)
  const [loading, setLoading] = useState(true)
  const [refreshing, setRefreshing] = useState(false)
  const [error, setError] = useState('')
  const [actionLoading, setActionLoading] = useState<'withdraw' | 'reconfirm' | 'apply' | null>(null)
  const { bankMissing } = useBankLinked()
  const [infoOpen, setInfoOpen] = useState(false)
  const [negoOpen, setNegoOpen] = useState(false)

  const load = useCallback(async () => {
    if (!applicationId) {
      setError('Không tìm thấy đơn ứng tuyển.')
      return
    }
    try {
      const apps = await getMyApplications()
      const found = apps.find((a) => a.applicationId === applicationId)
      if (found) {
        setApp(found)
        setError('')
      } else {
        setError('Không tìm thấy đơn ứng tuyển.')
      }
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Không tải được chi tiết đơn ứng tuyển.')
    }
  }, [applicationId])

  // Tai lai khi man hinh duoc focus lai (vd quay ve tu khung chat, nhu web goi onRefresh).
  useFocusEffect(
    useCallback(() => {
      let active = true
      void load().finally(() => { if (active) setLoading(false) })
      return () => { active = false }
    }, [load]),
  )

  useFocusEffect(
    useCallback(() => {
      if (platformFeeRate != null) return
      getSystemParameters().then((p) => setPlatformFeeRate(p.platformFeeRate)).catch(() => { /* an the "Ban nhan" khi chua co */ })
    }, [platformFeeRate]),
  )

  // Co thay doi lien quan viec nay luc Tasker dang mo san chi tiet (WebSocket) - tu tai lai (2026-10-28).
  // taskId lay tu don da tai; chua tai xong (undefined) thi nhan moi push thuoc DETAIL_REFRESH_TYPES.
  useNotificationRefresh(DETAIL_REFRESH_TYPES, () => { void load() }, app?.taskId)

  const handleRefresh = useCallback(async () => {
    setRefreshing(true)
    await load()
    setRefreshing(false)
  }, [load])

  const reloadSilently = useCallback(() => { void load() }, [load])
  const openChat = useCallback(() => {
    if (applicationId) navigation.navigate('ChatDetail', { applicationId })
  }, [applicationId, navigation])

  // Luong sau giao viec - goi truoc early return (hook); chi hoat dong khi don co booking.
  const flow = usePostAssignmentFlow({
    role: 'TASKER',
    applicationId: app?.hasBooking ? app.applicationId : null,
    otherName: app?.posterName ?? 'Người đăng',
    scheduledAt: app?.taskScheduledAt ?? null,
    addressText: app?.taskAddressText ?? '',
    lat: app?.taskLat ?? null,
    lng: app?.taskLng ?? null,
    bookingStatus: app?.hasBooking ? app.bookingStatus : null,
    feeBaseAmount: app ? app.agreedPriceAmount ?? app.taskBudgetAmount : null,
    onRefresh: reloadSilently,
    onOpenChat: openChat,
  })

  // Sau hanh dong o lai man hinh va tai lai (giong web: onRefresh) thay vi tu dong goBack.
  const runAction = useCallback(async (kind: 'withdraw' | 'reconfirm' | 'apply', fn: () => Promise<unknown>, fallback: string, success?: string) => {
    setActionLoading(kind)
    try {
      await fn()
      if (success) toast.success(success)
      await load()
    } catch (err) {
      toast.danger(err instanceof ApiError ? err.message : fallback)
    } finally {
      setActionLoading(null)
    }
  }, [load])

  // Ung tuyen tu don INQUIRING: canh bao mem trung gio truoc (xem confirmDespiteScheduleConflict), roi moi goi API.
  const applyFromInquiryGuarded = useCallback(async () => {
    if (!app) return
    if (!(await confirmDespiteScheduleConflict(app.taskId))) return
    await runAction('apply', () => applyFromInquiry(app.taskId, app.applicationId), 'Gửi ứng tuyển thất bại, thử lại sau.', 'Đã gửi ứng tuyển.')
  }, [app, runAction])

  // "Van nhan viec" sau khi Poster doi gio: canh bao mem neu gio MOI trung viec da nhan, roi moi goi API.
  const reconfirmGuarded = useCallback(async () => {
    if (!app) return
    if (!(await confirmDespiteScheduleConflict(app.taskId, 'reconfirm'))) return
    await runAction('reconfirm', () => reconfirmApplication(app.taskId, app.applicationId), 'Xác nhận thất bại, thử lại sau.', 'Đã xác nhận vẫn nhận công việc này.')
  }, [app, runAction])

  const confirmWithdraw = useCallback(() => {
    if (!app) return
    confirmAlert(
      'Rút ứng tuyển việc này?',
      'Người đăng việc sẽ không còn thấy bạn trong danh sách ứng viên. Bạn có thể ứng tuyển lại nếu việc vẫn đang mở.',
      [
        { text: 'Đóng', style: 'cancel' },
        {
          text: 'Rút ứng tuyển',
          style: 'destructive',
          onPress: () => void runAction('withdraw', () => withdrawApplication(app.taskId, app.applicationId), 'Rút ứng tuyển thất bại, thử lại sau.', 'Đã rút ứng tuyển.'),
        },
      ],
    )
  }, [app, runAction])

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

  if (!app) {
    return (
      <SafeAreaView style={styles.container} edges={['top', 'bottom', 'left', 'right']}>
        <View style={styles.content}>
          <Alert tone="danger" title="Không tải được chi tiết">{error}</Alert>
          <Button onPress={() => navigation.goBack()}>Quay lại</Button>
        </View>
      </SafeAreaView>
    )
  }

  const badge = applicationStatusBadge(app)
  const hint = applicationMatchingHint(app)
  const step = applicationLifecycleStep(app)
  const isEnded = isApplicationDimmed(app)
  const ended = isEnded ? endedCopy(app) : null
  const nextStep = nextStepCopy(app)
  const priceBase = app.agreedPriceAmount ?? app.taskBudgetAmount
  const canWithdraw = app.status === 'PENDING' && app.taskStatus === 'OPEN'
  const canApply = app.status === 'INQUIRING' && app.taskStatus === 'OPEN'
  const reconfirmNeeded = app.status === 'TIME_CHANGED_NEEDS_RECONFIRM' && app.taskStatus === 'OPEN'
  const budgetComparison = (() => {
    if (priceBase == null) return 'Thoả thuận'
    if (app.taskBudgetAmount == null) return 'Ngân sách thoả thuận'
    const diff = priceBase - app.taskBudgetAmount
    if (diff === 0) return `Đúng ngân sách ${formatVnd(priceBase)}`
    return `${diff > 0 ? 'Cao hơn' : 'Thấp hơn'} ngân sách ${formatVnd(Math.abs(diff))}`
  })()

  return (
    <SafeAreaView style={styles.container} edges={['top', 'left', 'right']}>
      <ScrollView
        contentContainerStyle={styles.scrollContent}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={() => void handleRefresh()} colors={[colors.brand]} tintColor={colors.brand} />}
      >
        <View style={styles.header}>
          <Pressable onPress={() => navigation.goBack()} hitSlop={12}>
            <Feather name="arrow-left" size={24} color={colors.textTitle} />
          </Pressable>
          <Text style={styles.headerTitle}>Chi tiết công việc</Text>
          <View style={{ width: 24 }} />
        </View>

        {error ? <Alert tone="danger" title="Không làm mới được">{error}</Alert> : null}

        {/* Viec da qua gio hen nhung Poster chua chon ai (dang trong an han, 2026-11-13): chi bao thong tin cho Tasker. */}
        {!isEnded && !app.hasBooking && isTaskOverdue({ status: app.taskStatus, scheduledAt: app.taskScheduledAt }) ? (
          <Alert tone="warning" title="Công việc đã quá giờ hẹn">
            Người đăng chưa chọn người làm. Bạn sẽ được báo nếu họ đổi giờ hẹn hoặc việc được đóng.
          </Alert>
        ) : null}

        {app.taskImageUrls.length > 0 ? (
          <View style={styles.imagesContainer}>
            <ScrollView horizontal pagingEnabled showsHorizontalScrollIndicator={false}>
              {app.taskImageUrls.map((url) => (
                <Image key={url} source={{ uri: url }} style={styles.taskImage} resizeMode="cover" />
              ))}
            </ScrollView>
          </View>
        ) : null}

        <Card>
          <View style={styles.cardGap}>
            <View style={styles.statusRow}>
              {badge ? <Badge tone={badge.tone}>{badge.label}</Badge> : null}
              {app.taskStatus === 'REJECTED' ? <Badge tone="danger">Việc bị admin từ chối</Badge> : null}
              {app.taskStatus === 'EXPIRED' ? <Badge tone="neutral">Việc đã hết hạn</Badge> : null}
              {hint ? <Badge tone="neutral">{hint}</Badge> : null}
              {app.taskUrgent && app.taskStatus === 'OPEN' ? <UrgentBadge /> : null}
            </View>

            <View>
              <Text style={styles.category}>{app.categoryName}</Text>
              <Text style={styles.taskTitle}>{app.taskTitle}</Text>
            </View>

            <View style={styles.metaCol}>
              <InfoRow icon="clock" text={app.taskScheduledAt ? formatWeekdayTime(app.taskScheduledAt) : 'Thời gian thoả thuận'} />
              <InfoRow icon="user" text={app.posterName ?? 'Người đăng việc'} />
              {app.distanceKm != null ? <InfoRow icon="navigation" text={`Cách bạn ${formatDistance(app.distanceKm)}`} /> : null}
            </View>

            {step != null ? <LifecycleTracker current={step} /> : null}

            {/* Da co booking: nut nhan tin nam canh "Chi tiet cong viec" (2026-11-08, dong bo web) - thanh dinh day
                cua luong sau giao viec khong con nut nhan tin. Chua co booking: thanh dinh day van giu nut nhan tin. */}
            <View style={{ flexDirection: 'row', gap: spacing.sp3 }}>
              {flow.active ? (
                <View style={{ flex: 1 }}>
                  <Button variant="secondary" onPress={openChat} icon={<Feather name="message-square" size={16} color={colors.brand} />}>
                    Nhắn tin
                  </Button>
                </View>
              ) : null}
              <View style={{ flex: 1 }}>
                <Button variant="secondary" onPress={() => setInfoOpen(true)} icon={<Feather name="info" size={16} color={colors.brand} />}>
                  Chi tiết
                </Button>
              </View>
            </View>
          </View>
        </Card>

        {canApply && bankMissing ? <BankLinkNotice /> : null}

        {app.hasBooking ? (
          flow.active ? (
            <PostAssignmentBody flow={flow} />
          ) : (
            <Card>
              <View style={styles.cardGap}>
                <Text style={styles.sectionHeading}>Việc đã nhận</Text>
                <Text style={styles.bodyText}>
                  Người đăng đã chọn bạn cho việc này. Trao đổi giờ giấc, địa điểm và chi tiết công việc qua tin nhắn với {app.posterName ?? 'người đăng'}.
                </Text>
              </View>
            </Card>
          )
        ) : isEnded && ended ? (
          <Card>
            <View style={styles.cardGap}>
              <View style={styles.labelRow}>
                <Feather name={ended.icon as keyof typeof Feather.glyphMap} size={15} color={colors.textMuted} />
                <Text style={styles.tcLabel}>Ứng tuyển đã đóng</Text>
              </View>
              <Text style={styles.sectionHeading}>{ended.title}</Text>
              <Text style={styles.mutedBody}>{ended.body}</Text>
              {ended.reason ? (
                <Alert tone={app.taskStatus === 'REJECTED' ? 'danger' : 'info'} title={app.taskStatus === 'REJECTED' ? 'Lý do từ chối' : 'Lý do huỷ'}>
                  {ended.reason}
                </Alert>
              ) : null}
              <View style={styles.divider} />
              <TimelineRow icon="send" tone="brand" label={`Bạn gửi ứng tuyển${priceBase != null ? ` · ${formatVnd(priceBase)}` : ''}`} at={app.createdAt} />
              <TimelineRow icon={ended.icon as keyof typeof Feather.glyphMap} tone="muted" label={ended.endLabel} at={ended.endAt} bold />
              <Text style={styles.footnote}>Trường hợp này không ảnh hưởng điểm uy tín của bạn.</Text>
            </View>
          </Card>
        ) : (
          <>
            {reconfirmNeeded ? (
              <Card>
                <View style={styles.cardGap}>
                  <View style={styles.labelRow}>
                    <Feather name="calendar" size={15} color={colors.brand} />
                    <Text style={styles.tcLabel}>Cần bạn xác nhận</Text>
                  </View>
                  <Text style={styles.sectionHeading}>
                    {app.timeChangePending && app.priceRejectionPending
                      ? `Người đăng đã ${app.previousScheduledAt ? 'đổi giờ' : 'chốt giờ'} và từ chối đề xuất giá`
                      : app.priceRejectionPending
                        ? 'Người đăng đã từ chối đề xuất giá của bạn'
                        : app.previousScheduledAt
                          ? 'Người đăng đã đổi giờ làm việc'
                          : 'Người đăng đã chốt giờ làm việc'}
                  </Text>
                  <Text style={styles.mutedBody}>
                    Bạn cần xác nhận vẫn nhận việc thì {app.posterName ?? 'người đăng'} mới chọn được bạn.
                  </Text>
                  {app.priceRejectionPending ? (
                    <View style={[styles.timeBox, { borderColor: colors.border }]}>
                      <Text style={styles.tcLabel}>Giá chốt nếu bạn tiếp tục</Text>
                      <Text style={styles.timeValue}>{app.taskBudgetAmount != null ? formatVnd(app.taskBudgetAmount) : 'Theo thoả thuận'}</Text>
                      <Text style={styles.footnote}>Theo ngân sách người đăng đã đăng. Bạn cũng có thể đề xuất một mức giá khác trong tin nhắn.</Text>
                    </View>
                  ) : null}
                  {app.timeChangePending ? (
                  <View style={styles.timeCompare}>
                    <View style={[styles.timeBox, { borderColor: colors.border }]}>
                      <Text style={styles.tcLabel}>Giờ cũ</Text>
                      <Text style={[styles.timeValue, { color: colors.textMuted, textDecorationLine: app.previousScheduledAt ? 'line-through' : 'none' }]}>
                        {app.previousScheduledAt ? formatDateTime(app.previousScheduledAt) : 'Thỏa thuận'}
                      </Text>
                    </View>
                    <View style={[styles.timeBox, { borderColor: colors.brand }]}>
                      <Text style={styles.tcLabel}>Giờ mới</Text>
                      <Text style={styles.timeValue}>{app.taskScheduledAt ? formatDateTime(app.taskScheduledAt) : 'Chưa xác định'}</Text>
                    </View>
                  </View>
                  ) : null}
                  <Button
                    onPress={() => void reconfirmGuarded()}
                    loading={actionLoading === 'reconfirm'}
                    disabled={actionLoading != null}
                  >
                    Vẫn nhận việc
                  </Button>
                  <Button variant="secondary" onPress={confirmWithdraw} disabled={actionLoading != null} loading={actionLoading === 'withdraw'}>
                    Rút ứng tuyển
                  </Button>
                  <Text style={styles.footnote}>
                    Rút ứng tuyển vì thay đổi này không ảnh hưởng điểm uy tín.{app.timeChangePending && !app.priceRejectionPending ? ' Giá và đề xuất giá của bạn vẫn giữ nguyên nếu tiếp tục.' : ''}
                  </Text>
                </View>
              </Card>
            ) : null}

            <Card>
              <View style={styles.cardGap}>
                <View style={styles.labelRow}>
                  <Feather name="clock" size={15} color={colors.textMuted} />
                  <Text style={styles.tcLabel}>Tiến độ ứng tuyển</Text>
                </View>
                <Text style={styles.sectionHeading}>{nextStep.title}</Text>
                <Text style={styles.mutedBody}>{nextStep.body}</Text>
                <View style={styles.divider} />
                <TimelineRow icon={nextStep.startIcon as keyof typeof Feather.glyphMap} tone="brand" label={nextStep.startLabel} at={app.createdAt} />
                <TimelineRow icon={nextStep.pendingIcon as keyof typeof Feather.glyphMap} tone="muted" label={nextStep.pendingLabel} at={null} bold />
              </View>
            </Card>

            <Card>
              <View style={styles.cardGap}>
                <View style={styles.rowBetween}>
                  <Text style={styles.sectionHeading}>Ứng tuyển của bạn</Text>
                  <Text style={styles.footnoteInline}>Gửi lúc {formatDateTime(app.createdAt)}</Text>
                </View>
                <DataRow label="Giá bạn đề nghị" value={priceBase != null ? formatVnd(priceBase) : 'Thoả thuận'} />
                {priceBase != null && platformFeeRate != null ? (
                  <DataRow label={`Bạn nhận sau phí ${Math.round(platformFeeRate * 100)}%`} value={formatVnd(priceBase * (1 - platformFeeRate))} money />
                ) : null}
                <DataRow label="So với ngân sách" value={budgetComparison} />
                <View>
                  <Text style={styles.sectionLabel}>Lời nhắn cho người đăng</Text>
                  <Text style={app.message ? styles.bodyText : styles.mutedBody}>{app.message ?? 'Bạn không để lại lời nhắn.'}</Text>
                </View>
                {app.pendingProposalAmount != null && app.pendingProposalProposedBy === 'POSTER' ? (
                  <Alert tone="info" title="Đề xuất giá mới">
                    {`Người đăng việc vừa đề xuất giá mới ${formatBudget(app.pendingProposalAmount)}. Trả lời đề xuất trong khung tin nhắn.`}
                  </Alert>
                ) : null}
                <Text style={styles.footnote}>
                  Ứng tuyển đã gửi không sửa trực tiếp được — giá chỉ đổi qua thương lượng với người đăng. Rút ứng tuyển trước khi được chọn không ảnh hưởng điểm uy tín.
                </Text>
              </View>
            </Card>

            <View>
              <Button variant="secondary" onPress={() => setNegoOpen((v) => !v)}
                icon={<Feather name="repeat" size={16} color={colors.brand} />}>
                {negoOpen ? 'Ẩn thương lượng giá' : 'Thương lượng giá'}
              </Button>
            </View>
            {negoOpen ? (
              <PriceNegotiationPanel
                applicationId={app.applicationId}
                posterName={app.posterName}
                taskBudgetAmount={app.taskBudgetAmount}
                applicationCreatedAt={app.createdAt}
                feeRate={platformFeeRate}
                onChanged={() => void load()}
              />
            ) : null}
          </>
        )}

        {/* Rail phai cua web: the "Bạn sẽ nhận nếu được chọn" / "Không có khoản nào" / nguoi dang (da nhan). */}
        {isEnded ? (
          <Card tone="sunken">
            <View style={styles.cardGap}>
              <View style={styles.labelRow}>
                <Feather name="credit-card" size={15} color={colors.textMuted} />
                <Text style={styles.tcLabel}>Không có khoản nào</Text>
              </View>
              <Text style={[styles.moneyBig, { color: colors.textMuted }]}>0 đ</Text>
              <Text style={styles.mutedBody}>Bạn chưa được chọn nên chưa có tiền nào được lưu trên hệ thống cho bạn.</Text>
              <View style={styles.divider} />
              <DataRow label="Lưu trên hệ thống cho bạn" value="0 đ" />
              <DataRow label="Phí nền tảng" value="0 đ" />
              <DataRow label="Bạn nhận" value="0 đ" money />
              <Text style={styles.footnote}>Phí nền tảng chỉ tính khi bạn được chọn và việc hoàn tất.</Text>
            </View>
          </Card>
        ) : app.hasBooking ? (
          // The "Ban se nhan" cho viec da nhan (2026-10-29, dong bo rail web) - so lieu lay tu flow (cung nguon voi
          // the "Giai ngan"), phi tinh tren requiredTotal = gia chot + phat sinh da duyet, khop BE luc giai ngan.
          flow.active ? (
            <Card tone="money">
              <View style={styles.cardGap}>
                <View style={styles.labelRow}>
                  <Feather name="credit-card" size={15} color={colors.moneyStrong} />
                  <Text style={styles.tcLabel}>
                    {flow.stage === 'payout' || flow.stage === 'rated' ? 'Bạn đã nhận' : 'Bạn sẽ nhận'}
                  </Text>
                </View>
                <Text style={styles.moneyBig}>
                  {flow.isCash ? formatVnd(flow.requiredTotal) : (flow.net != null ? formatVnd(flow.net) : 'Đang tính…')}
                </Text>
                <Text style={styles.mutedBody}>
                  {flow.isCash
                    ? flow.stage === 'payout' || flow.stage === 'rated'
                      ? 'Người đăng đã trả trực tiếp cho bạn, hệ thống không giữ khoản này. Phí nền tảng bạn tự nộp cho TaskConnect.'
                      : 'Người đăng trả trực tiếp cho bạn, hệ thống không giữ khoản này. Phí nền tảng bạn tự nộp cho TaskConnect sau khi người đăng xác nhận hoàn tất.'
                    : flow.stage === 'payout' || flow.stage === 'rated'
                      ? 'Tiền đã được chuyển về tài khoản ngân hàng đã liên kết của bạn sau khi người đăng xác nhận hoàn tất.'
                      : `Người đăng đã lưu ${formatVnd(flow.extra?.heldAmount ?? flow.feeBase)} trên hệ thống. Tiền về tài khoản ngân hàng đã liên kết của bạn khi người đăng xác nhận hoàn tất.`}
                </Text>
                <View style={styles.dashed} />
                <DataRow label="Giá đã chốt" value={formatVnd(flow.feeBase)} />
                {!flow.isCash ? (
                  <DataRow label="Phát sinh đã xác nhận giá" value={`+${formatVnd(flow.extra?.confirmedExtraTotal ?? 0)}`} />
                ) : null}
                {flow.fee != null && platformFeeRate != null ? (
                  <DataRow
                    label={`Phí nền tảng ${Math.round(platformFeeRate * 100)}%${flow.isCash ? ' (bạn nộp sau)' : ''}`}
                    value={`-${formatVnd(flow.fee)}`}
                  />
                ) : null}
                {flow.isCash && flow.net != null ? <DataRow label="Bạn giữ lại sau phí" value={formatVnd(flow.net)} money /> : null}
                <Text style={styles.footnote}>
                  {flow.isCash
                    ? 'Phí nền tảng tính trên giá đã chốt. Bạn nộp cho TaskConnect sau khi người đăng xác nhận hoàn tất, quá hạn sẽ không nhận được việc mới.'
                    : 'Phí nền tảng trừ lúc thanh toán cho bạn, tính trên tổng tiền người đăng trả (giá đã chốt cộng phát sinh đã duyệt).'}
                </Text>
              </View>
            </Card>
          ) : null
        ) : priceBase != null ? (
          <Card tone="money">
            <View style={styles.cardGap}>
              <View style={styles.labelRow}>
                <Feather name="credit-card" size={15} color={colors.moneyStrong} />
                <Text style={styles.tcLabel}>Bạn sẽ nhận nếu được chọn</Text>
              </View>
              <Text style={styles.moneyBig}>
                {platformFeeRate != null ? formatVnd(Math.round(priceBase * (1 - platformFeeRate))) : formatVnd(priceBase)}
              </Text>
              <Text style={styles.mutedBody}>
                Tính trên giá {app.agreedPriceAmount != null ? 'đã thống nhất' : 'người đăng đưa ra'}. Phí nền tảng{platformFeeRate != null ? ` ${Math.round(platformFeeRate * 100)}%` : ''} chỉ áp dụng trên giá ban đầu — chi phí phát sinh sau này không tính phí.
              </Text>
              <View style={styles.dashed} />
              <DataRow label="Giá đề nghị" value={formatVnd(priceBase)} />
              {platformFeeRate != null ? (
                <>
                  <DataRow label={`Phí nền tảng ${Math.round(platformFeeRate * 100)}%`} value={`-${formatVnd(Math.round(priceBase * platformFeeRate))}`} />
                  <DataRow label="Bạn nhận" value={formatVnd(Math.round(priceBase * (1 - platformFeeRate)))} money />
                </>
              ) : null}
            </View>
          </Card>
        ) : (
          <Card>
            <View style={styles.cardGap}>
              <Text style={styles.tcLabel}>Bạn sẽ nhận nếu được chọn</Text>
              <View style={styles.labelRow}>
                <Feather name="users" size={18} color={colors.moneyStrong} />
                <Text style={[styles.sectionHeading, { color: colors.moneyStrong }]}>Thoả thuận trực tiếp</Text>
              </View>
              <Text style={styles.mutedBody}>Mức tiền sẽ chốt qua trao đổi giá với người đăng.</Text>
            </View>
          </Card>
        )}

        <TaskInfoModal
          visible={infoOpen}
          onClose={() => setInfoOpen(false)}
          title={app.taskTitle}
          subtitle={app.categoryName}
          description={app.taskDescription}
          imageUrls={app.taskImageUrls}
          rows={[
            { label: 'Địa chỉ', value: app.taskAddressText },
            ...(app.taskLocationType ? [{ label: 'Loại địa điểm', value: LOCATION_TYPE_LABELS[app.taskLocationType] }] : []),
            ...(app.taskArrivalNotes ? [{ label: 'Lưu ý khi tới nơi', value: app.taskArrivalNotes }] : []),
            { label: 'Tình trạng vật tư', value: SUPPLIES_LABEL[app.taskSuppliesStatus] },
            ...(app.taskSuppliesNote ? [{ label: 'Mô tả thêm về vật tư', value: app.taskSuppliesNote }] : []),
            { label: app.taskBudgetAmount != null ? 'Ngân sách ban đầu' : 'Ngân sách', value: formatBudget(app.taskBudgetAmount) },
            // Gio hen = gio Tasker CO MAT tai noi lam viec (quyet dinh nguoi dung 2026-11-04), dong bo voi web.
            { label: 'Có mặt lúc', value: app.taskScheduledAt ? formatDateTime(app.taskScheduledAt) : 'Chưa xác định' },
            { label: 'Ứng tuyển lúc', value: formatDateTime(app.createdAt) },
          ]}
        />

        {/* Viec da nhan: the nguoi dang o cuoi trang, kem so dien thoai (bam de goi) - id nguoi dang lay qua kenh chat
            cua don, xem AssignedPartyCard. */}
        {app.hasBooking && flow.active ? (
          <AssignedPartyCard
            title="Người đăng việc"
            name={app.posterName ?? 'Người đăng việc'}
            applicationId={app.applicationId}
            accountId={app.posterId}
            viewerRole="TASKER"
          />
        ) : (
          <Card>
            <View style={styles.cardGap}>
              <Text style={styles.sectionHeading}>Người đăng việc</Text>
              <View style={styles.posterRow}>
                <Avatar name={app.posterName ?? 'Người đăng'} src={null} size={48} />
                <Text style={styles.posterName}>{app.posterName ?? 'Người đăng việc'}</Text>
              </View>
            </View>
          </Card>
        )}

        {canApply && canWithdraw ? (
          <Button variant="ghost" onPress={confirmWithdraw} loading={actionLoading === 'withdraw'} disabled={actionLoading != null}>
            Rút ứng tuyển
          </Button>
        ) : null}
      </ScrollView>
      {flow.active ? <PostAssignmentActionBar flow={flow} /> : (
      <StickyActionBar>
        <View style={styles.barItem}>
          <Button variant="secondary" onPress={() => navigation.navigate('ChatDetail', { applicationId: app.applicationId })} icon={<Feather name="message-square" size={16} color={colors.brand} />}>
            Nhắn người đăng
          </Button>
        </View>
        {canApply ? (
          <View style={styles.barItem}>
            <Button
              onPress={() => void applyFromInquiryGuarded()}
              loading={actionLoading === 'apply'}
              disabled={actionLoading != null || bankMissing}
            >
              Ứng tuyển
            </Button>
          </View>
        ) : canWithdraw ? (
          <View style={styles.barItem}>
            <Button variant="danger" onPress={confirmWithdraw} loading={actionLoading === 'withdraw'} disabled={actionLoading != null}>
              Rút ứng tuyển
            </Button>
          </View>
        ) : null}
      </StickyActionBar>
      )}
    </SafeAreaView>
  )
}

function InfoRow({ icon, text }: { icon: keyof typeof Feather.glyphMap, text: string }) {
  return (
    <View style={styles.infoRow}>
      <Feather name={icon} size={16} color={colors.textMuted} />
      <Text style={styles.infoText}>{text}</Text>
    </View>
  )
}

function DataRow({ label, value, money }: { label: string, value: string, money?: boolean }) {
  return (
    <View style={styles.dataRow}>
      <Text style={styles.dataLabel}>{label}</Text>
      <Text style={[styles.dataValue, money && { color: colors.moneyStrong, fontFamily: typography.fontBold }]}>{value}</Text>
    </View>
  )
}

/**
 * 1 dong mini-timeline: cham icon + nhan, moc thoi gian (neu co) nam DUOI nhan thay vi cung hang ben phai (2026-11-04, yeu
 * cau nguoi dung) - chuoi gio "14:10:46, 4/11/2026" dai, dat ben phai bop nhan xuong 2 dong ("Bạn bắt đầu / hỏi thêm"),
 * le loi voi dong cho khong co gio. Nhan luon 1 cot rong het, cac dong thang hang nhu nhau.
 */
function TimelineRow({ icon, tone, label, at, bold }: {
  icon: keyof typeof Feather.glyphMap, tone: 'brand' | 'muted', label: string, at: string | null, bold?: boolean
}) {
  return (
    <View style={styles.timelineRow}>
      <View style={[styles.timelineDot, { backgroundColor: tone === 'brand' ? colors.brandTint : colors.bgSunken }]}>
        <Feather name={icon} size={14} color={tone === 'brand' ? colors.brand : colors.textMuted} />
      </View>
      <View style={styles.timelineText}>
        <Text style={[styles.timelineLabel, bold && { fontFamily: typography.fontBold }]}>{label}</Text>
        {at ? <Text style={styles.timelineAt}>{formatDateTime(at)}</Text> : null}
      </View>
    </View>
  )
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: colors.bgApp },
  centerFill: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: spacing.sp3 },
  loadingText: { fontFamily: typography.fontCore, fontSize: typography.body.fontSize, lineHeight: typography.body.lineHeight, color: colors.textMuted },
  content: { flex: 1, padding: spacing.gutterMobile, gap: spacing.sp4 },
  scrollContent: { padding: spacing.gutterMobile, paddingBottom: spacing.sp8, gap: spacing.sp4 },
  cardGap: { gap: spacing.sp3 },
  header: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  headerTitle: { fontFamily: typography.fontBold, fontSize: typography.h3.fontSize, lineHeight: typography.h3.lineHeight, letterSpacing: typography.h3.letterSpacing, color: colors.textTitle },
  imagesContainer: { height: 250, borderRadius: 8, overflow: 'hidden' },
  taskImage: { width: 350, height: 250, marginRight: spacing.sp2 },
  statusRow: { flexDirection: 'row', alignItems: 'center', flexWrap: 'wrap', gap: spacing.sp2 },
  category: { fontFamily: typography.fontCore, fontSize: typography.xs.fontSize, lineHeight: typography.xs.lineHeight, color: colors.textMuted, textTransform: 'uppercase', letterSpacing: 0.5 },
  taskTitle: { fontFamily: typography.fontBold, fontSize: typography.h2.fontSize, lineHeight: typography.h2.lineHeight, letterSpacing: typography.h2.letterSpacing, color: colors.textTitle, marginTop: spacing.sp2 },
  metaCol: { gap: spacing.sp2 },
  infoRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.sp3 },
  infoText: { fontFamily: typography.fontCore, fontSize: typography.body.fontSize, lineHeight: typography.body.lineHeight, color: colors.textBody, flex: 1 },
  divider: { borderTopWidth: 1, borderTopColor: colors.borderSubtle },
  dashed: { borderTopWidth: 2, borderStyle: 'dashed', borderColor: colors.moneyTintStrong },
  labelRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.sp2 },
  tcLabel: { fontFamily: typography.fontSemibold, fontSize: typography.xs.fontSize, lineHeight: typography.xs.lineHeight, color: colors.textMuted, textTransform: 'uppercase', letterSpacing: 0.5 },
  sectionHeading: { fontFamily: typography.fontBold, fontSize: typography.h3.fontSize, lineHeight: typography.h3.lineHeight, letterSpacing: typography.h3.letterSpacing, color: colors.textTitle },
  sectionLabel: { fontFamily: typography.fontSemibold, fontSize: typography.sm.fontSize, lineHeight: typography.sm.lineHeight, color: colors.textMuted, marginBottom: spacing.sp1 },
  description: { fontFamily: typography.fontCore, fontSize: typography.body.fontSize, color: colors.textBody, lineHeight: typography.body.lineHeight },
  bodyText: { fontFamily: typography.fontCore, fontSize: typography.body.fontSize, lineHeight: typography.body.lineHeight, color: colors.textBody },
  mutedBody: { fontFamily: typography.fontCore, fontSize: typography.sm.fontSize, color: colors.textMuted, lineHeight: 20 },
  footnote: { fontFamily: typography.fontCore, fontSize: typography.xs.fontSize, color: colors.textMuted, lineHeight: 18 },
  footnoteInline: { fontFamily: typography.fontCore, fontSize: typography.xs.fontSize, lineHeight: typography.xs.lineHeight, color: colors.textMuted },
  rowBetween: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: spacing.sp2, flexWrap: 'wrap' },
  moneyBig: { fontFamily: typography.fontBlack, fontSize: typography.h2.fontSize, lineHeight: typography.h2.lineHeight, letterSpacing: typography.h2.letterSpacing, color: colors.moneyStrong, fontVariant: ['tabular-nums'] },
  dataRow: { flexDirection: 'row', justifyContent: 'space-between', gap: spacing.sp4 },
  dataLabel: { fontFamily: typography.fontCore, fontSize: typography.sm.fontSize, lineHeight: typography.sm.lineHeight, color: colors.textMuted, flexShrink: 0 },
  dataValue: { fontFamily: typography.fontSemibold, fontSize: typography.sm.fontSize, lineHeight: typography.sm.lineHeight, color: colors.textTitle, flex: 1, textAlign: 'right' },
  timeCompare: { flexDirection: 'row', gap: spacing.sp3 },
  timeBox: { flex: 1, borderWidth: 2, borderRadius: 12, padding: spacing.sp3, gap: spacing.sp1, backgroundColor: colors.surfaceCard },
  timeValue: { fontFamily: typography.fontBold, fontSize: typography.sm.fontSize, lineHeight: typography.sm.lineHeight, color: colors.textTitle },
  timelineRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.sp3 },
  timelineDot: { width: 28, height: 28, borderRadius: 14, alignItems: 'center', justifyContent: 'center' },
  timelineText: { flex: 1 },
  timelineLabel: { fontFamily: typography.fontCore, fontSize: typography.sm.fontSize, lineHeight: typography.sm.lineHeight, color: colors.textBody },
  timelineAt: { fontFamily: typography.fontCore, fontSize: typography.xs.fontSize, lineHeight: typography.xs.lineHeight, color: colors.textMuted },
  posterRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.sp3 },
  posterName: { fontFamily: typography.fontSemibold, fontSize: typography.body.fontSize, lineHeight: typography.body.lineHeight, color: colors.textTitle },
  barItem: { flex: 1 },
})

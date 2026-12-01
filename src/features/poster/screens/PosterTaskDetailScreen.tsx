import { useCallback, useEffect, useRef, useState } from 'react'
import { ActivityIndicator, Modal, RefreshControl, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native'
import { Pressable } from '../../../components/Pressable'
import { SafeAreaView } from 'react-native-safe-area-context'
import { useFocusEffect } from '@react-navigation/native'
import type { NotificationType } from '../../../api/notifications'
import { useNotificationRefresh } from '../../../hooks/useNotificationRefresh'
import type { NativeStackScreenProps } from '@react-navigation/native-stack'
import { Feather } from '@expo/vector-icons'
import {
  approveExtraCostBatch, cancelTask, checkCandidateSelectable, confirmApplication, getExtraCostSummary, getPosterTaskDetail, markApplicantsViewed,
  markTaskViewed, rejectApplication, rejectExtraCostBatch, revokeInvite, topUpExtraCostEscrow,
} from '../../../api/poster'
import type {
  ExtraCostMoneySummaryResponse, PaymentMethod, PosterTaskResponse, TaskApplicationDetailResponse,
} from '../../../api/poster'
import { ApiError } from '../../../api/client'
import { toast } from '../../../stores/toastStore'
import { confirmAlert } from '../../../stores/confirmStore'
import { Alert } from '../../../components/Alert'
import { CounterpartAvatarButton } from '../../profile/components/CounterpartProfileModal'
import { TaskerFitBar } from '../../profile/components/TaskerFitBar'
import { useTaskerFits } from '../../profile/useTaskerFits'
import { Badge } from '../../../components/Badge'
import { UrgentBadge } from '../../../components/UrgentBadge'
import { Button } from '../../../components/Button'
import { Card } from '../../../components/Card'
import { StickyActionBar } from '../../../components/StickyActionBar'
import { LifecycleTracker } from '../../../components/LifecycleTracker'
import { TaskInfoModal } from '../../../components/TaskInfoModal'
import { KeyboardSafeView } from '../../../components/KeyboardSafeView'
import { formatShortDateTime } from '../../../utils/taskForm'
import { formatLead, isScheduleTooSoon, isTaskOverdue, overdueNoticeText, useTaskTimingParams } from '../../../utils/taskTiming'
import { EditTaskModal } from '../components/EditTaskModal'
import { PostAssignmentActionBar, PostAssignmentBody, usePostAssignmentFlow } from '../../booking/PostAssignmentFlow'
import { AssignedPartyCard } from '../../booking/AssignedPartyCard'
import { acceptPriceProposal, createPriceProposal, findOpenProposalMessageId, rejectPriceProposal, withdrawPriceProposal } from '../../../api/negotiation'
import { PriceProposalSheet } from '../../chat/components/ChatSheets'
import { PriceHistoryModal } from '../components/PriceHistoryModal'
import { PayOSCheckoutModal } from '../../payment/PayOSCheckoutModal'
import { colors, radius, spacing, typography } from '../../../theme/tokens'
import {
  applicantAttentionTier, applicantBanner, applicantStatusBadge, formatBudget, formatInviteRemaining, formatVnd,
  isApplicantActionable, isApplicantEnded, isOpenInvite, isPosterCancellable, lifecycleStepFor, needsActionSummary,
  posterNeedsAction, TASK_STATUS_LABEL, TASK_STATUS_TONE,
} from '../taskStatus'

type Props = NativeStackScreenProps<any, 'PosterTaskDetail'>

const SUPPLIES_LABEL: Record<string, string> = {
  FULL: 'Tôi đã có sẵn vật tư',
  PARTIAL: 'Có một phần, cần mang thêm',
  UNKNOWN: 'Chưa rõ, cần Tasker tư vấn',
}
const LOCATION_TYPE_LABEL: Record<string, string> = {
  NHA_RIENG: 'Nhà riêng',
  CAN_HO_CHUNG_CU: 'Căn hộ chung cư',
  CUA_HANG: 'Cửa hàng',
  VAN_PHONG: 'Văn phòng',
}

function formatDateTime(iso: string) {
  return formatShortDateTime(iso)
}

// Loai push lam doi noi dung chi tiet viec cua Poster luc dang mo san (ung vien, booking, chi phi phat sinh, de xuat gia/doi lich...)
// - port TaskDetailPage.tsx (web) cong them cac moc sau giao viec ma web da nhan qua kenh WebSocket rieng cua tung khung (xem useNotificationRefresh).
const DETAIL_REFRESH_TYPES = new Set<NotificationType>([
  'TASK_APPLICATION_CREATED', 'TASK_APPLICATION_WITHDRAWN', 'TASK_TIME_RECONFIRMED', 'TASK_REJECTED_BY_ADMIN',
  // Doi ten tien to 2026-11-16 (hop nhat luong moi) + them TASK_INVITE_DECLINED (truoc day thieu
  // han, web co ca ACCEPTED va DECLINED trong REALTIME_REFRESH_TYPES cua TaskDetailPage.tsx).
  'TASK_INVITE_ACCEPTED', 'TASK_INVITE_DECLINED', 'BOOKING_TASKER_MOVING', 'BOOKING_TASKER_ARRIVED', 'BOOKING_REPORTED_COMPLETED',
  'EXTRA_COST_SUBMITTED', 'PRICE_PROPOSAL_CREATED', 'PRICE_PROPOSAL_ACCEPTED', 'PRICE_PROPOSAL_REJECTED',
  'RESCHEDULE_PROPOSAL_CREATED', 'RESCHEDULE_PROPOSAL_ACCEPTED', 'RESCHEDULE_PROPOSAL_REJECTED', 'RESCHEDULE_PROPOSAL_EXPIRED',
  'REVIEW_RECEIVED', 'TASK_CLOSED',
])

export function PosterTaskDetailScreen({ route, navigation }: Props) {
  const { minLeadMinutes, graceHours } = useTaskTimingParams()
  const taskId = route.params?.taskId as string | undefined
  const focusApplicationId = route.params?.focusApplicationId as string | undefined

  const [task, setTask] = useState<PosterTaskResponse | null>(null)
  const [applications, setApplications] = useState<TaskApplicationDetailResponse[]>([])
  // Do khop ky nang cua tung ung vien voi viec nay (1 lan goi), hien o thanh "N% khop ky nang" tren the ung vien.
  const fits = useTaskerFits(taskId, applications.map((a) => a.taskerId))
  const [extraCost, setExtraCost] = useState<ExtraCostMoneySummaryResponse | null>(null)
  const [loading, setLoading] = useState(true)
  const [refreshing, setRefreshing] = useState(false)
  const [error, setError] = useState('')
  const [busyId, setBusyId] = useState<string | null>(null)
  const [cancelOpen, setCancelOpen] = useState(false)
  const [cancelReason, setCancelReason] = useState('')
  const [cancelReasonError, setCancelReasonError] = useState(false)
  const [infoOpen, setInfoOpen] = useState(false)
  const [editOpen, setEditOpen] = useState(false)
  const [showClosed, setShowClosed] = useState(false)
  // "De xuat gia" / "Lich su gia" ngay tren the ung vien (dong bo web TaskCandidatesPage.tsx) - giu
  // ca ten Tasker de tieu de sheet/modal noi ro dang thuong luong voi ai.
  const [proposeFor, setProposeFor] = useState<{ id: string, name: string } | null>(null)
  // Phien PayOS "Nap" chi phi phat sinh dang mo (url + dung so tien phai nap) - xem handleTopUp().
  const [topUp, setTopUp] = useState<{ url: string, amount: number } | null>(null)
  const [historyFor, setHistoryFor] = useState<{ id: string, name: string } | null>(null)
  const viewedRef = useRef(false)
  // Cuon toi the ung vien duoc mo tu thong bao: y cua khoi "Ung vien" trong ScrollView + y cua the
  // trong khoi do (onLayout chi cho toa do so voi view cha truc tiep). scrolledForRef chan cuon lai
  // moi lan tai lai/keo refresh, chi cuon 1 lan cho moi focusApplicationId moi.
  const scrollRef = useRef<ScrollView>(null)
  const applicantsSectionY = useRef(0)
  const scrolledForRef = useRef<string | null>(null)

  const loadDetail = useCallback(async () => {
    if (!taskId) {
      setError('Không tìm thấy công việc.')
      setLoading(false)
      return
    }
    try {
      const data = await getPosterTaskDetail(taskId)
      setTask(data.task)
      setApplications(data.applications)
      setError('')
      if (data.task.winningApplicationId) {
        getExtraCostSummary(data.task.winningApplicationId).then(setExtraCost).catch(() => setExtraCost(null))
      } else {
        setExtraCost(null)
      }
      // Giong web: mo trang chi tiet = "da xem" task nay (doi dong thong bao tu dam sang thuong).
      if (!viewedRef.current) {
        viewedRef.current = true
        markTaskViewed(taskId).catch(() => { viewedRef.current = false })
      }
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Không tải được chi tiết công việc.')
    } finally {
      setLoading(false)
    }
  }, [taskId])

  useFocusEffect(useCallback(() => {
    void loadDetail()
    // Roi man hinh (hoac chuyen sang chat) thi doi moc "da xem danh sach ung vien" - giong cleanup cua web.
    return () => {
      if (taskId) markApplicantsViewed(taskId).catch(() => { /* lan sau se thu lai */ })
    }
  }, [loadDetail, taskId]))

  useEffect(() => () => { viewedRef.current = false }, [])

  // The ung vien can mo dang nam trong nhom "da rut / bi tu choi" (vd thong bao rut don) - tu mo
  // nhom do ra, khong thi the bi an va khong cuon toi duoc.
  useEffect(() => {
    if (!focusApplicationId) return
    const target = applications.find((a) => a.id === focusApplicationId)
    if (target && !target.hasBooking && ['WITHDRAWN', 'REJECTED', 'REJECTED_AUTO', 'DECLINED', 'INVITE_EXPIRED', 'CANCELLED'].includes(target.status)) {
      setShowClosed(true)
    }
  }, [applications, focusApplicationId])

  /** Cuon ScrollView toi the ung vien dang focus ngay khi the do co toa do (chi 1 lan moi id). */
  const handleApplicantLayout = (appId: string, y: number) => {
    if (appId !== focusApplicationId || scrolledForRef.current === appId) return
    scrolledForRef.current = appId
    setTimeout(() => scrollRef.current?.scrollTo({ y: Math.max(0, applicantsSectionY.current + y - spacing.sp4), animated: true }), 150)
  }

  // Co thay doi lien quan viec nay luc Poster dang mo san chi tiet (WebSocket) - tu tai lai, khong bat roi man hinh roi vao lai (2026-10-28).
  useNotificationRefresh(DETAIL_REFRESH_TYPES, () => { void loadDetail() }, taskId)

  const handleRefresh = useCallback(async () => {
    setRefreshing(true)
    await loadDetail()
    setRefreshing(false)
  }, [loadDetail])

  const reloadSilently = useCallback(() => { void loadDetail() }, [loadDetail])
  const winningId = task?.winningApplicationId ?? null
  const openWinningChat = useCallback(() => {
    if (winningId) navigation.navigate('ChatDetail', { applicationId: winningId })
  }, [winningId, navigation])
  const winningApp = winningId ? applications.find((a) => a.id === winningId) ?? null : null

  // Luong sau giao viec (di chuyen, nghiem thu, giai ngan, danh gia) - goi truoc early return (hook); chi hoat
  // dong khi viec da giao/hoan tat va don thang co booking.
  const flow = usePostAssignmentFlow({
    role: 'POSTER',
    applicationId: winningId,
    otherName: task?.taskerName ?? 'Tasker',
    scheduledAt: task?.scheduledAt ?? null,
    addressText: task?.addressText ?? '',
    lat: task?.lat ?? null,
    lng: task?.lng ?? null,
    bookingStatus: task && ['ASSIGNED', 'COMPLETED', 'CLOSED'].includes(task.status) && winningApp?.hasBooking ? winningApp.bookingStatus : null,
    feeBaseAmount: task ? task.finalAmount ?? task.budgetAmount : null,
    onRefresh: reloadSilently,
    onOpenChat: openWinningChat,
  })

  const run = useCallback(async (id: string, action: () => Promise<unknown>, failMessage: string, successMessage?: string) => {
    setBusyId(id)
    try {
      await action()
      if (successMessage) toast.success(successMessage)
      await loadDetail()
    } catch (err) {
      toast.danger(err instanceof ApiError ? err.message : failMessage)
    } finally {
      setBusyId(null)
    }
  }, [loadDetail])

  /**
   * Nap thiem chi phi phat sinh: topUpExtraCostEscrow() tao phien PayOS PENDING cho dung phan chenh
   * lech VA tra ve checkoutUrl cua phien do - truoc 2026-11-25 man nay bo qua field nay hoan toan
   * (chi setExtraCost roi im lang) nen Poster bam "Thanh toan" khong thay gi xay ra. Web dieu huong
   * sang ThanhToanTamGiuPage?topup=1, mobile mo thang WebView PayOS (PayOSCheckoutModal) roi tai lai
   * summary khi dong - trang thai that van cho webhook, khong tu ket luan o client.
   */
  const handleTopUp = useCallback(async () => {
    const winning = task?.winningApplicationId
    if (!winning) return
    setBusyId('top-up')
    try {
      const summary = await topUpExtraCostEscrow(winning)
      setExtraCost(summary)
      if (summary.checkoutUrl) {
        setTopUp({ url: summary.checkoutUrl, amount: summary.deltaNeeded })
      } else if (summary.deltaNeeded > 0) {
        toast.danger('Chưa tạo được link thanh toán, kéo xuống để tải lại rồi thử lại.')
      } else {
        toast.success('Khoản phát sinh đã được thanh toán đủ.')
      }
    } catch (err) {
      toast.danger(err instanceof ApiError ? err.message : 'Thanh toán thất bại, thử lại sau.')
    } finally {
      setBusyId(null)
    }
  }, [task?.winningApplicationId])

  const choose = (app: TaskApplicationDetailResponse) => {
    if (!taskId) return
    const name = app.taskerName ?? 'người này'
    // Gio hen da qua/cach hien tai chua toi task_min_lead_minutes -> bao ngay, khong goi API (2026-11-13, khop BE confirm()/selectable).
    if (task && isScheduleTooSoon(task.scheduledAt, minLeadMinutes)) {
      toast.danger(`Giờ hẹn đã qua hoặc còn chưa tới ${formatLead(minLeadMinutes)} — sửa giờ hẹn của công việc rồi chọn người này.`)
      return
    }
    // FULL_ESCROW: confirm() chi tao booking o PENDING_ESCROW, viec van OPEN va cac ung vien khac van PENDING cho
    // den khi Poster thanh toan xong qua PayOS (webhook bao escrow HELD moi thuc su giao viec/tu choi nhung nguoi
    // con lai - xem finalizeAfterEscrowHeld(), BE) - dieu huong sang man thanh toan ngay sau khi confirm() tra ve.
    // FEE_ONLY_ESCROW: giu tien + giao viec dong bo ngay trong confirm(), khong co man thanh toan nao.
    const pick = (method: PaymentMethod) => {
      setBusyId(app.id)
      confirmApplication(taskId, app.id, method)
        .then((result) => {
          if (result.paymentMethod === 'FULL_ESCROW') {
            navigation.navigate('PosterEscrowPayment', { taskId, applicationId: app.id })
          } else {
            toast.success('Đã giao việc cho Tasker này.')
          }
          void loadDetail()
        })
        .catch((err) => toast.danger(err instanceof ApiError ? err.message : 'Chọn người làm thất bại, thử lại sau.'))
        .finally(() => setBusyId(null))
    }
    // Kiem tra trung gio TRUOC khi hien lua chon phuong thuc: bao toast ngay, khong mo hop thoai (2026-11-08).
    setBusyId(app.id)
    checkCandidateSelectable(taskId, app.id)
      .then(() => {
        confirmAlert(
          `Chọn ${name}?`,
          'Chọn cách thanh toán. Giữ 100% qua hệ thống cần bạn thanh toán ngay qua PayOS trước khi việc được giao chính thức; chỉ giữ phí nền tảng thì giao việc ngay, phần còn lại bạn trả trực tiếp cho Tasker khi xong việc.',
          [
            { text: 'Để sau', style: 'cancel' },
            { text: 'Chỉ giữ phí nền tảng', onPress: () => pick('FEE_ONLY_ESCROW') },
            { text: 'Giữ 100% qua hệ thống', onPress: () => pick('FULL_ESCROW') },
          ],
        )
      })
      .catch((err) => toast.danger(err instanceof ApiError ? err.message : 'Không kiểm tra được ứng viên này, thử lại sau.'))
      .finally(() => setBusyId(null))
  }

  const reject = (app: TaskApplicationDetailResponse) => {
    if (!taskId) return
    confirmAlert('Từ chối ứng viên?', `${app.taskerName ?? 'Ứng viên'} sẽ nhận được thông báo.`, [
      { text: 'Để sau', style: 'cancel' },
      { text: 'Từ chối', style: 'destructive', onPress: () => void run(app.id, () => rejectApplication(taskId, app.id), 'Từ chối thất bại, thử lại sau.', 'Đã từ chối ứng viên này.') },
    ])
  }

  /**
   * Thu hoi loi moi Tasker chua phan hoi - hanh dong dung thay cho "Tu choi" o nhanh loi moi (BE
   * reject() bat buoc status=PENDING). Noi ro "van moi lai duoc" vi INVITE_REVOKED khong chan
   * moi lai (khac han Tasker tu choi). Port khoi tuong duong o TaskDetailPage.tsx (web).
   */
  const revoke = (app: TaskApplicationDetailResponse) => {
    if (!taskId) return
    confirmAlert(
      'Thu hồi lời mời?',
      `${app.taskerName ?? 'Tasker'} sẽ nhận được thông báo và cuộc trò chuyện của lời mời này sẽ đóng lại. Bạn vẫn có thể mời lại người này sau.`,
      [
        { text: 'Để sau', style: 'cancel' },
        {
          text: 'Thu hồi',
          style: 'destructive',
          onPress: () => void run(`${app.id}:revoke`, () => revokeInvite(taskId, app.id), 'Thu hồi lời mời thất bại, thử lại sau.', 'Đã thu hồi lời mời.'),
        },
      ],
    )
  }

  const respondProposal = (app: TaskApplicationDetailResponse, kind: 'accept' | 'reject' | 'withdraw') => {
    const act = async () => {
      const messageId = await findOpenProposalMessageId(app.id)
      if (!messageId) throw new ApiError('Không tìm được đề xuất này, kéo để tải lại rồi thử lại.')
      if (kind === 'accept') await acceptPriceProposal(app.id, messageId)
      else if (kind === 'reject') await rejectPriceProposal(app.id, messageId)
      else await withdrawPriceProposal(app.id, messageId)
    }
    const successByKind = {
      accept: `Đã đồng ý ${formatVnd(app.pendingProposalAmount ?? 0)}.`,
      reject: 'Đã từ chối đề xuất.',
      withdraw: 'Đã thu hồi đề xuất.',
    }
    void run(`${app.id}:${kind}`, act, 'Thao tác thất bại, thử lại sau.', successByKind[kind])
  }

  const submitCancel = () => {
    if (!taskId) return
    const reason = cancelReason.trim()
    if (!reason) {
      setCancelReasonError(true)
      return
    }
    setCancelOpen(false)
    void run('cancel', () => cancelTask(taskId, reason), 'Không huỷ được công việc. Kiểm tra mạng rồi thử lại.', 'Đã huỷ công việc.')
    setCancelReason('')
  }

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

  if (!task) {
    return (
      <SafeAreaView style={styles.container} edges={['top', 'bottom', 'left', 'right']}>
        <View style={styles.content}>
          <Alert tone="danger" title="Không tải được chi tiết">{error}</Alert>
          <Button onPress={() => navigation.goBack()}>Quay lại</Button>
        </View>
      </SafeAreaView>
    )
  }

  const step = lifecycleStepFor(task.status, task.awaitingCompletionConfirm)
  const summary = posterNeedsAction(task) ? needsActionSummary(task) : null
  const sorted = [...applications].sort((a, b) => Number(b.hasBooking) - Number(a.hasBooking) || applicantAttentionTier(b) - applicantAttentionTier(a))
  const amount = task.finalAmount ?? task.budgetAmount
  // INVITE_REVOKED: loi moi chinh Poster da thu hoi - khong con lam gi duoc nua nen gom vao nhom
  // dong (truoc day khong co trong danh sach nay lan ENDED_APPLICANT_STATUSES, nen the van nam o
  // danh sach chinh voi badge mac dinh "Đã nhận").
  const CLOSED = ['WITHDRAWN', 'REJECTED', 'REJECTED_AUTO', 'DECLINED', 'INVITE_EXPIRED', 'INVITE_REVOKED', 'CANCELLED']
  const closedApps = sorted.filter((a) => !a.hasBooking && CLOSED.includes(a.status))
  const liveApps = sorted.filter((a) => !closedApps.includes(a))
  const shownApps = showClosed ? sorted : liveApps
  const offers = liveApps.map((a) => a.agreedPriceAmount ?? a.pendingProposalAmount).filter((v): v is number => v != null)
  const tcs = task.timeChangeSummary
  // Don thang cua viec da giao / hoan tat - co thi khoi ung vien doi thanh the "Tasker nhan viec".
  const assignedWinner = ['ASSIGNED', 'COMPLETED', 'CLOSED'].includes(task.status) && winningApp?.hasBooking ? winningApp : null

  return (
    <SafeAreaView style={styles.container} edges={['top', 'left', 'right']}>
      <ScrollView
        ref={scrollRef}
        contentContainerStyle={styles.scrollContent}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={() => void handleRefresh()} colors={[colors.brand]} tintColor={colors.brand} />}
      >
        <Pressable onPress={() => navigation.goBack()} hitSlop={12} style={styles.backRow}>
          <Feather name="arrow-left" size={22} color={colors.textTitle} />
          <Text style={styles.backText}>Việc của tôi</Text>
        </Pressable>

        {error ? <Alert tone="danger" title="Không làm mới được">{error}</Alert> : null}

        <Card>
          <View style={styles.cardGap}>
            <View style={styles.badgeRow}>
              <Badge tone={TASK_STATUS_TONE[task.status]}>{TASK_STATUS_LABEL[task.status]}</Badge>
              {task.status === 'OPEN' && task.urgent ? <UrgentBadge /> : null}
              <Text style={styles.muted}>Đăng {formatDateTime(task.createdAt)}</Text>
            </View>
            <View>
              <Text style={styles.category}>{task.categoryName}</Text>
              <Text style={styles.taskTitle}>{task.title}</Text>
            </View>

            {task.status === 'REJECTED' && task.rejectionReason ? (
              <Alert tone="danger" title="Lý do công việc bị từ chối">{task.rejectionReason}</Alert>
            ) : null}
            {task.status === 'CANCELLED' && task.cancelReason ? (
              <Alert tone="info" title="Lý do huỷ công việc">{task.cancelReason}</Alert>
            ) : null}
            {/* Viec OPEN da qua gio hen (2026-11-13): chua chon duoc Tasker theo gio cu, phai sua gio hen hoac huy truoc khi het an han. */}
            {task.scheduledAt && isTaskOverdue(task) ? (
              <Alert tone="warning" title="Công việc đã quá giờ hẹn">
                {overdueNoticeText({ ...task, scheduledAt: task.scheduledAt }, graceHours)}
              </Alert>
            ) : null}
            {task.status === 'EXPIRED' ? (
              <Alert tone="info" title="Việc đã hết hạn">
                Việc tự đóng vì đã quá giờ hẹn mà chưa chọn người làm, các cuộc trò chuyện chỉ còn để xem lại. Bạn có thể đăng lại việc này với giờ hẹn mới.
              </Alert>
            ) : null}
            {summary ? <Alert tone={summary.tone} title="Cần bạn xử lý">{summary.message}</Alert> : null}

            {step != null ? <LifecycleTracker current={step} /> : null}

            <View style={styles.amountRow}>
              <Text style={styles.sectionLabel}>
                {task.finalAmount != null ? 'Chi phí đã chốt' : task.budgetAmount != null ? 'Ngân sách ban đầu' : 'Ngân sách'}
              </Text>
              <Text style={amount != null ? styles.amount : styles.muted}>{formatBudget(amount)}</Text>
            </View>

            <View style={styles.actions}>
              {/* Da giao viec (co booking): nut nhan tin nam canh "Chi tiet cong viec" (2026-11-08, dong bo web). */}
              {flow.active ? (
                <View style={{ flex: 1 }}>
                  <Button variant="secondary" onPress={openWinningChat} icon={<Feather name="message-square" size={16} color={colors.brand} />}>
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
            {isPosterCancellable(task.status) ? (
              <Button variant="danger" onPress={() => { setCancelReasonError(false); setCancelOpen(true) }} loading={busyId === 'cancel'} disabled={busyId !== null}
                icon={<Feather name="trash-2" size={16} color={colors.textOnBrand} />}>
                Huỷ công việc
              </Button>
            ) : null}
          </View>
        </Card>

        <PostAssignmentBody flow={flow} />

        {/* Rail phai cua web, xep thanh the trong luong chinh. */}
        {task.status === 'OPEN' || task.status === 'PENDING_REVIEW' ? (
          <Card tone="money">
            <View style={styles.cardGap}>
              <View style={styles.labelRow}>
                <Feather name="credit-card" size={15} color={colors.moneyStrong} />
                <Text style={styles.moneyLabel}>{task.budgetAmount != null ? 'Ngân sách ban đầu' : 'Ngân sách'}</Text>
              </View>
              <Text style={styles.moneyBig}>{formatBudget(task.budgetAmount)}</Text>
              <Text style={styles.muted}>
                Đây là mức bạn đặt lúc đăng việc. Ứng viên có thể ứng tuyển theo ngân sách này hoặc đề xuất mức khác; giá chốt cuối cùng là giá bạn chọn khi giao việc.
              </Text>
              {offers.length > 0 ? (
                <>
                  <View style={styles.dashed} />
                  <MoneyLine label="Đề nghị thấp nhất" value={formatVnd(Math.min(...offers))} />
                  <MoneyLine label="Đề nghị cao nhất" value={formatVnd(Math.max(...offers))} />
                </>
              ) : null}
              <Alert tone="info" title="Chốt số tách khỏi giao việc">
                Thương lượng giá diễn ra trong tin nhắn với từng ứng viên; bạn chỉ chốt khi bấm "Chọn người này". Phí nền tảng được tính trên giá chốt.
              </Alert>
            </View>
          </Card>
        ) : task.status === 'CANCELLED' || task.status === 'REJECTED' || task.status === 'EXPIRED' ? (
          <Card tone="sunken">
            <View style={styles.cardGap}>
              <Text style={styles.moneyLabel}>Không có khoản nào</Text>
              <Text style={[styles.moneyBig, { color: colors.textMuted }]}>0 đ</Text>
              <Text style={styles.muted}>
                {task.status === 'REJECTED'
                  ? 'Việc không được duyệt nên không có khoản nào được lưu trên hệ thống.'
                  : task.status === 'EXPIRED'
                    ? 'Việc đã hết hạn khi chưa chọn người làm nên không có khoản nào được lưu trên hệ thống hay bị thu phí.'
                    : 'Việc đã huỷ nên không có khoản nào được lưu trên hệ thống hay bị thu phí.'}
              </Text>
            </View>
          </Card>
        ) : (
          <PosterPaymentCard
            assigned={task.status === 'ASSIGNED'}
            summary={extraCost}
            fallbackAmount={task.finalAmount ?? task.budgetAmount}
            busyId={busyId}
            onTopUp={() => void handleTopUp()}
            onApprove={(id) => void run(id, () => approveExtraCostBatch(task.winningApplicationId!, id), 'Thao tác thất bại, thử lại sau.', 'Đã đồng ý khoản chi phí phát sinh.')}
            onReject={(id) => void run(id, () => rejectExtraCostBatch(task.winningApplicationId!, id), 'Thao tác thất bại, thử lại sau.', 'Đã từ chối khoản chi phí phát sinh.')}
          />
        )}

        <TaskInfoModal
          visible={infoOpen}
          onClose={() => setInfoOpen(false)}
          title={task.title}
          subtitle={task.categoryName}
          description={task.description}
          imageUrls={task.imageUrls}
          rows={[
            { label: 'Địa chỉ', value: task.addressText },
            ...(task.locationType ? [{ label: 'Loại địa điểm', value: LOCATION_TYPE_LABEL[task.locationType] ?? task.locationType }] : []),
            ...(task.arrivalNotes ? [{ label: 'Lưu ý khi tới nơi', value: task.arrivalNotes }] : []),
            { label: 'Tình trạng vật tư', value: SUPPLIES_LABEL[task.suppliesStatus] ?? task.suppliesStatus },
            ...(task.suppliesNote ? [{ label: 'Mô tả thêm về vật tư', value: task.suppliesNote }] : []),
            { label: task.finalAmount != null ? 'Chi phí đã chốt' : task.budgetAmount != null ? 'Ngân sách ban đầu' : 'Ngân sách', value: formatBudget(task.finalAmount ?? task.budgetAmount) },
            { label: 'Thời gian mong muốn', value: task.scheduledAt ? formatDateTime(task.scheduledAt) : 'Chưa xác định' },
            { label: 'Đăng lúc', value: formatDateTime(task.createdAt) },
          ]}
        />
        {editOpen ? (
          <EditTaskModal task={task} visible onClose={() => setEditOpen(false)} onSaved={() => void loadDetail()} />
        ) : null}

        {/* Da giao viec: thay danh sach ung vien bang the "Tasker nhan viec" kem so dien thoai (giong TaskDetailPage.tsx web). */}
        {assignedWinner ? (
          <AssignedPartyCard
            title="Tasker nhận việc"
            name={assignedWinner.taskerName ?? 'Tasker'}
            avatarUrl={assignedWinner.taskerAvatarUrl}
            accountId={assignedWinner.taskerId}
            viewerRole="POSTER"
          />
        ) : (
        <View onLayout={(e) => { applicantsSectionY.current = e.nativeEvent.layout.y }}>
        <Card>
          <View style={styles.cardGap}>
            <Text style={styles.sectionTitle}>{task.status === "CANCELLED" || task.status === "REJECTED" ? `Người từng quan tâm (${applications.length})` : `Ứng viên (${liveApps.length})`}</Text>

            {/* UC09: task con mo thi cho mo danh sach Tasker AI goi y de Poster chu dong moi, khong doi ung vien tu ung tuyen. */}
            {task.status === 'OPEN' ? (
              <Button
                variant="secondary"
                icon={<Feather name="zap" size={18} color={colors.brand} />}
                onPress={() => navigation.navigate('PosterSuggestedTaskers', { taskId: task.id })}
              >
                Mời Tasker gợi ý
              </Button>
            ) : null}

            {tcs ? (
              <Alert tone="info" title="Bạn đã đổi thời gian mong muốn">
                {`${tcs.fromScheduledAt ? formatDateTime(tcs.fromScheduledAt) : 'Chưa xác định'} → ${tcs.toScheduledAt ? formatDateTime(tcs.toScheduledAt) : 'Chưa xác định'}. ${tcs.waitingCount} chờ xác nhận lại · ${tcs.reconfirmedCount} đã đồng ý · ${tcs.withdrawnCount} đã rút.`}
              </Alert>
            ) : null}

            {shownApps.length === 0 && closedApps.length === 0 ? (
              <View style={styles.empty}>
                <Feather name="users" size={32} color={colors.textFaint} />
                <Text style={styles.muted}>Chưa có ứng viên nào</Text>
              </View>
            ) : (
              shownApps.map((app) => {
                // Dang cho Poster thanh toan escrow (booking PENDING_ESCROW) - hasBooking da true nhung chua giao
                // viec thuc su, can badge rieng + nut quay lai man thanh toan (khop isPendingEscrow TaskCandidatesPage.tsx web).
                const isPendingEscrow = app.bookingStatus === 'PENDING_ESCROW'
                // Lan truoc da chon nhung het han thanh toan ma chua tra (escrow FAILED, khong bi tru tien) - booking do
                // da CANCELLED nen hasBooking tro lai false va status van PENDING, Poster chon lai duoc ung vien nay
                // (khop isEscrowExpired web - co y KHONG dua vao isApplicantEnded/isApplicantActionable).
                const isEscrowExpired = app.bookingStatus === 'CANCELLED' && app.escrowStatus === 'FAILED'
                const badge = isPendingEscrow
                  ? { label: 'Chờ bạn thanh toán', tone: 'warning' as const }
                  : isEscrowExpired
                    ? { label: 'Lần trước chưa thanh toán kịp', tone: 'neutral' as const }
                    : applicantStatusBadge(app)
                // Ung vien da roi khoi vong doi: khong hien banner/de xuat cho quyet dinh (khop web).
                const ended = isApplicantEnded(app)
                const banner = ended ? null : applicantBanner(app)
                const canChat = app.status !== 'REJECTED_AUTO' && app.status !== 'CANCELLED'
                // Loi moi Poster da gui, Tasker chua tra loi: khong chon va khong tu choi duoc
                // (ca 2 API doi status=PENDING) - the van ve du khoi thuong luong gia, rieng
                // "Chon nguoi nay" hien DISABLED kem ly do, va thay "Tu choi" bang "Thu hoi loi
                // moi" (khop nhanh isOpenInvite cua web TaskCandidatesPage.tsx).
                const openInvite = isOpenInvite(app)
                // Het han thi tien trinh nen BE se doi sang INVITE_EXPIRED, nhung giua 2 lan quet
                // don van INVITED voi expiresAt da qua: noi thang "Đã quá hạn phản hồi".
                const inviteRemaining = openInvite ? formatInviteRemaining(app.expiresAt) : null
                const scheduleTooSoon = task ? isScheduleTooSoon(task.scheduledAt, minLeadMinutes) : false
                return (
                  <View
                    key={app.id}
                    style={[styles.applicant, app.hasBooking && styles.applicantChosen, app.id === focusApplicationId && styles.applicantFocused]}
                    onLayout={(e) => handleApplicantLayout(app.id, e.nativeEvent.layout.y)}
                  >
                    {/* Hang dau: avatar, ten + gio ung tuyen + nhan trang thai, nut tron nhan tin o goc phai. */}
                    <View style={styles.applicantHeader}>
                      <CounterpartAvatarButton accountId={app.taskerId} viewerRole="POSTER" name={app.taskerName ?? 'Tasker'} src={app.taskerAvatarUrl} size={44} />
                      <View style={styles.applicantInfo}>
                        <Text style={styles.taskerName} numberOfLines={1}>{app.taskerName ?? 'Người dùng'}</Text>
                        <Text style={styles.muted} numberOfLines={1}>
                          {`${app.status === 'INQUIRING' ? 'Hỏi thêm lúc' : openInvite ? 'Đã mời lúc' : 'Ứng tuyển lúc'} ${formatDateTime(app.createdAt)}`}
                        </Text>
                        {openInvite ? (
                          <Text style={[styles.muted, !inviteRemaining && styles.overdueText]} numberOfLines={1}>
                            {inviteRemaining ? `Hạn phản hồi ${inviteRemaining}` : 'Đã quá hạn phản hồi'}
                          </Text>
                        ) : null}
                        <View style={styles.badgeRow}><Badge tone={badge.tone}>{badge.label}</Badge></View>
                      </View>
                      {canChat ? (
                        <Pressable
                          onPress={() => navigation.navigate('ChatDetail', { applicationId: app.id })}
                          style={({ pressed }) => [styles.chatIconBtn, pressed && styles.pressed]}
                          accessibilityRole="button"
                          accessibilityLabel={`Nhắn tin ${app.taskerName ?? 'ứng viên'}`}
                          hitSlop={4}
                        >
                          <Feather name="message-square" size={20} color={colors.brand} />
                        </Pressable>
                      ) : null}
                    </View>

                    {fits.get(app.taskerId) ? <TaskerFitBar fit={fits.get(app.taskerId)!} taskerName={app.taskerName ?? 'Tasker'} /> : null}

                    {banner ? <Alert tone={banner.tone} title={banner.lines.join('\n')} /> : null}

                    {app.message ? (
                      <View style={styles.messageQuote}>
                        <Text style={styles.bodyText} numberOfLines={4}>{app.message}</Text>
                      </View>
                    ) : null}

                    {app.proposedArrivalText ? <InfoRow icon="clock" label="Dự kiến tới" value={app.proposedArrivalText} /> : null}
                    {/* Muc gia dang ap dung cho ung vien nay, ghi RO ai de xuat (dong bo khoi gia o goc
                        phai the ung vien ben web): da dong y -> dong "Gia da dong y"; dang co de xuat
                        cho -> "Tasker de xuat"/"Ban da de xuat"; chua co gi -> theo ngan sach da dang. */}
                    {app.agreedPriceAmount != null ? (
                      <InfoRow icon="check-circle" label="Giá đã đồng ý · cả hai đã đồng ý" value={formatVnd(app.agreedPriceAmount)} />
                    ) : app.pendingProposalAmount != null ? (
                      <InfoRow
                        icon="tag"
                        label={app.pendingProposalProposedBy === 'TASKER'
                          ? `${app.taskerName ?? 'Tasker'} đề xuất · chờ bạn quyết định`
                          : 'Bạn đã đề xuất · đang chờ Tasker phản hồi'}
                        value={formatVnd(app.pendingProposalAmount)}
                      />
                    ) : !ended && task.budgetAmount != null ? (
                      <InfoRow icon="tag" label="Giá chốt (theo ngân sách)" value={formatVnd(task.budgetAmount)} />
                    ) : null}
                    {app.pendingProposalAmount != null && task.status === 'OPEN' && !ended ? (
                      app.pendingProposalProposedBy === 'TASKER' ? (
                        <Alert
                          tone="warning"
                          title="Chờ bạn phản hồi"
                          footer={(
                            <View style={styles.proposalBox}>
                              <Button onPress={() => respondProposal(app, 'accept')} loading={busyId === `${app.id}:accept`} disabled={busyId !== null}
                                icon={<Feather name="check" size={16} color={colors.textOnBrand} />}>
                                {`Đồng ý ${formatVnd(app.pendingProposalAmount)}`}
                              </Button>
                              <Button variant="secondary" onPress={() => respondProposal(app, 'reject')} loading={busyId === `${app.id}:reject`} disabled={busyId !== null}>
                                Từ chối đề xuất
                              </Button>
                            </View>
                          )}
                        >
                          {`${app.taskerName ?? 'Tasker'} đã đề xuất ${formatVnd(app.pendingProposalAmount)}.`}
                        </Alert>
                      ) : (
                        <Alert
                          tone="info"
                          title={`Bạn đề xuất ${formatVnd(app.pendingProposalAmount)}`}
                          footer={(
                            <Button variant="secondary" onPress={() => respondProposal(app, 'withdraw')} loading={busyId === `${app.id}:withdraw`} disabled={busyId !== null}>
                              Thu hồi đề xuất
                            </Button>
                          )}
                        >
                          Đang chờ Tasker phản hồi.
                        </Alert>
                      )
                    ) : null}

                    {/* Hanh dong thuong luong gia ngay tren the (dong bo web TaskCandidatesPage.tsx, bao
                        cao nguoi dung 2026-11-25): truoc day sau khi Tu choi de xuat cua Tasker, Poster
                        khong con duong nao dua ra muc khac hay xem lai cac muc da tra - phai vao chat.
                        "De xuat gia" chi hien khi KHONG co de xuat nao dang cho xu ly va ung vien chua
                        roi vong doi (khop dieu kien cua nut tuong duong ben web). */}
                    <View style={styles.negotiateRow}>
                      {!ended && app.pendingProposalAmount == null && task.status === 'OPEN' ? (
                        <View style={{ flex: 1 }}>
                          <Button variant="secondary" disabled={busyId !== null}
                            onPress={() => setProposeFor({ id: app.id, name: app.taskerName ?? 'Tasker' })}
                            icon={<Feather name="tag" size={16} color={colors.brand} />}>
                            Đề xuất giá
                          </Button>
                        </View>
                      ) : null}
                      <View style={{ flex: 1 }}>
                        <Button variant="ghost"
                          onPress={() => setHistoryFor({ id: app.id, name: app.taskerName ?? 'Tasker' })}
                          icon={<Feather name="clock" size={16} color={colors.brand} />}>
                          Lịch sử giá
                        </Button>
                      </View>
                    </View>

                    {/* Da chon nhung chua thanh toan xong - nut quay lai man thanh toan thay vi khong co hanh dong nao (khop web). */}
                    {task.status === 'OPEN' && isPendingEscrow ? (
                      <Button onPress={() => navigation.navigate('PosterEscrowPayment', { taskId, applicationId: app.id })}
                        icon={<Feather name="credit-card" size={16} color={colors.textOnBrand} />}>
                        Tiếp tục thanh toán
                      </Button>
                    ) : null}

                    {/* Nhanh loi moi cung ve khoi quyet dinh nay (khop dieu kien (isSelectableStatus ||
                        isOpenInvite) cua web): "Chon nguoi nay" hien ra nhung khoa, de Poster thay
                        truoc buoc ke tiep thay vi tuong la phai vao cho khac tim. */}
                    {task.status === 'OPEN' && (isApplicantActionable(app) || openInvite) ? (
                      <>
                        {/* Vi sao "Chon nguoi nay" dang khoa / gia nao se duoc chot - khop khoi chu
                            canh nut ben web. Loi moi chua tra loi xet TRUOC cac ly do con lai: don
                            INVITED thuong cung chua co gia hai ben dong y, de nhanh cuoi tra loi se
                            noi sai thanh "chua thoa thuan gia" trong khi viec can doi la Tasker nhan
                            loi moi. */}
                        <Text style={styles.muted}>
                          {openInvite
                            ? `${app.taskerName ?? 'Tasker'} chưa nhận lời mời — chọn được ngay sau khi họ nhận.`
                            : app.pendingProposalAmount != null
                              ? 'Đang có một đề xuất giá chờ xử lý.'
                              : task.scheduledAt == null
                                ? 'Công việc chưa có thời gian mong muốn — sửa công việc để thêm trước khi chọn.'
                                : scheduleTooSoon
                                  ? `Giờ hẹn đã qua hoặc còn chưa tới ${formatLead(minLeadMinutes)} — sửa giờ hẹn của công việc rồi chọn người.`
                                  : app.agreedPriceAmount == null && task.budgetAmount != null
                                    ? `Giá chốt: ${formatVnd(task.budgetAmount)} theo ngân sách đã đăng. Tasker không phải xác nhận lại giá này.`
                                    : 'Chọn người này sẽ tạo booking và chuyển sang bước thanh toán.'}
                        </Text>
                        {/* Nut quyet dinh: "Chon nguoi nay" rong hon va noi bat. Bo icon de chu 2 nut du cho, khong bi tu
                            thu nho (truoc "Tu choi" o cot 1/3 co icon bi thu chu rat nho). */}
                        <View style={styles.actions}>
                          <View style={styles.rejectCol}>
                            {openInvite ? (
                              /* BE reject() bat buoc status=PENDING nen "Tu choi" mot don INVITED chi
                                 an loi - hanh dong dung la thu hoi loi moi (khong chan moi lai sau). */
                              <Button variant="danger" onPress={() => revoke(app)} loading={busyId === `${app.id}:revoke`} disabled={busyId !== null}>
                                Thu hồi lời mời
                              </Button>
                            ) : (
                              <Button variant="secondary" onPress={() => reject(app)} disabled={busyId !== null}>
                                Từ chối
                              </Button>
                            )}
                          </View>
                          <View style={styles.chooseCol}>
                            <Button
                              onPress={() => choose(app)}
                              loading={busyId === app.id}
                              disabled={busyId !== null || openInvite || app.pendingProposalAmount != null || task.scheduledAt == null || scheduleTooSoon}
                            >
                              Chọn người này
                            </Button>
                          </View>
                        </View>
                      </>
                    ) : null}
                  </View>
                )
              })
            )}
            {closedApps.length > 0 ? (
              <Button variant="ghost" onPress={() => setShowClosed((v) => !v)}>
                {showClosed ? 'Ẩn ứng viên đã rút, bị từ chối' : `${closedApps.length} ứng viên đã rút, bị từ chối`}
              </Button>
            ) : null}
          </View>
        </Card>
        </View>
        )}
      </ScrollView>
      {flow.active ? <PostAssignmentActionBar flow={flow} /> : isPosterCancellable(task.status) || (task.status === 'ASSIGNED' && task.winningApplicationId) ? (
        <StickyActionBar>
          {isPosterCancellable(task.status) ? (
            <View style={styles.barItem}>
              <Button variant="secondary" onPress={() => setEditOpen(true)} disabled={busyId !== null}
                icon={<Feather name="edit-2" size={16} color={colors.brand} />}>
                Sửa việc
              </Button>
            </View>
          ) : null}
          {task.status === 'ASSIGNED' && task.winningApplicationId ? (
            <View style={styles.barItem}>
              <Button onPress={() => navigation.navigate('ChatDetail', { applicationId: task.winningApplicationId! })}
                icon={<Feather name="message-square" size={16} color={colors.textOnBrand} />}>
                {`Nhắn ${task.taskerName ?? 'Tasker'}`}
              </Button>
            </View>
          ) : null}
        </StickyActionBar>
      ) : null}

      <Modal visible={cancelOpen} transparent animationType="fade" onRequestClose={() => setCancelOpen(false)}>
        <KeyboardSafeView style={styles.modalBackdrop}>
          <View style={styles.modalCard}>
            <Text style={styles.sectionTitle}>Xác nhận huỷ công việc</Text>
            <Alert tone="danger" title="Không thể hoàn tác">
              {`Công việc sẽ chuyển sang "Đã huỷ". ${task.pendingApplicantCount > 0 ? `${task.pendingApplicantCount} người đang chờ bạn xác nhận sẽ` : 'Mọi người đang ứng tuyển/hỏi thêm sẽ'} nhận được thông báo và hội thoại liên quan sẽ đóng lại.`}
            </Alert>
            <View style={{ gap: spacing.sp1 }}>
              <Text style={styles.sectionLabel}>Lý do huỷ *</Text>
              <TextInput
                style={[styles.reasonInput, cancelReasonError && styles.reasonInputError]}
                value={cancelReason}
                onChangeText={(v) => { setCancelReason(v); setCancelReasonError(false) }}
                multiline
                maxLength={500}
                placeholder="Ví dụ: Tôi đã tự giải quyết được công việc này."
                placeholderTextColor={colors.textFaint}
              />
              {cancelReasonError ? <Text style={styles.errorText}>Vui lòng nhập lý do huỷ công việc.</Text> : null}
            </View>
            <View style={styles.actions}>
              <View style={{ flex: 1 }}><Button variant="secondary" onPress={() => setCancelOpen(false)}>Để sau</Button></View>
              <View style={{ flex: 1 }}><Button variant="danger" onPress={submitCancel}>Huỷ việc</Button></View>
            </View>
          </View>
        </KeyboardSafeView>
      </Modal>

      {/* Thuong luong gia ngay tai danh sach ung vien: gui muc khac (ke ca sau khi da tu choi de xuat
          cua Tasker) va xem lai toan bo cac muc hai ben da tra qua. Sheet tu bao loi va chi dong khi
          gui thanh cong, nen o day cu de loi nem ra. */}
      {proposeFor ? (
        <PriceProposalSheet
          visible
          onClose={() => setProposeFor(null)}
          onSubmit={async (amountVnd, note) => {
            await createPriceProposal(proposeFor.id, amountVnd, note || undefined)
            toast.success(`Đã gửi đề xuất ${formatVnd(amountVnd)} tới ${proposeFor.name}.`)
            await loadDetail()
          }}
        />
      ) : null}
      {historyFor ? (
        <PriceHistoryModal
          visible
          applicationId={historyFor.id}
          taskerName={historyFor.name}
          onClose={() => setHistoryFor(null)}
        />
      ) : null}

      {topUp ? (
        <PayOSCheckoutModal
          url={topUp.url}
          amount={topUp.amount}
          successNote="Khoản phát sinh đã được ghi nhận và giữ trên hệ thống cùng với giá đã chốt. Quay lại ứng dụng, số tiền sẽ tự cập nhật trong vài giây."
          onClose={() => { setTopUp(null); void loadDetail() }}
        />
      ) : null}
    </SafeAreaView>
  )
}

function InfoRow({ icon, label, value }: { icon: keyof typeof Feather.glyphMap; label: string; value: string }) {
  return (
    <View style={styles.infoRow}>
      <Feather name={icon} size={16} color={colors.textMuted} style={{ marginTop: 2 }} />
      <View style={{ flex: 1 }}>
        <Text style={styles.sectionLabel}>{label}</Text>
        <Text style={styles.bodyText}>{value}</Text>
      </View>
    </View>
  )
}

/**
 * The tien cua viec da giao / hoan tat - gop the "Tong ban phai tra" va the "Tien & chi phi phat sinh" cu thanh 1,
 * bo cuc theo rail "Tong ban phai tra" cua TaskDetailPage.tsx (web): so lon, loi giai thich, gach dut, cac dong gia da
 * chot / phat sinh da dong y / con phai tra them. Giu tai cho nut Thanh toan (khi thieu tien giu) va duyet dot phat sinh
 * dang cho. summary chua tai xong thi hien fallbackAmount (gia chot / ngan sach).
 */
function PosterPaymentCard({ assigned, summary, fallbackAmount, busyId, onTopUp, onApprove, onReject }: {
  assigned: boolean
  summary: ExtraCostMoneySummaryResponse | null
  fallbackAmount: number | null
  busyId: string | null
  onTopUp: () => void
  onApprove: (batchId: string) => void
  onReject: (batchId: string) => void
}) {
  const pending = assigned ? summary?.pendingBatch ?? null : null
  // Don tra tien mat (FEE_ONLY_ESCROW, dong bo web TaskDetailPage) - he thong khong giu gi, khong co "da tam giu"/"con phai tra them".
  const isCash = summary?.paymentMethod === 'FEE_ONLY_ESCROW'
  return (
    <Card tone="money">
      <View style={styles.cardGap}>
        <View style={styles.labelRow}>
          <Feather name={isCash ? 'dollar-sign' : 'lock'} size={15} color={colors.moneyStrong} />
          <Text style={styles.moneyLabel}>
            {isCash
              ? (assigned ? 'Bạn sẽ trả' : 'Bạn đã trả')
              : (assigned ? 'Tổng bạn phải trả' : 'Tổng đã thanh toán')}
          </Text>
        </View>
        <Text style={styles.moneyBig}>{formatBudget(summary?.requiredTotal ?? fallbackAmount)}</Text>
        <Text style={styles.muted}>
          {isCash
            ? 'Bạn trả trực tiếp cho tasker khi xong việc, hệ thống không giữ khoản này.'
            : assigned
              ? 'Tiền được giữ trên hệ thống đến khi bạn xác nhận hoàn tất. Không khoản nào bị trừ trước đó.'
              : 'Đã chuyển cho tasker khi bạn xác nhận hoàn tất.'}
        </Text>

        {summary && isCash ? (
          <>
            <View style={styles.dashed} />
            <MoneyLine label="Giá đã chốt" value={formatVnd(summary.feeBaseAmount)} strong />
          </>
        ) : summary ? (
          <>
            <View style={styles.dashed} />
            <MoneyLine label="Giá đã chốt · đã lưu trên hệ thống" value={formatVnd(summary.feeBaseAmount)} />
            {/* Chi batch da XAC NHAN GIA THUC TE moi cong vao tong (mo hinh khoang gia, 2026-10-31) -
                batch moi duoc duyet khoang gia van dang cho Tasker mua & xac nhan, hien rieng ben duoi. */}
            <MoneyLine label="Phát sinh đã xác nhận giá" value={`+${formatVnd(summary.confirmedExtraTotal)}`} />
            {summary.approvedBatches.map((b) => (
              <MoneyLine
                key={b.id}
                label={`Đợt ${b.batchNo} · đã duyệt khoảng giá, chờ tasker xác nhận`}
                value={`+${formatVnd(b.totalMinAmount)} – ${formatVnd(b.totalMaxAmount)}`}
              />
            ))}
            {assigned ? (
              <>
                <View style={styles.hairline} />
                <MoneyLine label="Còn phải trả thêm" value={formatVnd(summary.deltaNeeded)} strong />
              </>
            ) : null}
          </>
        ) : null}

        {!isCash && assigned && summary && summary.deltaNeeded > 0 ? (
          <Button onPress={onTopUp} loading={busyId === 'top-up'} disabled={busyId !== null}
            icon={<Feather name="credit-card" size={16} color={colors.textOnBrand} />}>
            {`Thanh toán ${formatVnd(summary.deltaNeeded)}`}
          </Button>
        ) : null}

        {pending ? (
          <View style={styles.pendingBatch}>
            <Text style={styles.sectionLabel}>{`Đợt phát sinh ${pending.batchNo} đang chờ bạn duyệt`}</Text>
            {pending.note ? <Text style={styles.bodyText}>{pending.note}</Text> : null}
            {pending.items.map((it) => (
              <MoneyLine key={it.id} label={it.name} value={`${formatVnd(it.minAmount)} – ${formatVnd(it.maxAmount)}`} />
            ))}
            <MoneyLine label="Tổng đợt này" value={`${formatVnd(pending.totalMinAmount)} – ${formatVnd(pending.totalMaxAmount)}`} strong />
            <Text style={styles.muted}>
              Đây là khoảng giá — tasker sẽ đi mua rồi xác nhận giá thực tế (kèm hoá đơn) trong khoảng này.
            </Text>
            <View style={styles.actions}>
              <View style={{ flex: 1 }}>
                <Button variant="secondary" onPress={() => onReject(pending.id)} disabled={busyId !== null}>Từ chối</Button>
              </View>
              <View style={{ flex: 1 }}>
                <Button onPress={() => onApprove(pending.id)} loading={busyId === pending.id} disabled={busyId !== null}>Đồng ý khoảng giá</Button>
              </View>
            </View>
          </View>
        ) : null}

        {assigned ? (
          <Text style={styles.muted}>
            Bạn không trả phí nền tảng. Mọi thay đổi giá đều qua đề xuất trong tin nhắn và cần bạn bấm Đồng ý.
          </Text>
        ) : null}
      </View>
    </Card>
  )
}

function MoneyLine({ label, value, strong }: { label: string; value: string; strong?: boolean }) {
  return (
    <View style={styles.moneyLine}>
      <Text style={[styles.bodyText, { flex: 1 }]}>{label}</Text>
      <Text style={strong ? styles.moneyStrong : styles.moneyValue}>{value}</Text>
    </View>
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
  badgeRow: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: spacing.sp2 },
  muted: { fontFamily: typography.fontCore, fontSize: typography.sm.fontSize, lineHeight: typography.sm.lineHeight, color: colors.textMuted },
  category: { fontFamily: typography.fontCore, fontSize: typography.xs.fontSize, lineHeight: typography.xs.lineHeight, color: colors.textMuted, textTransform: 'uppercase', letterSpacing: 0.5 },
  taskTitle: { fontFamily: typography.fontBold, fontSize: typography.h3.fontSize, lineHeight: typography.h3.lineHeight, letterSpacing: typography.h3.letterSpacing, color: colors.textTitle, marginTop: spacing.sp1 },
  amountRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  amount: { fontFamily: typography.fontBold, fontSize: typography.bodyLg.fontSize, lineHeight: typography.bodyLg.lineHeight, color: colors.moneyStrong, fontVariant: ['tabular-nums'] },
  labelRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.sp2 },
  moneyLabel: { fontFamily: typography.fontSemibold, fontSize: typography.xs.fontSize, lineHeight: typography.xs.lineHeight, color: colors.moneyStrong, textTransform: 'uppercase', letterSpacing: 0.5, fontVariant: ['tabular-nums'] },
  moneyBig: { fontFamily: typography.fontBlack, fontSize: typography.h2.fontSize, lineHeight: typography.h2.lineHeight, letterSpacing: typography.h2.letterSpacing, color: colors.moneyStrong, fontVariant: ['tabular-nums'] },
  dashed: { borderTopWidth: 2, borderStyle: 'dashed', borderColor: colors.money },
  images: { gap: spacing.sp2 },
  image: { width: 240, height: 170, borderRadius: radius.md },
  sectionTitle: { fontFamily: typography.fontBold, fontSize: typography.bodyLg.fontSize, lineHeight: typography.bodyLg.lineHeight, color: colors.textTitle },
  sectionLabel: { fontFamily: typography.fontSemibold, fontSize: typography.xs.fontSize, lineHeight: typography.xs.lineHeight, color: colors.textMuted },
  description: { fontFamily: typography.fontCore, fontSize: typography.body.fontSize, color: colors.textBody, lineHeight: typography.body.lineHeight },
  bodyText: { fontFamily: typography.fontCore, fontSize: typography.body.fontSize, lineHeight: typography.body.lineHeight, color: colors.textBody },
  infoRow: { flexDirection: 'row', gap: spacing.sp3 },
  empty: { alignItems: 'center', paddingVertical: spacing.sp6, gap: spacing.sp2 },
  applicant: {
    padding: spacing.sp4,
    backgroundColor: colors.surfaceCard,
    borderRadius: radius.lg,
    borderWidth: 1,
    borderColor: colors.border,
    gap: spacing.sp3,
  },
  applicantChosen: { borderColor: colors.brand, backgroundColor: colors.brandTint },
  // The mo tu thong bao - vien brand 2px de nhan ra ngay giua nhieu ung vien.
  applicantFocused: { borderColor: colors.borderBrand, borderWidth: 2 },
  applicantHeader: { flexDirection: 'row', alignItems: 'center', gap: spacing.sp3 },
  taskerName: { fontFamily: typography.fontSemibold, fontSize: typography.body.fontSize, lineHeight: typography.body.lineHeight, color: colors.textTitle },
  // Loi nhan ung vien dang trich dan (vach brand ben trai) thay cho hop nen trang long trong the.
  messageQuote: { paddingLeft: spacing.sp3, borderLeftWidth: 3, borderLeftColor: colors.brandTintStrong },
  applicantInfo: { flex: 1, gap: 2 },
  chatIconBtn: {
    width: spacing.tapMin, height: spacing.tapMin, borderRadius: radius.pill, alignItems: 'center', justifyContent: 'center',
    backgroundColor: colors.surfaceCard, borderWidth: 1, borderColor: colors.borderBrand,
  },
  pressed: { transform: [{ translateY: 1 }] },
  actions: { flexDirection: 'row', gap: spacing.sp3 },
  rejectCol: { flex: 1 },
  chooseCol: { flex: 1.5 },
  barItem: { flex: 1 },
  proposalBox: { gap: spacing.sp3 },
  negotiateRow: { flexDirection: 'row', gap: spacing.sp3 },
  // Loi moi da qua han phan hoi - doi mau dong "Han phan hoi" sang canh bao (khop clay-500 web).
  overdueText: { color: colors.danger },
  moneyLine: { flexDirection: 'row', alignItems: 'center', gap: spacing.sp3 },
  moneyValue: { fontFamily: typography.fontSemibold, fontSize: typography.body.fontSize, lineHeight: typography.body.lineHeight, color: colors.textBody },
  moneyStrong: { fontFamily: typography.fontBold, fontSize: typography.body.fontSize, lineHeight: typography.body.lineHeight, color: colors.moneyStrong, fontVariant: ['tabular-nums'] },
  pendingBatch: { padding: spacing.sp3, borderRadius: radius.md, backgroundColor: colors.surfaceCard, gap: spacing.sp2 },
  hairline: { height: 1, backgroundColor: colors.moneyTintStrong },
  modalBackdrop: { flex: 1, backgroundColor: 'rgba(0,0,0,0.45)', justifyContent: 'center', padding: spacing.gutterMobile },
  modalCard: { backgroundColor: colors.surfaceCard, borderRadius: radius.lg, padding: spacing.sp4, gap: spacing.sp3 },
  reasonInput: {
    minHeight: 80,
    textAlignVertical: 'top',
    padding: spacing.sp3,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: radius.md,
    fontFamily: typography.fontCore,
    fontSize: typography.body.fontSize,
    color: colors.textBody,
  },
  reasonInputError: { borderColor: colors.danger },
  errorText: { fontFamily: typography.fontCore, fontSize: typography.xs.fontSize, lineHeight: typography.xs.lineHeight, color: colors.danger },
})

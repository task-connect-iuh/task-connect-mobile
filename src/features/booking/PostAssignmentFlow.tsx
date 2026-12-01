import { useCallback, useEffect, useRef, useState } from 'react'
import { AppState, StyleSheet, Text, View } from 'react-native'
import { Pressable } from '../../components/Pressable'
import { Feather, Ionicons } from '@expo/vector-icons'
import {
  cancelApplicationBooking, confirmApplicationCompletion, getPlatformFeeObligation, markBookingArrived,
  reportApplicationDone, requestPlatformFeeObligationCheckoutLink, startBookingMoving, startBookingWorking,
  type PlatformFeeObligationSummary,
} from '../../api/booking'
import type { BookingStatus } from '../../api/tasks'
import {
  acceptRescheduleProposal, createRescheduleProposal, getPendingRescheduleProposal, rejectRescheduleProposal,
  withdrawRescheduleProposal, type ChatMessageResponse,
} from '../../api/chat'
import {
  confirmExtraCostPrice, getExtraCostSummary, submitExtraCostBatch, withdrawExtraCostBatch,
  type ConfirmExtraCostItemPrice, type ExtraCostMoneySummaryResponse, type ExtraCostWithdrawReason,
} from '../../api/poster'
import { getReviews, submitReview, type ReviewPairResponse, type ReviewResponse } from '../../api/reviews'
import { getSystemParameters } from '../../api/systemParameters'
import { ApiError } from '../../api/client'
import { useAuthStore } from '../../stores/authStore'
import { confirmAlert } from '../../stores/confirmStore'
import {
  useBookingStatusSocket, useExtraCostSocket, useRescheduleProposalSocket, useReviewsSocket,
} from '../../hooks/useBookingSockets'
import {
  distanceMeters, getCurrentPositionOrNull, startLocationSharing, stopLocationSharing, type LocationSharingMode,
} from '../../utils/bookingLocation'
import { formatDistance } from '../../utils/distance'
import { formatVnd } from '../../utils/chatFormat'
import { isRescheduleTooLate, isTooEarlyToStart, startMovingLockedHint, useTaskTimingParams } from '../../utils/taskTiming'
import { formatShortDateTime } from '../../utils/taskForm'
import { toast } from '../../stores/toastStore'
import { Alert } from '../../components/Alert'
import { Avatar } from '../../components/Avatar'
import { Badge } from '../../components/Badge'
import { Button } from '../../components/Button'
import { Card } from '../../components/Card'
import { Chip } from '../../components/Chip'
import { StickyActionBar } from '../../components/StickyActionBar'
import { TextField } from '../../components/TextField'
import {
  ConfirmExtraCostPriceSheet, ExtraCostSheet, RescheduleSheet, WithdrawExtraCostReasonSheet,
} from '../chat/components/ChatSheets'
import { DirectionsModal } from './DirectionsModal'
import { PayOSCheckoutModal } from '../payment/PayOSCheckoutModal'
import { startCall, useCallStore } from '../call/callManager'
import { LiveTaskerMap } from './LiveTaskerMap'
import { borderWidth, colors, radius, spacing, typography } from '../../theme/tokens'

// Port PostAssignmentFlow.tsx cua web (task-connect-fe/src/features/tasks/components) cho mobile: toan bo doan SAU
// KHI GIAO VIEC - di chuyen, lam viec, nghiem thu, giai ngan, danh gia hai chieu. Cung 1 state machine cho Poster
// va Tasker, moi ben chi khac copy/nut. Khac web: nut hanh dong chinh nam o StickyActionBar (xem
// PostAssignmentActionBar), chia se vi tri chay ca khi app chay nen (xem utils/bookingLocation.ts), "Toi da den
// noi" canh bao mem khi cach dia chi qua ARRIVAL_WARN_METERS, "Chi duong" (DirectionsModal) co them cham GPS va nut mo Google Maps.

type Stage = 'booked' | 'working' | 'review' | 'payout' | 'rated'
type TravelStatus = 'CONFIRMED' | 'MOVING' | 'ARRIVED' | 'WORKING'
type Role = 'POSTER' | 'TASKER'
type NoticeTone = 'success' | 'warning' | 'danger' | 'info'

// Nguong canh bao MEM khi bam "Toi da den noi" (nguoi dung chot 2026-10-28 la 50 m, nang len 100 m ngay 2026-11-08 vi
// GPS/geocode sai so hang chuc met nen 50 m de bao nham, ban demo): cach dia chi lam viec qua
// nguong nay thi hoi xac nhan lai nhung VAN cho bao. Chua co trong admin.system_parameters - xem PROGRESS-MOBILE.md.
const ARRIVAL_WARN_METERS = 100

// Tag nhanh khi danh gia - giu nguyen copy cua web (RATE_TAGS).
const RATE_TAGS: Record<Role, string[]> = {
  POSTER: ['Đúng giờ', 'Báo giá rõ trước khi làm', 'Làm việc cẩn thận', 'Dọn dẹp sạch sẽ'],
  TASKER: ['Mô tả việc đúng thực tế', 'Xác nhận nhanh', 'Thanh toán đúng hạn', 'Dễ trao đổi'],
}

// Khop ErrorCode.INVALID_TRAVEL_STAGE cua BE - goi buoc di chuyen khi booking khong con o buoc lien truoc.
const INVALID_TRAVEL_STAGE_CODE = 'BKG-409-INVALID_TRAVEL_STAGE'
// Con RESCHEDULE_PROPOSAL dang cho thi BE chan cung cac buoc di chuyen/lam (ErrorCode.RESCHEDULE_PENDING, 2026-11-16).
const RESCHEDULE_PENDING_HINT = 'Đang có đề xuất đổi giờ chờ phản hồi. Hãy thu hồi đề xuất hoặc chờ bên kia duyệt trước khi bắt đầu di chuyển.'

// Thu tu vong doi booking (khop 01-domain-glossary.md, chi di toi) - dung de nhan ra trang thai cu ve tre.
// CANCELLED thuc te khong bao gio toi duoc hook nay: Task.reopenAfterBookingCancelled() dua task.status ve OPEN
// ngay khi huy, nen PosterTaskDetailScreen da truyen bookingStatus=null truoc khi kip thanh CANCELLED - chi khai
// bao de Record<BookingStatus, number> dung kieu du lieu day du.
const STATUS_RANK: Record<BookingStatus, number> = {
  PENDING_ESCROW: 0, CONFIRMED: 1, MOVING: 2, ARRIVED: 3, WORKING: 4, AWAITING_CONFIRMATION: 5, COMPLETED: 6, CANCELLED: 0,
}

/** Stage khoi tao tu bookingStatus THAT (giong initialStageFor cua web). */
function stageFor(status: BookingStatus | null): Stage {
  if (status === 'COMPLETED') return 'payout'
  if (status === 'AWAITING_CONFIRMATION') return 'review'
  if (status === 'WORKING') return 'working'
  return 'booked'
}

/** Sub-stage di chuyen tu bookingStatus THAT - CONFIRMED/MOVING/ARRIVED deu thuoc stage 'booked'. */
function travelFor(status: BookingStatus | null): TravelStatus {
  if (status === 'MOVING' || status === 'ARRIVED' || status === 'WORKING') return status
  return 'CONFIRMED'
}

/** "14:30" tu ISO, hoac "giờ đã hẹn" neu chua co gio. */
function formatClockTime(iso: string | null) {
  if (!iso) return 'giờ đã hẹn'
  return new Date(iso).toLocaleTimeString('vi-VN', { hour: '2-digit', minute: '2-digit' })
}

/** Gio hen co roi vao hom nay (gio dia phuong) khong - quyet dinh nhan "Chuan bi len duong" hay "Lich hen sap toi". */
function isScheduledToday(iso: string | null) {
  return iso != null && new Date(iso).toDateString() === new Date().toDateString()
}

/**
 * Cum thoi diem hen cho tieu de the (2026-11-16): hom nay chi "lúc 09:00"; ngay mai "lúc 09:00 ngày mai (18/11)";
 * ngay khac "lúc 09:00 ngày 19/11" - de khong ai nham gio hen cua hom nay voi ngay khac.
 */
function formatScheduleWhen(iso: string | null) {
  const time = `lúc ${formatClockTime(iso)}`
  if (!iso || isScheduledToday(iso)) return time
  const date = new Date(iso)
  const tomorrow = new Date()
  tomorrow.setDate(tomorrow.getDate() + 1)
  const dateText = date.toLocaleDateString('vi-VN', { day: '2-digit', month: '2-digit' })
  return date.toDateString() === tomorrow.toDateString() ? `${time} ngày mai (${dateText})` : `${time} ngày ${dateText}`
}

/** Nhan ngay ngan: "Hôm nay dd/mm" / "Ngày mai dd/mm" / "dd/mm". */
function formatDayLabel(iso: string | null) {
  if (!iso) return ''
  const date = new Date(iso)
  const today = new Date()
  const tomorrow = new Date(today)
  tomorrow.setDate(today.getDate() + 1)
  const dateText = date.toLocaleDateString('vi-VN', { day: '2-digit', month: '2-digit' })
  if (date.toDateString() === today.toDateString()) return `Hôm nay ${dateText}`
  if (date.toDateString() === tomorrow.toDateString()) return `Ngày mai ${dateText}`
  return dateText
}

/** Thong diep loi tu API, hoac cau mac dinh. */
function errorText(error: unknown, fallback: string) {
  return error instanceof ApiError ? error.message : fallback
}

export interface PostAssignmentInput {
  role: Role
  applicationId: string | null
  otherName: string
  scheduledAt: string | null
  addressText: string
  lat: number | null
  lng: number | null
  // Trang thai THAT cua booking (null = chua co booking, luong nay khong hien).
  bookingStatus: BookingStatus | null
  feeBaseAmount: number | null
  /** Man cha tai lai du lieu cua minh sau moi moc (giong onRefresh cua web). */
  onRefresh?: () => void
  onOpenChat: () => void
}

/**
 * Bo dieu khien luong sau giao viec: giu stage/travelStatus dong bo voi bookingStatus that (REST + WebSocket), cac
 * hanh dong that (di chuyen, den noi, bao xong, nghiem thu, danh gia, doi gio, chi phi phat sinh) va du lieu phu
 * (de xuat doi gio dang cho, tong hop tien, cap danh gia). Goi vo dieu kien o dau man hinh (truoc early return);
 * khi chua co booking thi `active` = false va moi kenh realtime dung yen.
 */
export function usePostAssignmentFlow(input: PostAssignmentInput) {
  const { role, applicationId: rawApplicationId, bookingStatus, onRefresh } = input
  const isPoster = role === 'POSTER'
  const active = rawApplicationId != null && bookingStatus != null && bookingStatus !== 'PENDING_ESCROW'
  const applicationId = active ? rawApplicationId : null
  const viewerAccountId = useAuthStore((s) => s.session?.account.id) ?? ''

  const [stage, setStage] = useState<Stage>(() => stageFor(bookingStatus))
  const [travelStatus, setTravelStatus] = useState<TravelStatus>(() => travelFor(bookingStatus))
  const [travelBusy, setTravelBusy] = useState(false)
  const [completing, setCompleting] = useState(false)
  // notice van la state (nut "Thu lai" o buoc ARRIVED va loi trong DirectionsModal doc no), nhung KHONG con ve Alert tren
  // dau nua: moi lan dat notice moi se phat them toast (khop web, 2026-11-01) - danger hien text (neu co) hoac title.
  const [notice, setNoticeState] = useState<{ tone: NoticeTone, title: string, text?: string } | null>(null)
  const setNotice = (next: { tone: NoticeTone, title: string, text?: string } | null) => {
    setNoticeState(next)
    if (!next) return
    if (next.tone === 'success') toast.success(next.title)
    else toast.danger(next.text ?? next.title)
  }
  const [sharingMode, setSharingMode] = useState<LocationSharingMode | null>(null)

  // Muc trang thai cao nhat da thay cua don nay. Ba nguon (ket qua API vua goi, WebSocket, man cha tai lai) ve khong
  // theo thu tu: ping/GET mang ARRIVED co the toi SAU khi start-working da xong, keo man lui ve ARRIVED va lam luoi an
  // toan ben duoi goi start-working lan 2 -> backend bao BKG-409-INVALID_TRAVEL_STAGE. Booking khong co buoc di lui
  // nen moi trang thai thap hon deu la tin cu, bo qua.
  const highestStatus = useRef<{ applicationId: string | null, rank: number }>({ applicationId: rawApplicationId, rank: -1 })

  /** Ap dung trang thai booking moi neu khong cu hon trang thai da thay. Khong ha 'rated' ve 'payout' vi COMPLETED la trang thai booking cua ca 2 stage nay ('rated' chi suy tu cap danh gia). */
  const applyStatus = useCallback((status: BookingStatus | null) => {
    if (!status || STATUS_RANK[status] < highestStatus.current.rank) return
    highestStatus.current.rank = STATUS_RANK[status]
    setTravelStatus(travelFor(status))
    setStage((prev) => (prev === 'rated' && status === 'COMPLETED' ? prev : stageFor(status)))
  }, [])

  // Man cha tai lai (focus, keo lam moi, thong bao) -> dong bo lai theo bookingStatus moi; doi sang don khac thi tinh lai tu dau.
  useEffect(() => {
    if (highestStatus.current.applicationId !== rawApplicationId) highestStatus.current = { applicationId: rawApplicationId, rank: -1 }
    applyStatus(bookingStatus)
  }, [rawApplicationId, bookingStatus, applyStatus])

  // Ben khong hanh dong thay ngay the trang thai doi (giong useBookingStatusSocket cua web).
  useBookingStatusSocket({
    applicationId,
    onStatusChange: (ping) => {
      applyStatus(ping.status)
      onRefresh?.()
    },
  })

  // Chia se vi tri gan voi TRANG THAI booking, khong gan voi viec man hinh con mo: Tasker roi man chi tiet trong
  // luc MOVING thi van tiep tuc gui (chay nen); het MOVING (da den / bao xong) thi dung.
  useEffect(() => {
    if (isPoster || !applicationId) return
    if (travelStatus === 'MOVING') {
      startLocationSharing(applicationId).then(setSharingMode).catch(() => setSharingMode('denied'))
    } else {
      setSharingMode(null)
      void stopLocationSharing(applicationId)
    }
  }, [isPoster, applicationId, travelStatus])

  // ---------- Di chuyen / den noi ----------

  const doStartMoving = async () => {
    if (!applicationId) return
    setTravelBusy(true)
    setNotice(null)
    try {
      await startBookingMoving(applicationId)
      applyStatus('MOVING')
      toast.success('Bạn đã bắt đầu di chuyển, vị trí của bạn sẽ được chia sẻ trực tiếp với người đăng.')
      onRefresh?.()
    } catch (error) {
      setNotice({ tone: 'danger', title: 'Chưa bắt đầu di chuyển được', text: errorText(error, 'Bắt đầu di chuyển thất bại, thử lại sau.') })
    } finally {
      setTravelBusy(false)
    }
  }

  const handleStartMoving = () => {
    confirmAlert(
      'Bắt đầu di chuyển?',
      'Vị trí của bạn sẽ được chia sẻ trực tiếp với người đăng cho tới khi bạn báo đã đến nơi, kể cả khi tắt màn hình.',
      [{ text: 'Để sau', style: 'cancel' }, { text: 'Bắt đầu', onPress: () => void doStartMoving() }],
    )
  }

  const handleStartWorking = useCallback(async () => {
    if (!applicationId) return
    setTravelBusy(true)
    setNotice(null)
    try {
      await startBookingWorking(applicationId)
      applyStatus('WORKING')
      onRefresh?.()
    } catch (error) {
      // Ham nay chi do luoi an toan tu goi, nguoi dung khong bam gi: booking da qua ARRIVED (vd thiet bi khac) thi khong
      // phai loi can bao, chi can tai lai trang thai that.
      if (error instanceof ApiError && error.code === INVALID_TRAVEL_STAGE_CODE) onRefresh?.()
      else setNotice({ tone: 'danger', title: 'Chưa bắt đầu làm được', text: errorText(error, 'Bắt đầu làm thất bại, thử lại sau.') })
    } finally {
      setTravelBusy(false)
    }
  }, [applicationId, onRefresh, applyStatus])

  // Giong web (2026-10-14): "Toi da den noi" noi tiep thang sang startBookingWorking(), khong dung lai o ARRIVED.
  const doArrive = async () => {
    if (!applicationId) return
    let arrived = false
    setTravelBusy(true)
    setNotice(null)
    try {
      await markBookingArrived(applicationId)
      arrived = true
      await startBookingWorking(applicationId)
      applyStatus('WORKING')
      onRefresh?.()
    } catch (error) {
      setNotice({ tone: 'danger', title: 'Chưa báo đến nơi được', text: errorText(error, 'Báo đã đến nơi thất bại, thử lại sau.') })
      // Da bao den noi thanh cong, chi dut o buoc bat dau lam: chuyen sang ARRIVED de hien nut "Thu lai", khong de nguyen
      // nut "Toi da den noi" (bam lai se bi backend tu choi vi booking da qua MOVING).
      if (arrived) applyStatus('ARRIVED')
      onRefresh?.()
    } finally {
      setTravelBusy(false)
    }
  }

  /** Canh bao mem (khong chan) neu vi tri hien tai cach dia chi lam viec qua ARRIVAL_WARN_METERS; khong lay duoc vi tri thi bao luon. */
  const handleMarkArrived = async () => {
    if (!applicationId) return
    setTravelBusy(true)
    const here = input.lat != null && input.lng != null ? await getCurrentPositionOrNull() : null
    setTravelBusy(false)
    const meters = here && input.lat != null && input.lng != null ? distanceMeters(here.lat, here.lng, input.lat, input.lng) : null
    if (meters != null && meters > ARRIVAL_WARN_METERS) {
      confirmAlert(
        'Bạn chưa ở gần địa chỉ làm việc',
        `Vị trí hiện tại cách địa chỉ khoảng ${formatDistance(meters / 1000)}. Bạn vẫn muốn báo đã đến nơi?`,
        [{ text: 'Kiểm tra lại', style: 'cancel' }, { text: 'Vẫn báo đã đến', onPress: () => void doArrive() }],
      )
      return
    }
    void doArrive()
  }

  // Luoi an toan giong web: chuoi "den noi -> bat dau lam" dut giua chung thi booking dung o ARRIVED; tu goi tiep.
  useEffect(() => {
    if (!isPoster && travelStatus === 'ARRIVED' && applicationId && !travelBusy) void handleStartWorking()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [travelStatus, isPoster, applicationId])

  // Man chi duong trong app (DirectionsModal). Giu mo khi "Bat dau di chuyen" (nut tu doi thanh "Toi da den noi",
  // giong web khong bat mo lai va cho tai lai tuyen); het stage 'booked' tuc da den noi thi tu dong.
  const [directionsOpen, setDirectionsOpen] = useState(false)
  const openDirections = () => { if (input.lat != null && input.lng != null) setDirectionsOpen(true) }

  useEffect(() => {
    if (stage !== 'booked') setDirectionsOpen(false)
  }, [stage])

  // ---------- De xuat doi gio ----------

  const [pendingReschedule, setPendingReschedule] = useState<ChatMessageResponse | null>(null)
  const [rescheduleBusy, setRescheduleBusy] = useState(false)
  const [rescheduleOpen, setRescheduleOpen] = useState(false)

  useEffect(() => {
    if (!applicationId) { setPendingReschedule(null); return }
    getPendingRescheduleProposal(applicationId).then(setPendingReschedule).catch(() => setPendingReschedule(null))
  }, [applicationId])

  useRescheduleProposalSocket({
    applicationId,
    onProposalChange: (message) => {
      setPendingReschedule(message.proposalStatus === 'PROPOSED' ? message : null)
      if (message.proposalStatus === 'ACCEPTED') onRefresh?.()
    },
  })

  const runReschedule = async (action: () => Promise<unknown>, success: string, fail: string, refresh = false) => {
    setRescheduleBusy(true)
    try {
      await action()
      setPendingReschedule(null)
      setNotice({ tone: 'success', title: success })
      if (refresh) onRefresh?.()
    } catch (error) {
      setNotice({ tone: 'danger', title: 'Không thực hiện được', text: errorText(error, fail) })
    } finally {
      setRescheduleBusy(false)
    }
  }

  const acceptReschedule = () => pendingReschedule && applicationId
    && void runReschedule(() => acceptRescheduleProposal(applicationId, pendingReschedule.id), 'Đã đồng ý đổi lịch.', 'Đồng ý đổi lịch thất bại, thử lại sau.', true)
  const rejectReschedule = () => pendingReschedule && applicationId
    && void runReschedule(() => rejectRescheduleProposal(applicationId, pendingReschedule.id), 'Đã từ chối đề xuất đổi lịch.', 'Từ chối đề xuất thất bại, thử lại sau.')
  const withdrawReschedule = () => pendingReschedule && applicationId
    && void runReschedule(() => withdrawRescheduleProposal(applicationId, pendingReschedule.id), 'Đã thu hồi đề xuất đổi lịch.', 'Thu hồi đề xuất thất bại, thử lại sau.')

  /** Gui de xuat doi gio tu RescheduleSheet - loi nem lai de sheet hien tai cho. */
  const createReschedule = async (iso: string, note: string) => {
    if (!applicationId) return
    const message = await createRescheduleProposal(applicationId, iso, note || undefined)
    setPendingReschedule(message)
    setNotice({ tone: 'success', title: 'Đã gửi đề xuất đổi lịch.' })
  }

  // ---------- Tien: chi phi phat sinh, phi nen tang, giai ngan ----------

  const [extra, setExtra] = useState<ExtraCostMoneySummaryResponse | null>(null)
  const [extraBusyId, setExtraBusyId] = useState<string | null>(null)
  const [extraOpen, setExtraOpen] = useState(false)
  // Batch dang mo sheet "Xac nhan gia thuc te" / "Huy khoan nay" (chi batch APPROVED).
  const [confirmPriceBatchId, setConfirmPriceBatchId] = useState<string | null>(null)
  const [withdrawReasonBatchId, setWithdrawReasonBatchId] = useState<string | null>(null)
  const [platformFeeRate, setPlatformFeeRate] = useState<number | null>(null)
  // So THAT vua giai ngan - chi co khi CHINH phien nay goi confirmApplicationCompletion() (giong releaseResult cua web).
  const [releaseResult, setReleaseResult] = useState<{ platformFee: number, taskerNetAmount: number } | null>(null)

  useEffect(() => {
    if (!applicationId) { setExtra(null); return }
    getExtraCostSummary(applicationId).then(setExtra).catch(() => setExtra(null))
  }, [applicationId, bookingStatus])

  useExtraCostSocket({ applicationId, onSummaryChange: (summary) => { setExtra(summary); if (isPoster) onRefresh?.() } })

  useEffect(() => {
    if (!active || platformFeeRate != null) return
    getSystemParameters().then((p) => setPlatformFeeRate(p.platformFeeRate)).catch(() => { /* an uoc luong phi khi chua tai duoc */ })
  }, [active, platformFeeRate])

  /** Tasker dang 1 batch chi phi phat sinh tu ExtraCostSheet - loi nem lai de sheet hien tai cho. */
  const submitExtra = async (note: string, items: Parameters<typeof submitExtraCostBatch>[2]) => {
    if (!applicationId) return
    setExtra(await submitExtraCostBatch(applicationId, note || undefined, items))
    setNotice({ tone: 'success', title: 'Đã đăng chi phí phát sinh.', text: `${input.otherName} sẽ xem và duyệt trước khi khoản này được cộng vào tổng.` })
  }

  const withdrawExtra = async (batchId: string) => {
    if (!applicationId) return
    setExtraBusyId(batchId)
    try {
      setExtra(await withdrawExtraCostBatch(applicationId, batchId))
    } catch (error) {
      setNotice({ tone: 'danger', title: 'Không thu hồi được', text: errorText(error, 'Thu hồi thất bại, thử lại sau.') })
    } finally {
      setExtraBusyId(null)
    }
  }

  /**
   * Tasker xac nhan gia THUC TE cho 1 batch da duoc duyet khoang gia (mo hinh khoang gia + xac
   * nhan, 2026-10-29) - chi sau buoc nay khoan moi cong vao "Tong nguoi dang phai tra". Loi nem lai
   * de sheet tu hien toast va giu nguyen so da nhap.
   */
  const confirmExtraPrice = async (batchId: string, items: ConfirmExtraCostItemPrice[]) => {
    if (!applicationId) return
    setExtra(await confirmExtraCostPrice(applicationId, batchId, items))
    setNotice({ tone: 'success', title: 'Đã xác nhận giá thực tế.', text: 'Khoản này đã cộng đúng giá thật vào tổng người đăng phải trả.' })
  }

  /** Huy 1 batch da APPROVED - BAT BUOC ly do (khac thu hoi batch PENDING o withdrawExtra). */
  const withdrawExtraWithReason = async (
    batchId: string, reason: { reasonCode: ExtraCostWithdrawReason, reasonNote?: string },
  ) => {
    if (!applicationId) return
    setExtra(await withdrawExtraCostBatch(applicationId, batchId, reason))
    setNotice({ tone: 'success', title: 'Đã huỷ khoản phát sinh.', text: 'Bạn có thể đăng lại khoản mới với khoảng giá khác.' })
  }

  const feeBase = extra?.feeBaseAmount ?? input.feeBaseAmount ?? 0
  const requiredTotal = extra?.requiredTotal ?? (feeBase + (extra?.confirmedExtraTotal ?? 0))
  // Cung cong thuc lam tron xuong voi backend - dung khi phien nay khong tu goi giai ngan (ben con lai / tai lai).
  const estimatedFee = platformFeeRate != null ? Math.floor(requiredTotal * platformFeeRate) : null
  const fee = releaseResult?.platformFee ?? estimatedFee
  const net = releaseResult?.taskerNetAmount ?? (fee != null ? requiredTotal - fee : null)
  const canSubmitExtra = !isPoster && extra?.paymentMethod === 'FULL_ESCROW' && !extra.pendingBatch
  // Luong "tra tien mat" (FEE_ONLY_ESCROW, dong bo web) - he thong khong giu/giai ngan gi, Tasker tu nop phi nen tang sau.
  const isCash = extra?.paymentMethod === 'FEE_ONLY_ESCROW'

  // ---------- Huy lich hen (UC14, chi Poster, chi sub-stage CONFIRMED) ----------

  // Nut "Huy lich hen" (tinh nang moi 2026-11-11) - chi Poster, chi khi travelStatus con CONFIRMED (chua di
  // chuyen, khop gate BookingFacadeImpl.cancelByPoster() yeu cau status == CONFIRMED). Khong tu tinh/disable theo
  // cua so gio cho phep o day - de BE la nguon su that duy nhat (tranh lech dong ho client), loi 409 hien qua
  // setNotice (toast) giong cac hanh dong khac trong file nay.
  const [cancelling, setCancelling] = useState(false)

  const doCancelBooking = async () => {
    if (!applicationId) return
    setCancelling(true)
    setNotice(null)
    try {
      await cancelApplicationBooking(applicationId)
      toast.success('Đã huỷ lịch hẹn.')
      onRefresh?.()
    } catch (error) {
      setNotice({ tone: 'danger', title: 'Chưa huỷ được lịch hẹn', text: errorText(error, 'Huỷ lịch hẹn thất bại, thử lại sau.') })
    } finally {
      setCancelling(false)
    }
  }

  const handleCancelBooking = () => {
    confirmAlert(
      'Huỷ lịch hẹn?',
      `Lịch hẹn và công việc này sẽ bị huỷ hẳn, không tự tìm Tasker khác thay thế.${!isCash ? ' Toàn bộ số tiền đã tạm giữ sẽ được hoàn 100% về tài khoản bạn đã dùng để chuyển khoản.' : ''}`,
      [{ text: 'Để sau', style: 'cancel' }, { text: 'Huỷ lịch hẹn', style: 'destructive', onPress: () => void doCancelBooking() }],
    )
  }

  // ---------- Phi nen tang (don tien mat, chi Tasker) ----------

  // Nghia vu nop phi nen tang - port tu web: chi Tasker, chi don tien mat, tai lai khi vao 'payout'/'rated' (nghiem thu xong).
  const [feeObligation, setFeeObligation] = useState<PlatformFeeObligationSummary | null>(null)
  const [feeObligationBusy, setFeeObligationBusy] = useState(false)
  const reloadFeeObligation = useCallback(() => {
    if (!applicationId) return
    getPlatformFeeObligation(applicationId).then(setFeeObligation).catch(() => setFeeObligation(null))
  }, [applicationId])
  useEffect(() => {
    if (isPoster || !applicationId || !isCash || (stage !== 'payout' && stage !== 'rated')) return
    reloadFeeObligation()
    // Du da thanh toan ngay trong app (WebView), van giu nhanh nay: nguoi dung co the mo link PayOS
    // bang trinh duyet ngoai (nut du phong khi WebView loi) roi quay lai app.
    const sub = AppState.addEventListener('change', (state) => { if (state === 'active') reloadFeeObligation() })
    return () => sub.remove()
  }, [isPoster, applicationId, isCash, stage, reloadFeeObligation])

  // Phien PayOS nop phi nen tang dang mo trong WebView - xem handlePayPlatformFee().
  const [feeCheckoutUrl, setFeeCheckoutUrl] = useState<string | null>(null)

  /**
   * Xin checkoutUrl PayOS roi mo NGAY TRONG APP (PayOSCheckoutModal) thay vi Linking.openURL ra trinh
   * duyet ngoai: returnUrl cua BE tro ve ban web (APP_FRONTEND_BASE_URL) nen tren dien thoai se roi
   * vao mot trang khong ton tai. Trang thai that van tai lai sau khi dong modal + theo AppState o tren.
   */
  const handlePayPlatformFee = async () => {
    if (!applicationId) return
    setFeeObligationBusy(true)
    try {
      const obligation = await requestPlatformFeeObligationCheckoutLink(applicationId)
      setFeeObligation(obligation)
      if (obligation?.checkoutUrl) setFeeCheckoutUrl(obligation.checkoutUrl)
    } catch (error) {
      toast.danger(errorText(error, 'Không tạo được link thanh toán, thử lại sau.'))
    } finally {
      setFeeObligationBusy(false)
    }
  }

  // ---------- Bao xong / nghiem thu ----------

  const doReportDone = async () => {
    if (!applicationId) return
    setCompleting(true)
    setNotice(null)
    try {
      await reportApplicationDone(applicationId)
      applyStatus('AWAITING_CONFIRMATION')
      onRefresh?.()
    } catch (error) {
      setNotice({ tone: 'danger', title: 'Chưa báo xong được', text: errorText(error, 'Báo đã xong thất bại, thử lại sau.') })
    } finally {
      setCompleting(false)
    }
  }

  const handleReportDone = () => {
    confirmAlert(
      'Báo đã xong việc?',
      `${input.otherName} sẽ được mời kiểm tra và xác nhận hoàn tất. Sau khi báo xong bạn không gửi thêm chi phí phát sinh được nữa.`,
      [{ text: 'Chưa', style: 'cancel' }, { text: 'Báo đã xong', onPress: () => void doReportDone() }],
    )
  }

  const doConfirmCompletion = async () => {
    if (!applicationId) return
    setCompleting(true)
    setNotice(null)
    try {
      const summary = await confirmApplicationCompletion(applicationId)
      if (summary.platformFee != null && summary.taskerNetAmount != null) {
        setReleaseResult({ platformFee: summary.platformFee, taskerNetAmount: summary.taskerNetAmount })
      }
      applyStatus('COMPLETED')
      onRefresh?.()
    } catch (error) {
      setNotice({ tone: 'danger', title: 'Chưa xác nhận được', text: errorText(error, 'Xác nhận hoàn tất thất bại, thử lại sau.') })
    } finally {
      setCompleting(false)
    }
  }

  const handleConfirmCompletion = () => {
    confirmAlert(
      isCash ? 'Xác nhận hoàn tất?' : `Xác nhận hoàn tất và thanh toán ${formatVnd(requiredTotal)}?`,
      isCash
        ? `Việc này trả tiền mặt trực tiếp ${formatVnd(requiredTotal)} cho ${input.otherName}, hệ thống không giữ gì để chuyển về tài khoản ngân hàng của tasker. Xác nhận không hoàn tác được. Nếu còn vấn đề, hãy nhắn trước khi xác nhận.`
        : `Khoản tiền đang lưu trên hệ thống sẽ được chuyển cho ${input.otherName} và không hoàn tác được. Nếu còn vấn đề, hãy nhắn trước khi xác nhận.`,
      [{ text: 'Để sau', style: 'cancel' }, { text: 'Xác nhận hoàn tất', onPress: () => void doConfirmCompletion() }],
    )
  }

  // ---------- Danh gia hai chieu ----------

  const [reviewPair, setReviewPair] = useState<ReviewPairResponse | null>(null)
  const [score, setScore] = useState(0)
  const [tags, setTags] = useState<string[]>([])
  const [text, setText] = useState('')
  const [reviewSubmitting, setReviewSubmitting] = useState(false)
  const [reviewError, setReviewError] = useState('')

  useEffect(() => {
    if (!applicationId || (stage !== 'payout' && stage !== 'rated')) return
    getReviews(applicationId).then(setReviewPair).catch(() => { /* giu null, an phan danh gia khi chua tai duoc */ })
  }, [applicationId, stage])

  useReviewsSocket({
    applicationId,
    onReviewsChanged: () => {
      if (!applicationId) return
      getReviews(applicationId).then((pair) => { setReviewPair(pair); if (pair.theirs) onRefresh?.() }).catch(() => { /* giu cap cu */ })
    },
  })

  // CA HAI ben da gui ("theirs" chi khac null khi PUBLISHED) -> stage 'rated' (task CLOSED o BE).
  useEffect(() => {
    if (reviewPair?.theirs != null) setStage('rated')
  }, [reviewPair])

  // Het cua so danh gia (2026-11-09): form danh gia phai BIEN MAT ngay luc het han, ke ca khi man hinh dang mo san
  // (khong de nguoi dung bam gui roi moi thay loi). nowMs duoc hen gio cap nhat dung luc windowEndsAt toi, nen
  // reviewWindowClosed tu doi true ma khong can tai lai du lieu; windowClosed tu server van thang khi tai sau han.
  const [nowMs, setNowMs] = useState(() => Date.now())
  const reviewWindowClosed = reviewPair?.windowClosed === true
    || (reviewPair?.windowEndsAt != null && nowMs >= new Date(reviewPair.windowEndsAt).getTime())

  // Hen gio dung luc het han. Do tre bi chan o ~24 ngay (gioi han cua setTimeout, 2^31-1 ms) - neu cua so cau hinh
  // dai hon thi gioi han roi hen lai o lan ke tiep.
  useEffect(() => {
    const endsAt = reviewPair?.windowEndsAt
    if (!endsAt || reviewPair?.windowClosed) return
    const remaining = new Date(endsAt).getTime() - Date.now()
    if (remaining <= 0) return
    const timer = setTimeout(() => setNowMs(Date.now()), Math.min(remaining, 2_147_483_647))
    return () => clearTimeout(timer)
  }, [reviewPair, nowMs])

  const lowScore = score > 0 && score < 3
  const cantRate = score === 0 || (lowScore && !text.trim())
  const toggleTag = (tag: string) => setTags((prev) => (prev.includes(tag) ? prev.filter((t) => t !== tag) : [...prev, tag]))

  const handleSubmitReview = async () => {
    if (!applicationId || cantRate) return
    setReviewSubmitting(true)
    setReviewError('')
    try {
      await submitReview(applicationId, score, text.trim() || undefined, tags)
      const pair = await getReviews(applicationId)
      setReviewPair(pair)
      if (pair.theirs != null) onRefresh?.()
    } catch (error) {
      // Vua het han ngay luc bam gui (dong ho lech nhau): khong bao loi, tai lai de giao dien chuyen sang the "het han".
      if (error instanceof ApiError && error.code === 'RVW-409-REVIEW_WINDOW_EXPIRED') {
        getReviews(applicationId).then(setReviewPair).catch(() => { /* giu nguyen */ })
      } else {
        setReviewError(errorText(error, 'Gửi đánh giá thất bại, thử lại sau.'))
      }
    } finally {
      setReviewSubmitting(false)
    }
  }

  return {
    ...input, active, applicationId, isPoster, viewerAccountId, stage, travelStatus, travelBusy, completing, notice, setNotice,
    sharingMode, handleStartMoving, handleMarkArrived, openDirections, directionsOpen, setDirectionsOpen,
    pendingReschedule, rescheduleBusy, rescheduleOpen, setRescheduleOpen, acceptReschedule, rejectReschedule, withdrawReschedule, createReschedule,
    extra, extraBusyId, extraOpen, setExtraOpen, submitExtra, withdrawExtra, canSubmitExtra, isCash,
    confirmPriceBatchId, setConfirmPriceBatchId, withdrawReasonBatchId, setWithdrawReasonBatchId,
    confirmExtraPrice, withdrawExtraWithReason, cancelling, handleCancelBooking, feeObligation, feeObligationBusy, handlePayPlatformFee,
    feeCheckoutUrl, setFeeCheckoutUrl, reloadFeeObligation, feeBase, requiredTotal, fee, net,
    handleReportDone, handleConfirmCompletion, handleStartWorking,
    reviewPair, reviewWindowClosed, score, setScore, tags, toggleTag, text, setText, lowScore, cantRate, reviewSubmitting, reviewError, handleSubmitReview,
  }
}

export type PostAssignmentController = ReturnType<typeof usePostAssignmentFlow>

/** Nut phu nho trong the (Nhan tin / Doi gio) - pill vien, giu kich thuoc cham toi thieu 48. */
function InlineAction({ icon, label, onPress, disabled }: { icon: keyof typeof Feather.glyphMap, label: string, onPress: () => void, disabled?: boolean }) {
  return (
    <Pressable onPress={onPress} disabled={disabled} style={({ pressed }) => [styles.inlineAction, pressed && styles.pressed, disabled && styles.disabled]}>
      <Feather name={icon} size={16} color={disabled ? colors.textFaint : colors.brand} />
      <Text style={[styles.inlineActionText, disabled && { color: colors.textFaint }]} numberOfLines={1}>{label}</Text>
    </Pressable>
  )
}

/** Dong nhan nho dau the: icon + nhan viet hoa. */
function CardLabel({ icon, children, money }: { icon: keyof typeof Feather.glyphMap, children: string, money?: boolean }) {
  return (
    <View style={styles.labelRow}>
      <Feather name={icon} size={16} color={money ? colors.moneyStrong : colors.brandStrong} />
      <Text style={[styles.label, money && { color: colors.moneyStrong }]}>{children}</Text>
    </View>
  )
}

/** Hang sao (chi hien thi hoac bam chon) - dung mau brand, KHONG dung amber vi amber chi danh cho tien. */
function Stars({ value, size = 18, onChange }: { value: number, size?: number, onChange?: (v: number) => void }) {
  return (
    <View style={styles.starsRow}>
      {[1, 2, 3, 4, 5].map((i) => {
        const icon = <Ionicons name={i <= value ? 'star' : 'star-outline'} size={size} color={i <= value ? colors.brand : colors.border} />
        return onChange ? (
          <Pressable key={i} onPress={() => onChange(i)} hitSlop={6} accessibilityLabel={`${i} sao`} style={({ pressed }) => [styles.starHit, pressed && styles.pressed]}>
            {icon}
          </Pressable>
        ) : <View key={i}>{icon}</View>
      })}
    </View>
  )
}

/** 1 danh gia da gui (cua minh hoac cua doi phuong) - tuong duong ReviewRow cua DS web. */
function ReviewItem({ name, roleLabel, review }: { name: string, roleLabel: string, review: ReviewResponse }) {
  return (
    <View style={styles.reviewItem}>
      <View style={styles.reviewHead}>
        <Avatar name={name} size={36} />
        <View style={styles.flex1}>
          <Text style={styles.reviewName}>{name}</Text>
          <Text style={styles.muted}>{roleLabel}</Text>
        </View>
        <Stars value={review.score} size={15} />
      </View>
      {review.tags.length > 0 ? (
        <View style={styles.wrapRow}>{review.tags.map((t) => <Badge key={t} tone="brand">{t}</Badge>)}</View>
      ) : null}
      <Text style={styles.body}>{review.comment || 'Không có nhận xét.'}</Text>
    </View>
  )
}

/** Toan bo the noi dung cua luong sau giao viec - dat trong ScrollView cua man chi tiet. */
export function PostAssignmentBody({ flow }: { flow: PostAssignmentController }) {
  // Qua moc (gio hen - rescheduleLeadMinutes) thi BE khong cho tao/dong y doi gio nua (RESCHEDULE_NOT_ALLOWED) - vo hieu hoa nut "Doi gio".
  const { rescheduleLeadMinutes, startMovingLeadMinutes } = useTaskTimingParams()
  const callPhase = useCallStore((state) => state.phase)
  if (!flow.active) return null
  const rescheduleTooLate = isRescheduleTooLate(flow.scheduledAt, rescheduleLeadMinutes)
  // Con som hon (gio hen - startMovingLeadMinutes) thi Tasker chi xem truoc tuyen duoc, BE cung chan (TOO_EARLY_TO_START).
  // Cua so cho phep goi thoai o sub-stage CONFIRMED trung moc mo khoa xuat phat (BE: ChatCallService.requireCallWindowOpen);
  // tu MOVING tro di luon mo.
  // Chua toi moc thi AN HAN nut Goi, khong hien mo (yeu cau nguoi dung 2026-11-16).
  const callWindowOpenWhenConfirmed = !isTooEarlyToStart(flow.scheduledAt, startMovingLeadMinutes)
  const callDisabled = !flow.applicationId || callPhase !== 'idle'
  const startMovingLockedReason = flow.scheduledAt && isTooEarlyToStart(flow.scheduledAt, startMovingLeadMinutes)
    ? startMovingLockedHint(flow.scheduledAt, startMovingLeadMinutes) : undefined
  const { isPoster, stage, travelStatus, otherName } = flow
  const ended = stage === 'payout' || stage === 'rated'
  const pending = flow.pendingReschedule
  const mineProposal = pending?.senderAccountId === flow.viewerAccountId
  const pendingExtra = flow.extra?.pendingBatch ?? null
  // Chat/the chi mang batchId - lay ExtraCostBatch day du (co id tung khoan) de mo 2 sheet duoi.
  const confirmPriceBatch = flow.extra?.approvedBatches.find((b) => b.id === flow.confirmPriceBatchId) ?? null
  const withdrawReasonBatch = flow.extra?.approvedBatches.find((b) => b.id === flow.withdrawReasonBatchId) ?? null
  const mine = flow.reviewPair?.mine ?? null
  const theirs = flow.reviewPair?.theirs ?? null
  const windowClosed = flow.reviewWindowClosed
  const windowEndsAt = flow.reviewPair?.windowEndsAt ?? null
  const myRoleLabel = isPoster ? 'đánh giá tasker' : 'đánh giá người đăng việc'
  const theirRoleLabel = isPoster ? 'đánh giá người đăng việc' : 'đánh giá tasker'

  return (
    <View style={styles.stack}>
      {/* De xuat doi gio dang cho - ca 2 ben deu thay o dau (giong web 2026-10-18), an khi viec da hoan tat. */}
      {pending && !ended ? (
        <Card tone="brand">
          <View style={styles.cardGap}>
            <CardLabel icon="calendar">Đề xuất đổi giờ</CardLabel>
            <Text style={styles.heading}>
              {mineProposal ? 'Bạn đã đề xuất đổi giờ mới' : `${pending.senderName ?? otherName} đề xuất đổi giờ mới`}
            </Text>
            <View style={styles.timeCompare}>
              <View style={styles.timeBox}>
                <Text style={styles.smallLabel}>Giờ hẹn hiện tại</Text>
                <Text style={styles.timeValue}>{formatClockTime(flow.scheduledAt)}</Text>
                <Text style={styles.muted}>{formatDayLabel(flow.scheduledAt)}</Text>
              </View>
              <Feather name="arrow-right" size={18} color={colors.textMuted} />
              <View style={[styles.timeBox, styles.timeBoxNew]}>
                <Text style={styles.smallLabel}>Giờ đề xuất</Text>
                <Text style={[styles.timeValue, { color: colors.brandStrong }]}>{formatClockTime(pending.proposedTime)}</Text>
                <Text style={styles.muted}>{formatDayLabel(pending.proposedTime)}</Text>
              </View>
            </View>
            {pending.body ? <Text style={styles.body}>{pending.body}</Text> : null}
            <View style={styles.row}>
              {mineProposal ? (
                <View style={styles.flex1}>
                  <Button variant="secondary" disabled={flow.rescheduleBusy} onPress={flow.withdrawReschedule}>Thu hồi</Button>
                </View>
              ) : (
                <>
                  <View style={styles.flex1}>
                    <Button variant="secondary" disabled={flow.rescheduleBusy} onPress={flow.rejectReschedule}>Từ chối</Button>
                  </View>
                  <View style={styles.flex2}>
                    <Button loading={flow.rescheduleBusy} disabled={flow.rescheduleBusy} onPress={flow.acceptReschedule}>Đồng ý đổi lịch</Button>
                  </View>
                </>
              )}
            </View>
          </View>
        </Card>
      ) : null}

      {stage === 'booked' ? (
        <Card tone="brand">
          <View style={styles.cardGap}>
            <CardLabel icon={isPoster ? 'calendar' : 'map-pin'}>
              {isPoster
                ? travelStatus === 'MOVING' ? 'Tasker đang di chuyển' : travelStatus === 'ARRIVED' ? 'Tasker đã đến nơi' : 'Lịch hẹn sắp tới'
                : travelStatus === 'MOVING' ? 'Đang di chuyển' : travelStatus === 'ARRIVED' ? 'Đã đến nơi' : isScheduledToday(flow.scheduledAt) ? 'Chuẩn bị lên đường' : 'Lịch hẹn sắp tới'}
            </CardLabel>
            <Text style={styles.heading}>
              {isPoster
                ? travelStatus === 'MOVING' ? `${otherName} đang di chuyển đến chỗ làm`
                  : travelStatus === 'ARRIVED' ? `${otherName} đã đến nơi`
                    : `${otherName} sẽ đến ${formatScheduleWhen(flow.scheduledAt)}`
                : travelStatus === 'MOVING' ? 'Đang đến chỗ làm'
                  : travelStatus === 'ARRIVED' ? 'Đang bắt đầu làm…'
                    : `Đến ${flow.addressText} ${formatScheduleWhen(flow.scheduledAt)}`}
            </Text>
            <Text style={styles.body}>
              {isPoster
                ? travelStatus === 'MOVING' ? 'Vị trí cập nhật trực tiếp trên bản đồ bên dưới.'
                  : travelStatus === 'ARRIVED' ? 'Tasker đang kiểm tra tình trạng trước khi bắt đầu làm.'
                    : flow.isCash
                      ? `Việc này trả tiền mặt trực tiếp ${formatVnd(flow.feeBase)} cho tasker, hệ thống không giữ khoản này. Bạn chưa phải làm gì thêm cho đến khi tasker bắt đầu di chuyển. Nếu cần đổi giờ, hãy đề xuất đổi lịch.`
                      : `Tiền ${formatVnd(flow.feeBase)} đã được lưu trên hệ thống. Bạn chưa phải làm gì thêm cho đến khi tasker bắt đầu di chuyển. Nếu cần đổi giờ, hãy đề xuất đổi lịch.`
                : travelStatus === 'MOVING' ? 'Khi đến nơi, bấm "Tôi đã đến nơi" để bắt đầu làm luôn. Thời gian làm việc tính từ lúc này.'
                  : travelStatus === 'ARRIVED' ? 'Đang chuyển sang bước làm việc, vui lòng đợi trong giây lát.'
                    : flow.isCash
                      ? `Bạn đã được chọn. Việc này người đăng trả tiền mặt trực tiếp ${formatVnd(flow.feeBase)} cho bạn, hệ thống không giữ khoản này. Khi xuất phát, bấm "Chỉ đường" để xem tuyến đường rồi bắt đầu di chuyển.`
                      : `Bạn đã được chọn và người đăng đã lưu ${formatVnd(flow.feeBase)} trên hệ thống. Khi xuất phát, bấm "Chỉ đường" để xem tuyến đường rồi bắt đầu di chuyển.`}
            </Text>
            {!isPoster && travelStatus === 'CONFIRMED' && startMovingLockedReason ? <Text style={styles.muted}>{startMovingLockedReason}</Text> : null}
            {isPoster && travelStatus === 'MOVING' && flow.applicationId && flow.lat != null && flow.lng != null ? (
              <LiveTaskerMap applicationId={flow.applicationId} destination={{ lat: flow.lat, lng: flow.lng }} />
            ) : null}
            {!isPoster && travelStatus === 'MOVING' && flow.sharingMode && flow.sharingMode !== 'background' ? (
              <Alert tone="warning" title={flow.sharingMode === 'denied' ? 'Chưa chia sẻ được vị trí' : 'Chỉ chia sẻ vị trí khi app đang mở'}>
                {flow.sharingMode === 'denied'
                  ? 'Bạn chưa cho phép truy cập vị trí nên người đăng không thấy bạn trên bản đồ. Họ vẫn nhận được các mốc chính qua tin nhắn.'
                  : 'Bạn chưa cho phép "Luôn cho phép" vị trí. Giữ app mở trên đường đi, hoặc bật quyền này trong Cài đặt để chia sẻ cả khi tắt màn hình.'}
              </Alert>
            ) : null}
            {/* Nut nhan tin nam canh "Chi tiet cong viec" o man cha (2026-11-08, dong bo web), khong lap lai o day. */}
            <View style={styles.row}>
              {travelStatus !== 'CONFIRMED' || callWindowOpenWhenConfirmed ? (
                <InlineAction
                  icon="phone" label={`Gọi ${otherName}`}
                  onPress={() => { if (flow.applicationId) void startCall(flow.applicationId, otherName) }} disabled={callDisabled}
                />
              ) : null}
              {/* Qua han doi gio thi an han nut (yeu cau nguoi dung 2026-11-16). */}
              {travelStatus === 'CONFIRMED' && !rescheduleTooLate ? (
                <InlineAction icon="calendar" label="Đổi giờ" onPress={() => flow.setRescheduleOpen(true)} disabled={!!pending} />
              ) : null}
            </View>
            {/* Huy lich hen (UC14, 2026-11-11) - chi Poster, chi khi chua di chuyen. Dung Button day,
                khong phai InlineAction: day la hanh dong huy han khong hoan tac, can noi bat hon cac
                nut phu khac trong the nay. */}
            {isPoster && travelStatus === 'CONFIRMED' ? (
              <Button variant="danger" onPress={flow.handleCancelBooking} loading={flow.cancelling} disabled={flow.cancelling}
                icon={<Feather name="x-circle" size={16} color={colors.textOnBrand} />}>
                Huỷ lịch hẹn
              </Button>
            ) : null}
          </View>
        </Card>
      ) : null}

      {stage === 'working' ? (
        <Card tone="brand">
          <View style={styles.cardGap}>
            <CardLabel icon="tool">Đang thực hiện công việc</CardLabel>
            <Text style={styles.heading}>{isPoster ? `${otherName} đang làm` : 'Đang làm'}</Text>
            <Text style={styles.body}>
              {isPoster
                ? 'Nếu tasker gửi chi phí phát sinh, khoản đó chỉ cộng vào tổng khi bạn đồng ý.'
                : 'Nếu cần thêm vật tư hoặc công ngoài thoả thuận, gửi chi phí phát sinh trước khi tính. Khi xong, bấm "Báo đã xong".'}
            </Text>
            <View style={styles.row}>
              <InlineAction
                icon="phone" label={`Gọi ${otherName}`}
                onPress={() => { if (flow.applicationId) void startCall(flow.applicationId, otherName) }} disabled={callDisabled}
              />
            </View>
            {isPoster && pendingExtra ? (
              <View style={styles.moneyBanner}>
                <Text style={styles.moneyBannerText}>
                  {`${otherName} đề xuất thêm ${formatVnd(pendingExtra.totalMinAmount)} – ${formatVnd(pendingExtra.totalMaxAmount)} ${pendingExtra.items.length === 1 ? pendingExtra.items[0].name : `(${pendingExtra.items.length} khoản)`}`}
                </Text>
                <InlineAction icon="clipboard" label="Xem và duyệt đề xuất" onPress={flow.onOpenChat} />
              </View>
            ) : null}
          </View>
        </Card>
      ) : null}

      {stage === 'review' ? (
        <Card tone="money">
          <View style={styles.cardGap}>
            <CardLabel icon="clipboard" money>{isPoster ? 'Cần bạn xác nhận' : 'Đang chờ xác nhận'}</CardLabel>
            <Text style={styles.heading}>{isPoster ? `${otherName} báo đã xong, kiểm tra và hoàn tất thanh toán` : 'Chờ người đăng xác nhận hoàn tất'}</Text>
            <Text style={styles.body}>
              {isPoster
                ? flow.isCash
                  ? 'Việc này trả tiền mặt trực tiếp, hệ thống không giữ gì để chuyển về tài khoản ngân hàng của tasker. Khi bạn xác nhận hoàn tất, tasker sẽ tự nộp phí nền tảng cho TaskConnect. Nếu có vấn đề, hãy nhắn trước khi xác nhận.'
                  : `Khi bạn xác nhận, ${formatVnd(flow.requiredTotal)} được chuyển cho tasker. Nếu có vấn đề, hãy nhắn trước khi xác nhận.`
                : 'Bạn đã báo xong, đang chờ người đăng kiểm tra và xác nhận để hoàn tất thanh toán.'}
            </Text>
          </View>
        </Card>
      ) : null}

      {/* Don tien mat (dong bo web 2026-11-08): tach theo vai tro, moi the 1 badge. He thong chi ghi nhan
          xac nhan, khong biet 2 ben giao dich the nao. Poster: "Bạn đã trả"; Tasker: CHI the "Phí nền tảng"
          (so tien da nhan da co o the "Bạn đã nhận" cua TaskerMyJobDetailScreen, khong lap lai). */}
      {ended && flow.isCash && isPoster ? (
        <Card tone="money">
          <View style={styles.cardGap}>
            <View style={styles.spaceRow}>
              <CardLabel icon="check-circle" money>Thanh toán</CardLabel>
              <Badge tone="success" icon="check">Đã trả</Badge>
            </View>
            <Text style={styles.heading}>{`Bạn đã trả ${formatVnd(flow.requiredTotal)} cho ${otherName}`}</Text>
            <Text style={styles.muted}>Hệ thống không giữ khoản tiền này.</Text>
          </View>
        </Card>
      ) : null}
      {ended && flow.isCash && !isPoster ? (
        <Card tone="money">
          <View style={styles.cardGap}>
            <View style={styles.spaceRow}>
              <CardLabel icon="file-text" money>Phí nền tảng</CardLabel>
              {flow.feeObligation ? (
                <Badge
                  tone={flow.feeObligation.status === 'PAID' ? 'success' : flow.feeObligation.status === 'OVERDUE' ? 'danger' : 'warning'}
                  icon={flow.feeObligation.status === 'PAID' ? 'check' : flow.feeObligation.status === 'OVERDUE' ? 'alert-triangle' : 'clock'}
                >
                  {flow.feeObligation.status === 'PAID' ? 'Đã nộp' : flow.feeObligation.status === 'OVERDUE' ? 'Quá hạn' : 'Chờ nộp'}
                </Badge>
              ) : null}
            </View>
            {flow.feeObligation && flow.feeObligation.status !== 'PAID' ? (
              <>
                <Text style={styles.heading}>{`Bạn cần tự nộp ${formatVnd(flow.feeObligation.amount)}`}</Text>
                <Text style={styles.body}>
                  {flow.feeObligation.status === 'OVERDUE'
                    ? `Đã quá hạn (${new Date(flow.feeObligation.dueAt).toLocaleString('vi-VN')}) - bạn sẽ không nhận được việc mới cho đến khi nộp xong.`
                    : `Hạn nộp: ${new Date(flow.feeObligation.dueAt).toLocaleString('vi-VN')}. Hệ thống không giữ khoản tiền công nên bạn tự nộp phần phí nền tảng cho TaskConnect.`}
                </Text>
                <Button onPress={() => void flow.handlePayPlatformFee()} loading={flow.feeObligationBusy} disabled={flow.feeObligationBusy}
                  icon={<Feather name="credit-card" size={16} color={colors.textOnBrand} />}>
                  {`Thanh toán ${formatVnd(flow.feeObligation.amount)}`}
                </Button>
              </>
            ) : flow.feeObligation?.status === 'PAID' ? (
              <Text style={styles.heading}>{`Đã nộp đủ phí nền tảng ${formatVnd(flow.feeObligation.amount)}`}</Text>
            ) : (
              <Text style={styles.muted}>Đang tải…</Text>
            )}
            {/* Ghi chu nho (dong bo web 2026-11-08): nhac Tasker nguoi dang da tra, khong dung badge thu 2. */}
            <View style={styles.dashedDivider} />
            <View style={styles.noteRow}>
              <Feather name="check-circle" size={14} color={colors.textMuted} />
              <Text style={[styles.muted, { flex: 1 }]}>{`Người đăng đã trả ${formatVnd(flow.requiredTotal)} trực tiếp cho bạn.`}</Text>
            </View>
          </View>
        </Card>
      ) : null}

      {flow.feeCheckoutUrl ? (
        <PayOSCheckoutModal
          url={flow.feeCheckoutUrl}
          amount={flow.feeObligation?.amount ?? null}
          successNote="Phí nền tảng đã được ghi nhận. Quay lại ứng dụng, trạng thái nghĩa vụ sẽ tự cập nhật trong vài giây."
          onClose={() => { flow.setFeeCheckoutUrl(null); flow.reloadFeeObligation() }}
        />
      ) : null}

      {ended && !flow.isCash ? (
        <Card tone="money">
          <View style={styles.cardGap}>
            <View style={styles.spaceRow}>
              <CardLabel icon="check-circle" money>Thanh toán</CardLabel>
              <Badge tone="success" icon="check">Đã thanh toán</Badge>
            </View>
            <Text style={styles.heading}>
              {isPoster ? `Đã thanh toán cho ${otherName}` : flow.net != null ? `${formatVnd(flow.net)} đang về tài khoản ngân hàng của bạn` : 'Tiền công đang về tài khoản ngân hàng của bạn'}
            </Text>
            <Text style={styles.body}>
              {isPoster
                ? `Bạn đã trả đủ ${formatVnd(flow.requiredTotal)}. Việc đã xong về mặt thanh toán.`
                : `Tổng ${formatVnd(flow.requiredTotal)}${flow.fee != null ? `, phí nền tảng ${formatVnd(flow.fee)}` : ''}.`}
            </Text>
          </View>
        </Card>
      ) : null}

      {/* Tasker: bang tien chi phi phat sinh (Poster da co the "Chi phi phat sinh" rieng tren man chi tiet viec). */}
      {!isPoster && flow.extra
        && (flow.extra.confirmedBatches.length > 0 || flow.extra.approvedBatches.length > 0 || flow.extra.pendingBatch) ? (
        <Card>
          <View style={styles.cardGap}>
            <Text style={styles.heading}>Chi phí phát sinh</Text>
            <MoneyLine label="Giá chốt ban đầu" value={formatVnd(flow.extra.feeBaseAmount)} />
            {/* Chi batch CONFIRMED (da xac nhan gia thuc te) moi cong vao tong - xem Javadoc
                ExtraCostBatchStatus.java (BE). */}
            {flow.extra.confirmedBatches.map((b) => (
              <MoneyLine key={b.id} label={`Đợt ${b.batchNo} · đã xác nhận giá`} value={`+${formatVnd(b.totalAmount ?? 0)}`} />
            ))}
            <View style={styles.divider} />
            <MoneyLine label="Tổng người đăng phải trả" value={formatVnd(flow.extra.requiredTotal)} strong />
            {/* Da duyet KHOANG gia, cho Tasker di mua roi xac nhan gia that - chua tinh vao tong. */}
            {flow.extra.approvedBatches.map((b) => (
              <View key={b.id} style={styles.pendingBatch}>
                <View style={styles.spaceRow}>
                  <Text style={styles.smallLabel}>{`Đợt ${b.batchNo} · đã duyệt khoảng giá`}</Text>
                  <Text style={styles.moneyValue}>{`+${formatVnd(b.totalMinAmount)} – ${formatVnd(b.totalMaxAmount)}`}</Text>
                </View>
                {b.items.map((item) => (
                  <Text key={item.id} style={styles.muted}>
                    {`${item.name} · ${formatVnd(item.minAmount)} – ${formatVnd(item.maxAmount)}`}
                  </Text>
                ))}
                {stage === 'working' ? (
                  <>
                    <InlineAction icon="file-text" label="Xác nhận giá thực tế" onPress={() => flow.setConfirmPriceBatchId(b.id)} />
                    <InlineAction icon="corner-up-left" label="Huỷ khoản này" onPress={() => flow.setWithdrawReasonBatchId(b.id)} />
                  </>
                ) : null}
              </View>
            ))}
            {flow.extra.pendingBatch ? (
              <View style={styles.pendingBatch}>
                <View style={styles.spaceRow}>
                  <Text style={styles.smallLabel}>{`Đợt ${flow.extra.pendingBatch.batchNo} · chờ duyệt`}</Text>
                  <Text style={styles.moneyValue}>
                    {`+${formatVnd(flow.extra.pendingBatch.totalMinAmount)} – ${formatVnd(flow.extra.pendingBatch.totalMaxAmount)}`}
                  </Text>
                </View>
                {flow.extra.pendingBatch.items.map((item) => (
                  <Text key={item.id} style={styles.muted}>
                    {`${item.name} · ${formatVnd(item.minAmount)} – ${formatVnd(item.maxAmount)}`}
                  </Text>
                ))}
                {stage === 'working' ? (
                  <InlineAction
                    icon="corner-up-left" label="Thu hồi đề xuất"
                    disabled={flow.extraBusyId === flow.extra.pendingBatch.id}
                    onPress={() => void flow.withdrawExtra(flow.extra!.pendingBatch!.id)}
                  />
                ) : null}
              </View>
            ) : null}
          </View>
        </Card>
      ) : null}

      {/* Chi hien form khi da biet chac cua so con mo: reviewPair != null (tranh form nhay len roi bien mat luc moi
          vao man hinh sau han) va chua het han (flow.reviewWindowClosed, tu dong tat dung luc het han). */}
      {stage === 'payout' && !mine && flow.reviewPair != null && !windowClosed ? (
        <Card>
          <View style={styles.cardGap}>
            <View style={styles.reviewHead}>
              <Avatar name={otherName} size={44} />
              <Text style={[styles.heading, styles.flex1]}>Đánh giá {otherName}</Text>
            </View>
            <View style={styles.spaceRow}>
              <Stars value={flow.score} size={30} onChange={flow.setScore} />
              {flow.score > 0 ? <Text style={styles.scoreText}>{flow.score}/5</Text> : null}
            </View>
            <View style={styles.wrapRow}>
              {RATE_TAGS[flow.role].map((tag) => (
                <Chip key={tag} selected={flow.tags.includes(tag)} onPress={() => flow.toggleTag(tag)}>{tag}</Chip>
              ))}
            </View>
            <TextField
              label="Nhận xét"
              value={flow.text}
              onChangeText={flow.setText}
              multiline
              maxLength={1000}
              placeholder={isPoster ? 'Tasker đến có đúng giờ không, làm có cẩn thận không' : 'Người đăng mô tả việc có đúng không, xác nhận có nhanh không'}
            />
            {flow.lowScore ? (
              <Alert tone="warning" title="Đánh giá dưới 3 sao cần nêu lý do">
                {`Hãy viết điều chưa ổn để ${otherName} hiểu và cải thiện. Đánh giá không thay đổi số tiền đã thanh toán.`}
              </Alert>
            ) : null}
            {flow.reviewError ? <Alert tone="danger" title="Chưa gửi được">{flow.reviewError}</Alert> : null}
            <Button
              loading={flow.reviewSubmitting}
              disabled={flow.cantRate || flow.reviewSubmitting}
              onPress={() => void flow.handleSubmitReview()}
              icon={<Feather name="send" size={16} color={colors.textOnBrand} />}
            >
              Gửi đánh giá
            </Button>
            {windowEndsAt ? <Text style={styles.smallLabel}>{`Hạn đánh giá: ${formatShortDateTime(windowEndsAt)}`}</Text> : null}
          </View>
        </Card>
      ) : null}

      {/* Het cua so danh gia (14 ngay ke tu luc hoan tat, 2026-11-09) ma minh CHUA gui: khong con form, hien thong bao
          het han kem danh gia cua doi phuong (neu ho da gui truoc do - ReviewWindowExpiryJob cong khai luc het han). */}
      {windowClosed && !mine && ended ? (
        <Card>
          <View style={styles.cardGap}>
            <View style={styles.labelRow}>
              <Feather name="clock" size={18} color={colors.textMuted} />
              <Text style={styles.heading}>Đã hết thời hạn đánh giá</Text>
            </View>
            <Text style={styles.body}>
              {`Thời hạn gửi đánh giá đã kết thúc${windowEndsAt ? ` lúc ${formatShortDateTime(windowEndsAt)}` : ''}. Công việc và cuộc trò chuyện đã đóng, bạn không thể gửi đánh giá nữa. ${theirs ? `${otherName} đã đánh giá bạn:` : `${otherName} cũng không gửi đánh giá.`}`}
            </Text>
            {theirs ? <ReviewItem name={otherName} roleLabel={theirRoleLabel} review={theirs} /> : null}
          </View>
        </Card>
      ) : null}

      {mine ? (
        <Card>
          <View style={styles.cardGap}>
            <View style={styles.labelRow}>
              <Feather name="check-circle" size={18} color={colors.brand} />
              <Text style={styles.heading}>Bạn đã gửi đánh giá {mine.score}/5</Text>
            </View>
            {!theirs ? (
              <Text style={styles.body}>
                {windowClosed
                  ? `Đã hết thời hạn đánh giá. ${otherName} không gửi đánh giá, đánh giá của bạn đã được công khai và không sửa được.`
                  : `${otherName} chưa đánh giá bạn. Đánh giá của bạn được giữ kín đến khi họ gửi${windowEndsAt ? ` hoặc hết hạn đánh giá (${formatShortDateTime(windowEndsAt)})` : ''}, khi đó cả hai hiện cùng lúc và không sửa được.`}
              </Text>
            ) : (
              <>
                <Text style={styles.smallLabel}>Đánh giá hai chiều · đã công khai</Text>
                <ReviewItem name={otherName} roleLabel={theirRoleLabel} review={theirs} />
              </>
            )}
            <ReviewItem name="Bạn" roleLabel={myRoleLabel} review={mine} />
          </View>
        </Card>
      ) : null}

      {flow.directionsOpen && flow.lat != null && flow.lng != null ? (
        <DirectionsModal
          destination={{ lat: flow.lat, lng: flow.lng, addressText: flow.addressText }}
          onClose={() => flow.setDirectionsOpen(false)}
          actionError={flow.notice?.tone === 'danger' ? flow.notice.text ?? flow.notice.title : null}
          primaryAction={travelStatus === 'CONFIRMED'
            ? {
              label: 'Bắt đầu di chuyển', icon: 'navigation', busy: flow.travelBusy, onPress: flow.handleStartMoving, waitForRoute: true,
              blockedReason: pending ? RESCHEDULE_PENDING_HINT : startMovingLockedReason,
            }
            : travelStatus === 'MOVING'
              ? { label: 'Tôi đã đến nơi', icon: 'map-pin', busy: flow.travelBusy, onPress: () => void flow.handleMarkArrived() }
              : undefined}
        />
      ) : null}
      <RescheduleSheet visible={flow.rescheduleOpen} currentScheduledAt={flow.scheduledAt} onClose={() => flow.setRescheduleOpen(false)} onSubmit={flow.createReschedule} />
      {flow.applicationId ? (
        <>
          <ExtraCostSheet visible={flow.extraOpen} applicationId={flow.applicationId} onClose={() => flow.setExtraOpen(false)} onSubmit={flow.submitExtra} />
          <ConfirmExtraCostPriceSheet
            visible={confirmPriceBatch != null} applicationId={flow.applicationId} batch={confirmPriceBatch}
            onClose={() => flow.setConfirmPriceBatchId(null)}
            onSubmit={(items) => flow.confirmExtraPrice(confirmPriceBatch!.id, items)}
          />
          <WithdrawExtraCostReasonSheet
            visible={withdrawReasonBatch != null} batch={withdrawReasonBatch}
            onClose={() => flow.setWithdrawReasonBatchId(null)}
            onSubmit={(reason) => flow.withdrawExtraWithReason(withdrawReasonBatch!.id, reason)}
          />
        </>
      ) : null}
    </View>
  )
}

/** 1 dong nhan - so tien. */
function MoneyLine({ label, value, strong }: { label: string, value: string, strong?: boolean }) {
  return (
    <View style={styles.spaceRow}>
      <Text style={[styles.muted, styles.flex1]}>{label}</Text>
      <Text style={strong ? styles.moneyValue : styles.moneyLine}>{value}</Text>
    </View>
  )
}

/**
 * Thanh nut dinh day theo stage: Tasker (Chi duong + Bat dau di chuyen / Toi da den noi, Chi phi phat sinh + Bao
 * da xong), Poster (Xac nhan hoan tat khi cho nghiem thu). Nut Nhan tin nam canh "Chi tiet cong viec" o man cha,
 * khong o thanh nay. Cac stage khong co hanh dong chinh tra null. Cung tra null khi luong khong hoat dong de man cha
 * dung thanh nut cu cua minh.
 */
export function PostAssignmentActionBar({ flow }: { flow: PostAssignmentController }) {
  if (!flow.active) return null
  const { isPoster, stage, travelStatus } = flow

  // Nut nhan tin KHONG con o thanh nay (2026-11-08, dong bo web): nam canh "Chi tiet cong viec" o man cha.
  // Giong web: "Bat dau di chuyen" chi nam trong man Chi duong, Tasker phai mo ban do truoc moi bat dau duoc.
  if (!isPoster && stage === 'booked' && travelStatus === 'CONFIRMED') {
    return (
      <StickyActionBar>
        <View style={styles.flex1}>
          <Button onPress={flow.openDirections} disabled={flow.lat == null}
            icon={<Feather name="navigation" size={16} color={flow.lat == null ? colors.textFaint : colors.textOnBrand} />}>
            Chỉ đường
          </Button>
        </View>
      </StickyActionBar>
    )
  }

  if (!isPoster && stage === 'booked' && travelStatus === 'MOVING') {
    return (
      <StickyActionBar>
        <View style={styles.flex1}>
          <Button variant="secondary" onPress={flow.openDirections} disabled={flow.lat == null}
            icon={<Feather name="navigation" size={16} color={colors.brand} />}>
            Chỉ đường
          </Button>
        </View>
        <View style={styles.flex1}>
          <Button onPress={() => void flow.handleMarkArrived()} loading={flow.travelBusy} disabled={flow.travelBusy}
            icon={<Feather name="map-pin" size={16} color={colors.textOnBrand} />}>
            Tôi đã đến nơi
          </Button>
        </View>
      </StickyActionBar>
    )
  }

  if (!isPoster && stage === 'working') {
    return (
      <StickyActionBar>
        {flow.extra?.paymentMethod === 'FULL_ESCROW' ? (
          <View style={styles.flex1}>
            <Button variant="secondary" onPress={() => flow.setExtraOpen(true)} disabled={!flow.canSubmitExtra}
              icon={<Feather name="file-plus" size={16} color={flow.canSubmitExtra ? colors.brand : colors.textFaint} />}>
              Chi phí phát sinh
            </Button>
          </View>
        ) : null}
        <View style={styles.flex1}>
          <Button onPress={flow.handleReportDone} loading={flow.completing} disabled={flow.completing}
            icon={<Feather name="check" size={16} color={colors.textOnBrand} />}>
            Báo đã xong
          </Button>
        </View>
      </StickyActionBar>
    )
  }

  if (isPoster && stage === 'review') {
    return (
      <StickyActionBar>
        <View style={styles.flex1}>
          <Button onPress={flow.handleConfirmCompletion} loading={flow.completing} disabled={flow.completing}
            icon={<Feather name="check" size={16} color={colors.textOnBrand} />}>
            Xác nhận hoàn tất
          </Button>
        </View>
      </StickyActionBar>
    )
  }

  // ARRIVED (Tasker tu chuyen sang lam) khong co nut nao trong luc dang goi API, tranh bam trung. Chi khi goi loi (vd mat
  // mang) moi hien "Thu lai", neu khong Tasker ket o day den khi mo lai man.
  if (!isPoster && travelStatus === 'ARRIVED' && stage === 'booked') {
    if (flow.travelBusy || flow.notice?.tone !== 'danger') return null
    return (
      <StickyActionBar>
        <View style={styles.flex1}>
          <Button onPress={() => void flow.handleStartWorking()}
            icon={<Feather name="refresh-cw" size={16} color={colors.textOnBrand} />}>
            Thử lại
          </Button>
        </View>
      </StickyActionBar>
    )
  }
  // Cac stage con lai (payout, rated, poster booked/working...) khong co hanh dong chinh - khong can thanh nut.
  return null
}

const styles = StyleSheet.create({
  stack: { gap: spacing.sp4 },
  cardGap: { gap: spacing.sp3 },
  row: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sp2 },
  wrapRow: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sp2 },
  spaceRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: spacing.sp3 },
  flex1: { flex: 1 },
  flex2: { flex: 2 },
  labelRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.sp2 },
  label: {
    fontFamily: typography.fontSemibold, fontSize: typography.label.fontSize, lineHeight: typography.xs.lineHeight,
    letterSpacing: typography.label.letterSpacing, textTransform: 'uppercase', color: colors.brandStrong,
  },
  smallLabel: { fontFamily: typography.fontMedium, fontSize: typography.xs.fontSize, lineHeight: typography.xs.lineHeight, color: colors.textMuted },
  heading: { fontFamily: typography.fontBold, fontSize: typography.h3.fontSize, lineHeight: typography.h3.lineHeight, letterSpacing: typography.h3.letterSpacing, color: colors.textTitle },
  body: { fontFamily: typography.fontCore, fontSize: typography.body.fontSize, lineHeight: typography.body.lineHeight, color: colors.textBody },
  muted: { fontFamily: typography.fontCore, fontSize: typography.sm.fontSize, lineHeight: typography.sm.lineHeight, color: colors.textMuted },
  inlineAction: {
    flexDirection: 'row', alignItems: 'center', gap: spacing.sp2, minHeight: spacing.tapMin, paddingHorizontal: spacing.sp4,
    borderRadius: radius.pill, borderWidth: borderWidth.hair, borderColor: colors.borderBrand, backgroundColor: colors.surfaceCard, alignSelf: 'flex-start',
  },
  inlineActionText: { fontFamily: typography.fontSemibold, fontSize: typography.sm.fontSize, lineHeight: typography.sm.lineHeight, color: colors.brand },
  pressed: { transform: [{ translateY: 1 }] },
  disabled: { borderColor: colors.border, backgroundColor: colors.bgSunken },
  timeCompare: { flexDirection: 'row', alignItems: 'center', gap: spacing.sp2 },
  timeBox: {
    flex: 1, padding: spacing.sp3, borderRadius: radius.md, backgroundColor: colors.surfaceCard,
    borderWidth: borderWidth.hair, borderColor: colors.border,
  },
  timeBoxNew: { borderStyle: 'dashed', borderColor: colors.brand },
  timeValue: { fontFamily: typography.fontBlack, fontSize: typography.h2.fontSize, lineHeight: typography.h2.lineHeight, color: colors.textTitle, fontVariant: ['tabular-nums'] },
  moneyBanner: { gap: spacing.sp2, padding: spacing.sp3, borderRadius: radius.md, backgroundColor: colors.moneyTint, borderWidth: borderWidth.hair, borderColor: colors.moneyTintStrong },
  moneyBannerText: { fontFamily: typography.fontSemibold, fontSize: typography.body.fontSize, lineHeight: typography.body.lineHeight, color: colors.textOnMoney, fontVariant: ['tabular-nums'] },
  moneyLine: { fontFamily: typography.fontSemibold, fontSize: typography.amountSm.fontSize, lineHeight: typography.amountSm.lineHeight, color: colors.textBody, fontVariant: ['tabular-nums'] },
  moneyValue: { fontFamily: typography.fontBlack, fontSize: typography.amountSm.fontSize, lineHeight: typography.amountSm.lineHeight, color: colors.moneyStrong, fontVariant: ['tabular-nums'] },
  divider: { height: borderWidth.hair, backgroundColor: colors.borderSubtle },
  dashedDivider: { borderTopWidth: 2, borderStyle: 'dashed', borderColor: colors.money, marginVertical: spacing.sp1 },
  noteRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.sp2 },
  pendingBatch: { gap: spacing.sp1, padding: spacing.sp3, borderRadius: radius.md, backgroundColor: colors.moneyTint },
  starsRow: { flexDirection: 'row', alignItems: 'center', gap: 2 },
  starHit: { padding: 2 },
  scoreText: { fontFamily: typography.fontSemibold, fontSize: typography.body.fontSize, lineHeight: typography.body.lineHeight, color: colors.textBody },
  reviewItem: { gap: spacing.sp2, paddingTop: spacing.sp3, borderTopWidth: borderWidth.hair, borderTopColor: colors.borderSubtle },
  reviewHead: { flexDirection: 'row', alignItems: 'center', gap: spacing.sp3 },
  reviewName: { fontFamily: typography.fontSemibold, fontSize: typography.body.fontSize, lineHeight: typography.body.lineHeight, color: colors.textTitle },
})

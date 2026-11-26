import type { MyApplicationResponse, TaskApplicationStatus, TaskStatus } from '../../api/tasks'
import type { MyPlatformFeeObligation } from '../../api/booking'

// Port tu task-connect-fe/src/pages/TaskerJobsPage.tsx (cac ham export dung chung cho danh sach
// va chi tiet) - dung 1 nguon cho ca 2 man hinh mobile, giong cach web dung lai giua
// TaskerJobsPage va TaskerJobDetailPage.

export type StatusTone = 'neutral' | 'success' | 'warning' | 'danger' | 'info'

export const APPLICATION_STATUS_LABEL: Record<TaskApplicationStatus, string> = {
  PENDING: 'Chờ xác nhận',
  ACCEPTED: 'Đã nhận việc',
  NEEDS_RECONFIRM: 'Cần ứng tuyển lại',
  REJECTED: 'Bị từ chối',
  INQUIRING: 'Đang hỏi thêm',
  INVITED: 'Bạn được mời',
  WITHDRAWN: 'Đã rút ứng tuyển',
  REJECTED_AUTO: 'Việc đã giao người khác',
  DECLINED: 'Đã từ chối lời mời',
  INVITE_EXPIRED: 'Lời mời đã hết hạn',
  // Them 2026-11-16 (hop nhat luong moi) - Poster tu thu hoi loi moi truoc khi Tasker phan hoi,
  // khac INVITE_EXPIRED (tu het han) o ngay tren.
  INVITE_REVOKED: 'Người đăng đã thu hồi lời mời',
  CANCELLED: 'Công việc đã huỷ',
  TIME_CHANGED_NEEDS_RECONFIRM: 'Cần bạn xác nhận lại',
}

export const APPLICATION_STATUS_TONE: Record<TaskApplicationStatus, StatusTone> = {
  PENDING: 'info',
  ACCEPTED: 'success',
  NEEDS_RECONFIRM: 'warning',
  REJECTED: 'neutral',
  INQUIRING: 'info',
  INVITED: 'warning',
  WITHDRAWN: 'neutral',
  REJECTED_AUTO: 'neutral',
  DECLINED: 'danger',
  INVITE_EXPIRED: 'neutral',
  INVITE_REVOKED: 'neutral',
  CANCELLED: 'neutral',
  TIME_CHANGED_NEEDS_RECONFIRM: 'warning',
}

const WAITING_STATUSES: TaskApplicationStatus[] = [
  'PENDING', 'INQUIRING', 'INVITED', 'NEEDS_RECONFIRM', 'TIME_CHANGED_NEEDS_RECONFIRM',
]

/** Badge trang thai 1 don - uu tien hasBooking truoc status (don thang cua "Chon nguoi nay" van
 *  giu status=PENDING, xem applicationStatusBadge o web). null = an badge (viec da ket thuc). */
export function applicationStatusBadge(a: MyApplicationResponse): { label: string, tone: StatusTone } | null {
  if (a.hasBooking) {
    if (a.taskStatus === 'COMPLETED') return { label: 'Hoàn tất', tone: 'success' }
    if (a.taskStatus === 'CLOSED') return { label: 'Đã đóng', tone: 'neutral' }
    return { label: 'Đã nhận việc', tone: 'success' }
  }
  if ((a.status === 'PENDING' || a.status === 'INQUIRING' || a.status === 'INVITED') && a.taskStatus === 'OPEN') {
    return { label: 'Đang ghép việc', tone: 'success' }
  }
  if ((a.taskStatus === 'REJECTED' || a.taskStatus === 'CANCELLED' || a.taskStatus === 'EXPIRED') && WAITING_STATUSES.includes(a.status)) return null
  // Viec tu het han (2026-11-13): don bi BE chuyen CANCELLED nhung nhan "Công việc đã huỷ" se sai (khong phai Poster huy).
  if (a.taskStatus === 'EXPIRED') return { label: 'Việc đã hết hạn', tone: 'neutral' }
  return { label: APPLICATION_STATUS_LABEL[a.status], tone: APPLICATION_STATUS_TONE[a.status] }
}

/** Chu thich phan biet 3 trang thai cung badge "Dang ghep viec". */
export function applicationMatchingHint(a: MyApplicationResponse): string | null {
  if (a.hasBooking || a.taskStatus !== 'OPEN') return null
  if (a.status === 'INVITED') return 'Bạn được mời'
  if (a.status === 'INQUIRING') return 'Đang hỏi thêm'
  if (a.status === 'PENDING') return 'Đã ứng tuyển'
  return null
}

/** Don da ket thuc khong con hoat dong - dung de lam toi the va day xuong cuoi danh sach. */
export function isApplicationDimmed(a: MyApplicationResponse): boolean {
  return a.status === 'WITHDRAWN' || a.status === 'REJECTED' || a.status === 'REJECTED_AUTO'
    || a.status === 'CANCELLED'
    // 3 cach 1 loi moi truc tiep dong lai (them 2026-11-16) - don khong con co hoi duoc chon nua
    // nen cung nhom "da ket thuc", xem endedCopy().
    || a.status === 'DECLINED' || a.status === 'INVITE_EXPIRED' || a.status === 'INVITE_REVOKED'
    || a.taskStatus === 'REJECTED' || a.taskStatus === 'CANCELLED' || a.taskStatus === 'EXPIRED'
}

/**
 * Cung ham voi lifecycleStepFor() cua MyTasksPage.tsx (web). ASSIGNED -> 2 "Dang lam", hoac 3
 * "Cho xac nhan" khi awaitingConfirmation = true (Booking AWAITING_CONFIRMATION: Tasker da bao xong,
 * Poster chua nghiem thu). COMPLETED -> 5 (tick "Thanh toan", dang o "Danh gia"), CLOSED -> 6 (xong het).
 */
export function lifecycleStepFor(status: TaskStatus, awaitingConfirmation = false): number | null {
  switch (status) {
    case 'PENDING_REVIEW': return 0
    case 'OPEN': return 1
    case 'ASSIGNED': return awaitingConfirmation ? 3 : 2
    case 'COMPLETED': return 5
    case 'CLOSED': return 6
    default: return null
  }
}

export function applicationLifecycleStep(a: MyApplicationResponse): number | null {
  if (a.hasBooking) return lifecycleStepFor(a.taskStatus, a.bookingStatus === 'AWAITING_CONFIRMATION')
  if (a.taskStatus === 'OPEN' && WAITING_STATUSES.includes(a.status)) return 1
  return null
}

/** Viec da duoc chon (co booking) - hasBooking moi la tin hieu dung, ACCEPTED la gia tri legacy. */
export function isAccepted(a: MyApplicationResponse): boolean {
  return a.status === 'ACCEPTED' || a.hasBooking
}

export function isDone(a: MyApplicationResponse): boolean {
  return a.taskStatus === 'COMPLETED' || a.taskStatus === 'CLOSED'
}

export function isMatching(a: MyApplicationResponse): boolean {
  return !a.hasBooking && a.taskStatus === 'OPEN' && WAITING_STATUSES.includes(a.status)
}

/** Dang cho Tasker xac nhan lai (chua booking) - khop taskerNeedsActionCount() o web. */
export function isPendingReconfirm(a: MyApplicationResponse): boolean {
  return (a.status === 'TIME_CHANGED_NEEDS_RECONFIRM' || a.status === 'NEEDS_RECONFIRM') && a.taskStatus === 'OPEN'
}

/** Don DA nhan ma Poster vua de xuat doi gio lam viec, Tasker chua tra loi - khop taskerAcceptedNeedsAction() o web. */
export function isAcceptedNeedsAction(a: MyApplicationResponse): boolean {
  return isAccepted(a) && a.pendingRescheduleProposedTime != null
}

/** Dong thong bao cu the cho don DA nhan co de xuat doi gio dang cho Tasker tra loi (null neu khong co) - khop web. */
export function rescheduleNoticeText(a: MyApplicationResponse): string | null {
  if (!isAcceptedNeedsAction(a) || !a.pendingRescheduleProposedTime) return null
  return `${a.posterName ?? 'Người đăng việc'} đề xuất đổi giờ làm sang ${formatWeekdayTime(a.pendingRescheduleProposedTime)}, đang chờ bạn đồng ý.`
}

/** Dang can Tasker xu ly (xac nhan lai gio hoac tra loi de xuat doi gio) - khop taskerNeedsActionCount() o web. */
export function needsTaskerAction(a: MyApplicationResponse): boolean {
  return isPendingReconfirm(a) || isAcceptedNeedsAction(a)
}

/**
 * Nghia vu phi nen tang CHUA nop cua viec nay (luong tra tien mat) - null neu khong co. Noi theo taskId vi API
 * my-platform-fee-obligations khong kem applicationId; chi tinh don co booking. Khop taskerFeeObligationOf() o web
 * (2026-11-08: viec can nop phi thuoc "Can ban xu ly").
 */
export function feeObligationOf(a: MyApplicationResponse, obligations: MyPlatformFeeObligation[]): MyPlatformFeeObligation | null {
  if (!a.hasBooking) return null
  return obligations.find((o) => o.taskId === a.taskId && o.status !== 'PAID') ?? null
}

/** Dong thong bao no phi nen tang cua 1 viec - khop feeNotice cua ApplicationRow o web. */
export function feeNoticeText(o: MyPlatformFeeObligation): string {
  const due = new Date(o.dueAt).toLocaleString('vi-VN')
  return o.status === 'OVERDUE'
    ? `Đã quá hạn nộp phí nền tảng ${formatVnd(o.amount)} (${due}) - bạn sẽ không nhận được việc mới cho đến khi nộp xong.`
    : `Cần nộp phí nền tảng ${formatVnd(o.amount)} trước ${due}. Hệ thống không giữ khoản tiền công nên bạn tự nộp phần phí nền tảng cho TaskConnect.`
}

export function isEnded(a: MyApplicationResponse): boolean {
  return ['WITHDRAWN', 'REJECTED', 'REJECTED_AUTO', 'DECLINED', 'INVITE_EXPIRED', 'INVITE_REVOKED', 'CANCELLED'].includes(a.status)
    || a.taskStatus === 'REJECTED' || a.taskStatus === 'CANCELLED' || a.taskStatus === 'EXPIRED'
}

export type EndedReason = 'all' | 'declined' | 'withdrawn' | 'cancelled' | 'admin' | 'invite'

export const ENDED_REASON_CHIPS: { value: EndedReason, label: string }[] = [
  { value: 'all', label: 'Tất cả' },
  { value: 'declined', label: 'Không được chọn' },
  { value: 'withdrawn', label: 'Đã rút' },
  { value: 'cancelled', label: 'Việc bị huỷ' },
  { value: 'admin', label: 'Admin từ chối' },
  { value: 'invite', label: 'Lời mời đã đóng' },
]

export function matchesEndedReason(a: MyApplicationResponse, reason: EndedReason): boolean {
  if (reason === 'all') return true
  if (reason === 'declined') return a.status === 'REJECTED' || a.status === 'REJECTED_AUTO'
  if (reason === 'withdrawn') return a.status === 'WITHDRAWN'
  if (reason === 'cancelled') {
    return a.status !== 'REJECTED' && a.status !== 'REJECTED_AUTO' && (a.status === 'CANCELLED' || a.taskStatus === 'CANCELLED' || a.taskStatus === 'EXPIRED')
  }
  if (reason === 'admin') return a.taskStatus === 'REJECTED'
  return a.status === 'DECLINED' || a.status === 'INVITE_EXPIRED' || a.status === 'INVITE_REVOKED'
}

/**
 * Cau mo ta vi sao don dang cho Tasker xac nhan (2026-11-06, gop xac nhan gio va gia thanh 1 nut "Van nhan
 * viec"): Poster doi gio, tu choi de xuat gia, hoac ca hai - khop reconfirmReasonSentence o web.
 */
export function reconfirmReasonSentence(a: MyApplicationResponse): string {
  // previousScheduledAt null khi timeChangePending = gio cu la "thoa thuan", Poster vua chot gio lan dau.
  const timeVerb = a.previousScheduledAt ? 'đổi thời gian mong muốn' : 'chốt thời gian làm việc'
  if (a.timeChangePending && a.priceRejectionPending) return `Người đăng vừa ${timeVerb} và từ chối đề xuất giá của bạn.`
  if (a.priceRejectionPending) return 'Người đăng vừa từ chối đề xuất giá của bạn.'
  return `Người đăng vừa ${timeVerb}.`
}

export interface ScheduleClash {
  first: MyApplicationResponse
  second: MyApplicationResponse
  gapMinutes: number
}

/**
 * 2 viec DA NHAN cach nhau duoi windowMinutes phut (ke ca trung gio) - cung logic findScheduleClashes o web.
 * windowMinutes la tham so he thong booking_conflict_window_minutes (doi tu 60 co dinh 2026-11-05); chua
 * tai duoc (null) thi khong canh bao.
 */
export function findScheduleClashes(jobs: MyApplicationResponse[], windowMinutes: number | null): ScheduleClash[] {
  if (windowMinutes == null) return []
  const sorted = jobs
    .filter((j) => j.taskScheduledAt != null)
    .sort((a, b) => new Date(a.taskScheduledAt!).getTime() - new Date(b.taskScheduledAt!).getTime())
  const clashes: ScheduleClash[] = []
  for (let i = 1; i < sorted.length; i++) {
    const gapMinutes = Math.round(
      (new Date(sorted[i].taskScheduledAt!).getTime() - new Date(sorted[i - 1].taskScheduledAt!).getTime()) / 60000,
    )
    if (gapMinutes < windowMinutes) clashes.push({ first: sorted[i - 1], second: sorted[i], gapMinutes })
  }
  return clashes
}

export interface EndedCopy {
  icon: string
  title: string
  body: string
  endLabel: string
  endAt: string | null
  reason: string | null
}

/** Noi dung the "Ung tuyen da dong" - port endedCopy() cua TaskerJobDetailPage.tsx (icon la ten Feather). */
export function endedCopy(a: MyApplicationResponse): EndedCopy {
  const poster = a.posterName ?? 'Người đăng'
  if (a.status === 'REJECTED') {
    return {
      icon: 'x-circle',
      title: `${poster} đã từ chối ứng tuyển của bạn`,
      body: 'Người đăng đã xem và quyết định không chọn ứng tuyển của bạn cho việc này. Bạn không mất gì và không cần làm gì thêm.',
      endLabel: 'Người đăng từ chối đơn',
      endAt: a.respondedAt,
      reason: null,
    }
  }
  if (a.status === 'REJECTED_AUTO') {
    return {
      icon: 'users',
      title: 'Người đăng đã chọn người khác',
      body: 'Người đăng đã xác nhận một ứng viên khác cho việc này nên ứng tuyển của bạn tự đóng. Bạn không mất gì và không cần làm gì thêm.',
      endLabel: 'Người đăng chọn người khác',
      endAt: a.respondedAt,
      reason: null,
    }
  }
  if (a.status === 'WITHDRAWN') {
    return {
      icon: 'corner-up-left',
      title: 'Bạn đã rút ứng tuyển',
      body: 'Bạn đã chủ động rút ứng tuyển cho việc này trước khi được chọn. Việc này không ảnh hưởng điểm uy tín của bạn.',
      endLabel: 'Bạn rút ứng tuyển',
      endAt: a.respondedAt,
      reason: null,
    }
  }
  // 3 nhanh lien quan loi moi (them 2026-11-16, hop nhat luong moi) - port tu endedCopy()
  // cua TaskerJobDetailPage.tsx (web).
  if (a.status === 'DECLINED') {
    return {
      // Web dung icon Lucide 'mail-x' - Feather (bo mobile dang dung) khong co ten nay, doi sang 'x-circle'.
      icon: 'x-circle',
      title: 'Bạn đã từ chối lời mời này',
      body: `Bạn đã từ chối lời mời của ${poster} cho việc này. ${poster} không mời lại bạn cho đúng việc này được nữa.`,
      endLabel: 'Bạn từ chối lời mời',
      endAt: a.respondedAt,
      reason: null,
    }
  }
  if (a.status === 'INVITE_EXPIRED') {
    return {
      icon: 'clock',
      title: 'Lời mời đã hết hạn',
      body: `Lời mời của ${poster} hết hạn trước khi bạn trả lời. Việc này không ảnh hưởng điểm uy tín của bạn - nếu việc vẫn đang mở, bạn có thể tự ứng tuyển.`,
      endLabel: 'Lời mời hết hạn',
      endAt: a.expiresAt ?? a.respondedAt,
      reason: null,
    }
  }
  if (a.status === 'INVITE_REVOKED') {
    // Web dung icon Lucide 'undo-2' - Feather khong co, doi sang 'rotate-ccw'.
    return {
      icon: 'rotate-ccw',
      title: `${poster} đã thu hồi lời mời`,
      body: `${poster} thu hồi lời mời trước khi bạn trả lời. Nếu việc vẫn đang mở, bạn có thể tự ứng tuyển như bình thường.`,
      endLabel: 'Người đăng thu hồi lời mời',
      endAt: a.respondedAt,
      reason: null,
    }
  }
  if (a.taskStatus === 'REJECTED') {
    return {
      icon: 'shield-off',
      title: 'Việc này bị quản trị viên từ chối',
      body: 'Quản trị viên đã từ chối công việc sau khi kiểm duyệt nên ứng tuyển của bạn tự đóng. Bạn không mất gì và không cần làm gì thêm.',
      endLabel: 'Quản trị viên từ chối việc',
      endAt: a.taskReviewedAt,
      reason: a.taskRejectionReason,
    }
  }
  // Viec tu het han (2026-11-13, TaskExpiryService): don "song" bi BE chuyen CANCELLED nhung KHONG phai do Poster huy -
  // xet truoc nhanh cuoi (neu khong se ghi sai "Poster da huy viec"). Khong co moc thoi gian that cua luc het han nen endAt = null.
  if (a.taskStatus === 'EXPIRED') {
    return {
      icon: 'clock',
      title: 'Việc đã hết hạn',
      body: 'Việc đã quá giờ hẹn mà người đăng chưa chọn người làm nên đã tự đóng. Bạn không mất gì và không cần làm gì thêm.',
      endLabel: 'Việc hết hạn',
      endAt: null,
      reason: null,
    }
  }
  return {
    icon: 'trash-2',
    title: `${poster} đã huỷ việc này`,
    body: 'Người đăng huỷ khi chưa chọn ai, nên ứng tuyển của bạn tự đóng. Bạn không mất gì và không cần làm gì thêm.',
    endLabel: 'Người đăng huỷ việc',
    endAt: a.respondedAt,
    reason: a.taskCancelReason,
  }
}

export interface NextStepCopy {
  title: string
  body: string
  // Dong DA XONG dau mini-timeline (moc createdAt) - INQUIRING la "bat dau hoi them", khong phai
  // "gui ung tuyen" (truoc 2026-11-04 luon ghi "Bạn gửi ứng tuyển", sai voi don chi dang hoi them).
  startLabel: string
  startIcon: string
  pendingLabel: string
  pendingIcon: string
}

/** Noi dung the "Buoc tiep theo" - port nextStepCopy() cua TaskerJobDetailPage.tsx. */
export function nextStepCopy(a: MyApplicationResponse): NextStepCopy {
  if (a.status === 'INQUIRING') {
    return {
      title: 'Đang hỏi thêm trước khi ứng tuyển',
      body: 'Trao đổi với người đăng qua tin nhắn trước. Khi sẵn sàng nhận việc, bấm "Ứng tuyển" để chính thức gửi hồ sơ.',
      startLabel: 'Bạn bắt đầu hỏi thêm',
      startIcon: 'message-circle',
      pendingLabel: 'Bạn gửi ứng tuyển chính thức',
      pendingIcon: 'send',
    }
  }
  if (a.status === 'NEEDS_RECONFIRM') {
    return {
      title: 'Ứng tuyển trước đó không còn hiệu lực',
      body: 'Hồ sơ cũ không tự động được xét lại. Hãy mở lại việc ở mục "Tìm việc" để ứng tuyển lại nếu bạn vẫn muốn nhận.',
      startLabel: 'Bạn gửi ứng tuyển',
      startIcon: 'send',
      pendingLabel: 'Bạn ứng tuyển lại',
      pendingIcon: 'refresh-cw',
    }
  }
  if (a.status === 'TIME_CHANGED_NEEDS_RECONFIRM') {
    return {
      title: 'Cần bạn xác nhận lại thay đổi',
      body: `${reconfirmReasonSentence(a)} Bấm "Vẫn nhận việc" nếu bạn vẫn nhận việc này, hoặc "Rút ứng tuyển" nếu không.`,
      startLabel: 'Bạn gửi ứng tuyển',
      startIcon: 'send',
      pendingLabel: 'Bạn xác nhận lại thay đổi',
      pendingIcon: 'calendar',
    }
  }
  return {
    title: `Chờ ${a.posterName ?? 'người đăng'} chọn người làm`,
    body: 'Người đăng sẽ xem hồ sơ ứng tuyển và chọn người phù hợp. Nếu được chọn, bạn nhận thông báo ngay. Nếu không được chọn, ứng tuyển tự đóng và bạn không mất gì.',
    startLabel: 'Bạn gửi ứng tuyển',
    startIcon: 'send',
    pendingLabel: `${a.posterName ?? 'Người đăng'} chọn người làm`,
    pendingIcon: 'user',
  }
}

export function formatWeekdayTime(iso: string): string {
  const date = new Date(iso)
  const weekday = date.toLocaleDateString('vi-VN', { weekday: 'long' })
  const time = date.toLocaleTimeString('vi-VN', { hour: '2-digit', minute: '2-digit' })
  return `${weekday.charAt(0).toUpperCase()}${weekday.slice(1)}, ${time}`
}

export function formatBudget(amount: number | null): string {
  return amount != null ? `${amount.toLocaleString('vi-VN')}\u00A0đ` : 'Thoả thuận'
}

export function formatVnd(amount: number): string {
  return `${Math.round(amount).toLocaleString('vi-VN')}\u00A0đ`
}

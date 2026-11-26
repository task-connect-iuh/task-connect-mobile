import type { PosterTaskResponse, TaskApplicationDetailResponse, TaskApplicationEventResponse } from '../../api/poster'
import type { TaskStatus } from '../../api/tasks'
import { formatBudget, formatVnd, formatWeekdayTime } from '../tasker/applicationStatus'

export { lifecycleStepFor, formatBudget, formatVnd, formatWeekdayTime } from '../tasker/applicationStatus'

type Tone = 'neutral' | 'success' | 'warning' | 'danger' | 'info'

// Port tu TASK_STATUS_LABEL/TASK_STATUS_TONE cua MyTasksPage.tsx (web).
export const TASK_STATUS_LABEL: Record<TaskStatus, string> = {
  PENDING_REVIEW: 'Chờ duyệt',
  OPEN: 'Đang ghép việc',
  ASSIGNED: 'Đã giao việc',
  COMPLETED: 'Hoàn tất',
  CLOSED: 'Đã đóng',
  CANCELLED: 'Đã huỷ',
  REJECTED: 'Bị admin từ chối',
  EXPIRED: 'Đã hết hạn',
}

export const TASK_STATUS_TONE: Record<TaskStatus, Tone> = {
  PENDING_REVIEW: 'warning',
  OPEN: 'success',
  ASSIGNED: 'info',
  COMPLETED: 'success',
  CLOSED: 'neutral',
  CANCELLED: 'neutral',
  REJECTED: 'danger',
  EXPIRED: 'neutral',
}

export const CATEGORY_ICON_BY_NAME: Record<string, string> = {
  'Điện dân dụng': 'zap',
  'Điện lạnh': 'wind',
  'Điện công nghiệp quy mô nhỏ': 'settings',
  'Cấp thoát nước': 'droplet',
  'Lắp đặt và bảo trì thiết bị nước': 'tool',
}

/** Khop POSTER_EDITABLE_STATUSES (BE) - OPEN/PENDING_REVIEW huy duoc. */
export function isPosterCancellable(status: TaskStatus): boolean {
  return status === 'OPEN' || status === 'PENDING_REVIEW'
}

/** Khop posterNeedsAction() o web features/tasks/needsAction.ts - needsPosterAction do BE tinh tu 3 ly do cu the (tin nhan chat thuong khong tinh). */
export function posterNeedsAction(t: PosterTaskResponse): boolean {
  return (t.status === 'OPEN' && (t.pendingApplicantCount > 0 || t.pendingPriceProposalCount > 0))
    || (t.status === 'ASSIGNED' && t.needsPosterAction)
}

export function isTaskDimmed(t: PosterTaskResponse): boolean {
  return t.status === 'REJECTED' || t.status === 'CANCELLED' || t.status === 'EXPIRED'
}

/** Port needsActionSummary() cua MyTasksPage.tsx - CHI goi khi posterNeedsAction(t) da true. */
export function needsActionSummary(t: PosterTaskResponse): { tone: 'warning' | 'info'; message: string; lines: string[] } {
  if (t.status === 'ASSIGNED') {
    // Moi ly do 1 dong cu the (khop web) - 3 ly do khop TaskResponse.PosterActionState ben BE; tin nhan
    // chat thuong khong tinh. message = cac dong noi bang xuong dong.
    const tasker = t.taskerName ?? 'Người nhận việc'
    const lines: string[] = []
    if (t.pendingRescheduleProposedTime) {
      lines.push(`${tasker} đề xuất đổi giờ làm sang ${formatWeekdayTime(t.pendingRescheduleProposedTime)}, đang chờ bạn đồng ý.`)
    }
    if (t.awaitingCompletionConfirm) {
      lines.push(`${tasker} báo đã hoàn thành công việc, đang chờ bạn xác nhận hoàn tất.`)
    }
    if (t.pendingExtraCostTotal != null) {
      lines.push(`${tasker} gửi chi phí phát sinh ${formatBudget(t.pendingExtraCostTotal)}, đang chờ bạn duyệt.`)
    }
    return { tone: 'warning', message: lines.join('\n'), lines }
  }
  const parts: string[] = []
  if (t.pendingApplicantCount > 0) {
    parts.push(t.newApplicantCount > 0
      ? `${t.newApplicantCount} ứng viên mới (tổng ${t.pendingApplicantCount} đang chờ bạn duyệt)`
      : `${t.pendingApplicantCount} ứng viên đang chờ bạn duyệt`)
  }
  if (t.pendingPriceProposalCount > 0) {
    parts.push(`${t.pendingPriceProposalCount} ứng viên vừa đề xuất giá mới`)
  }
  const message = `Có ${parts.join(', ')}.`
  return { tone: 'warning', message, lines: [message] }
}

function formatDateTime(iso: string): string {
  return new Date(iso).toLocaleString('vi-VN')
}

function describeEvent(e: TaskApplicationEventResponse, taskerName: string | null): string {
  const name = taskerName ?? 'Tasker'
  switch (e.type) {
    case 'CREATED':
      return `Tự ứng tuyển lúc ${formatDateTime(e.occurredAt)} · Mới`
    case 'WITHDRAWN':
      return `Đã rút ứng tuyển lúc ${formatDateTime(e.occurredAt)}` + (e.causedByTimeChange ? ' · giờ mới không phù hợp' : '')
    case 'TIME_RECONFIRMED':
      return `${name} đã đồng ý tiếp tục ứng tuyển với giờ mới`
    case 'PRICE_PROPOSAL_ACCEPTED': {
      const amount = e.amount != null ? formatVnd(e.amount) : ''
      return e.actor === 'TASKER'
        ? `${name} đã đồng ý với đề xuất giá ${amount} của bạn`
        : `Bạn đã đồng ý với đề xuất giá ${amount} của ${name}`
    }
  }
}

const PERSISTENT = new Set(['TIME_RECONFIRMED', 'PRICE_PROPOSAL_ACCEPTED'])

/** Port deriveApplicantBanner() cua TaskCandidatesPage.tsx. */
export function applicantBanner(c: TaskApplicationDetailResponse): { lines: string[]; tone: 'info' | 'success' } | null {
  const events = c.events ?? []
  if (events.length === 0) return null
  const latest = events[events.length - 1]
  if (!PERSISTENT.has(latest.type)) {
    return latest.isNewSinceLastView ? { lines: [describeEvent(latest, c.taskerName)], tone: 'info' } : null
  }
  const byType = new Map<string, TaskApplicationEventResponse>()
  for (let i = events.length - 1; i >= 0 && PERSISTENT.has(events[i].type); i--) {
    if (!byType.has(events[i].type)) byType.set(events[i].type, events[i])
  }
  const lines = [...byType.values()].sort((a, b) => a.occurredAt.localeCompare(b.occurredAt))
    .map((e) => describeEvent(e, c.taskerName))
  return lines.length > 0 ? { lines, tone: 'success' } : null
}

// INVITE_REVOKED (chinh Poster thu hoi loi moi) duoc tinh la da roi vong doi: don do khong con
// chon/tu choi/thuong luong gia duoc nua. Web hien CHUA co trong ENDED_CANDIDATE_STATUSES cua
// TaskCandidatesPage.tsx - lech co y, da bao lai nguoi dung 2026-11-25.
const ENDED_APPLICANT_STATUSES = ['WITHDRAWN', 'REJECTED', 'REJECTED_AUTO', 'DECLINED', 'INVITE_EXPIRED', 'INVITE_REVOKED', 'CANCELLED']

/** Khop isCandidateEnded() o web - ung vien da roi khoi vong doi (rut/bi tu choi/het han/viec huy), chua tung duoc chon:
 *  the cua ho khong hien thong bao/de xuat "cho ban quyet dinh" nao nua. */
export function isApplicantEnded(c: TaskApplicationDetailResponse): boolean {
  return !c.hasBooking && ENDED_APPLICANT_STATUSES.includes(c.status)
}

/** Port applicantAttentionTier(): 2 = de xuat gia cua Tasker dang cho, 1 = co banner, 0 = khong. */
export function applicantAttentionTier(c: TaskApplicationDetailResponse): number {
  if (isApplicantEnded(c)) return 0
  if (c.pendingProposalAmount != null && c.pendingProposalProposedBy === 'TASKER') return 2
  return applicantBanner(c) != null ? 1 : 0
}

/** Don con hieu luc de Poster chon/tu choi (chua co booking, dang cho). */
export function isApplicantActionable(c: TaskApplicationDetailResponse): boolean {
  return !c.hasBooking && c.status === 'PENDING'
}

/**
 * Loi moi Poster da gui ma Tasker chua tra loi - KHONG chon duoc (BE confirm() doi status=PENDING)
 * va cung KHONG tu choi duoc (BE reject() doi status=PENDING); hanh dong dung luc nay la thu hoi
 * loi moi. Khop isOpenInvite cua TaskCandidatesPage.tsx (web).
 */
export function isOpenInvite(c: TaskApplicationDetailResponse): boolean {
  return c.status === 'INVITED' && !c.hasBooking
}

/**
 * "con 2 giờ 15 phút" tu moc expiresAt BE tra ve - null khi khong co han hoac da qua han (noi goi
 * tu quyet dinh hien gi). KHONG tu tinh han o client: nguong invite_expiry_hours nam trong
 * admin.system_parameters, BE da quy ra expires_at tuyet doi. Port formatInviteRemaining() (web).
 */
export function formatInviteRemaining(expiresAt: string | null): string | null {
  if (!expiresAt) return null
  const remainMinutes = Math.floor((new Date(expiresAt).getTime() - Date.now()) / 60000)
  if (remainMinutes <= 0) return null
  const hours = Math.floor(remainMinutes / 60)
  const minutes = remainMinutes % 60
  if (hours === 0) return `còn ${minutes} phút`
  return minutes === 0 ? `còn ${hours} giờ` : `còn ${hours} giờ ${minutes} phút`
}

export function applicantStatusBadge(c: TaskApplicationDetailResponse): { label: string; tone: Tone } {
  if (c.hasBooking) return { label: 'Đã được chọn', tone: 'success' }
  switch (c.status) {
    case 'PENDING': return { label: 'Chờ bạn duyệt', tone: 'warning' }
    case 'INQUIRING': return { label: 'Đang hỏi thêm', tone: 'info' }
    case 'INVITED': return { label: 'Đã mời', tone: 'info' }
    case 'TIME_CHANGED_NEEDS_RECONFIRM':
    case 'NEEDS_RECONFIRM': return { label: 'Chờ xác nhận lại thay đổi', tone: 'warning' }
    case 'REJECTED':
    case 'REJECTED_AUTO': return { label: 'Đã từ chối', tone: 'neutral' }
    case 'WITHDRAWN': return { label: 'Đã rút', tone: 'neutral' }
    case 'DECLINED': return { label: 'Đã từ chối lời mời', tone: 'neutral' }
    case 'INVITE_EXPIRED': return { label: 'Lời mời hết hạn', tone: 'neutral' }
    // Noi ro "ban" de phan biet voi INVITE_EXPIRED (he thong tu quet het han) - khop nhan web.
    case 'INVITE_REVOKED': return { label: 'Bạn đã thu hồi lời mời', tone: 'neutral' }
    case 'CANCELLED': return { label: 'Đã huỷ', tone: 'neutral' }
    default: return { label: 'Đã nhận', tone: 'success' }
  }
}

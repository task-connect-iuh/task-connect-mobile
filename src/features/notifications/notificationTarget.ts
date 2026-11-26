import type { Feather } from '@expo/vector-icons'
import { getApplicationChatStatus } from '../../api/chat'
import type { NotificationItemResponse, NotificationType } from '../../api/notifications'
import { getMyApplications } from '../../api/tasks'

/**
 * Logic hien thi + dieu huong cua 1 thong bao (UC17) - port cua task-connect-fe/src/features/
 * notifications/notificationDisplay.ts. Web dieu huong bang URL (/viec-cua-toi/:taskId,
 * /tim-viec/:taskId, /tin-nhan/:applicationId); mobile anh xa sang man tuong ung trong
 * PosterStack/TaskerStack:
 *  - /viec-cua-toi/:taskId[/ung-vien?applicationId=]  -> PosterTaskDetail { taskId, focusApplicationId }
 *    (mobile gop danh sach ung vien vao chung man chi tiet viec cua Poster)
 *  - /tim-viec/:taskId + state.applicationId           -> TaskerMyJobDetail { applicationId }
 *  - /tin-nhan/:applicationId + state.scrollToMessageId -> ChatDetail { applicationId, scrollToMessageId }
 */

// Icon theo loai - Feather (bo icon mobile dang dung) chon gan nhat voi icon Lucide cua web.
export const TYPE_ICON: Record<NotificationType, keyof typeof Feather.glyphMap> = {
  TASK_APPLICATION_CREATED: 'user-plus',
  TASK_ASSIGNED: 'check-circle',
  EXTRA_COST_APPROVED: 'file-text',
  BOOKING_REPORTED_COMPLETED: 'clock',
  BOOKING_COMPLETED: 'clipboard',
  PAYMENT_RELEASED: 'credit-card',
  REVIEW_INVITED: 'star',
  REVIEW_RECEIVED: 'star',
  TASK_CLOSED: 'archive',
  TASK_CANCELLED: 'x-circle',
  PRICE_PROPOSAL_CREATED: 'dollar-sign',
  PRICE_PROPOSAL_ACCEPTED: 'thumbs-up',
  PRICE_PROPOSAL_REJECTED: 'thumbs-down',
  TASK_APPLICATION_WITHDRAWN: 'user-minus',
  TASK_TIME_CHANGED_NEEDS_RECONFIRM: 'calendar',
  TASK_TIME_RECONFIRMED: 'calendar',
  TASK_APPLICATION_REJECTED: 'x-circle',
  TASK_APPLICATION_REJECTED_AUTO: 'users',
  TASK_REJECTED_BY_ADMIN: 'shield-off',
  TASK_APPLICATION_REJECTED_BY_ADMIN: 'shield-off',
  RESCHEDULE_PROPOSAL_CREATED: 'calendar',
  RESCHEDULE_PROPOSAL_ACCEPTED: 'calendar',
  RESCHEDULE_PROPOSAL_REJECTED: 'calendar',
  RESCHEDULE_PROPOSAL_EXPIRED: 'calendar',
  BOOKING_TASKER_MOVING: 'navigation',
  BOOKING_TASKER_ARRIVED: 'map-pin',
  KYC_APPROVED: 'shield',
  KYC_REJECTED: 'shield-off',
  CERTIFICATION_APPROVED: 'award',
  CERTIFICATION_REJECTED: 'x-circle',
  // Doi ten tien to 2026-11-16 (hop nhat luong moi): TASK_INVITE_* khop dung backend, them 2 gia
  // tri con thieu. Web dung icon Lucide 'mail-x' cho EXPIRED/REVOKED - Feather khong co ten nay,
  // doi sang 'clock'/'rotate-ccw' (dong bo voi applicationStatus.ts endedCopy()).
  TASK_INVITE_RECEIVED: 'send',
  TASK_INVITE_ACCEPTED: 'user-check',
  TASK_INVITE_DECLINED: 'user-minus',
  TASK_INVITE_EXPIRED: 'clock',
  TASK_INVITE_REVOKED: 'rotate-ccw',
  EXTRA_COST_SUBMITTED: 'file-text',
  EXTRA_COST_REJECTED: 'file-text',
  BOOKING_SCHEDULE_REMINDER: 'bell',
  TASK_OVERDUE: 'clock',
  TASK_OVERDUE_APPLICANT: 'clock',
  TASK_EXPIRED: 'clock',
  TASK_URGENT_NEW: 'zap',
}

export type NotificationTarget =
  | { role: 'poster', screen: 'PosterTaskDetail', params: { taskId: string, focusApplicationId?: string } }
  | { role: 'tasker', screen: 'TaskerMyJobDetail', params: { applicationId: string } }
  | { role: 'tasker', screen: 'TaskerMyJobs', params: undefined }
  | { role: 'tasker', screen: 'TaskerJobDetail', params: { taskId: string } }
  | { role: 'tasker', screen: 'TaskerKyc', params: undefined }
  | { role: 'tasker', screen: 'TaskerSkills', params: undefined }
  | { role: null, screen: 'ChatDetail', params: { applicationId: string, scrollToMessageId?: string } }

// Poster nhan, mo dung the ung vien (giong ?applicationId= cua TaskCandidatesPage tren web).
const POSTER_CANDIDATE_TYPES = new Set<NotificationType>([
  'TASK_APPLICATION_CREATED', 'TASK_TIME_RECONFIRMED', 'TASK_APPLICATION_WITHDRAWN',
])
// Luon gui cho Tasker, mo chi tiet don (AppliedJobView tren web tu hien dung the ket thuc/PostAssignmentFlow).
const TASKER_JOB_TYPES = new Set<NotificationType>([
  'TASK_TIME_CHANGED_NEEDS_RECONFIRM', 'TASK_APPLICATION_REJECTED', 'TASK_APPLICATION_REJECTED_AUTO',
  'TASK_APPLICATION_REJECTED_BY_ADMIN', 'TASK_ASSIGNED',
])
// Moc tien do cua booking gui cho Poster, mo chi tiet viec thay vi khung chat (yeu cau nguoi dung 2026-10-31).
const POSTER_BOOKING_TYPES = new Set<NotificationType>([
  'BOOKING_TASKER_MOVING', 'BOOKING_TASKER_ARRIVED', 'BOOKING_REPORTED_COMPLETED',
])
// Nguoi nhan co the la Poster hoac Tasker nen phai hoi vai tro qua chat status. REVIEW_RECEIVED khong kem
// taskId (xem NotificationFacadeImpl.notifyReviewReceived) nen taskId cung lay tu day.
// BOOKING_SCHEDULE_REMINDER (2026-11-04) gui ca 2 ben, mo chi tiet viec cua dung ben nhan - dong bo voi web.
const ROLE_LOOKUP_TYPES = new Set<NotificationType>([
  'RESCHEDULE_PROPOSAL_CREATED', 'RESCHEDULE_PROPOSAL_ACCEPTED', 'RESCHEDULE_PROPOSAL_REJECTED', 'RESCHEDULE_PROPOSAL_EXPIRED',
  'REVIEW_INVITED', 'REVIEW_RECEIVED', 'BOOKING_SCHEDULE_REMINDER',
])

/** Tim don ung tuyen cua chinh Tasker cho 1 task - uu tien don da co booking, roi den don moi nhat. */
async function findMyApplicationIdForTask(taskId: string): Promise<string | null> {
  const apps = (await getMyApplications()).filter((a) => a.taskId === taskId)
  if (apps.length === 0) return null
  const withBooking = apps.find((a) => a.hasBooking)
  if (withBooking) return withBooking.applicationId
  return [...apps].sort((a, b) => b.createdAt.localeCompare(a.createdAt))[0].applicationId
}

/**
 * Man + vai tro can dieu huong toi khi bam 1 thong bao - bam dung resolveNotificationTarget() cua
 * web, them 2 cho mobile tu suy ra vi khong co route theo taskId cho Tasker:
 *  - TASK_CANCELLED gui cho Tasker nhung backend khong kem applicationId -> tim don cua minh
 *    theo taskId (getMyApplications), khong thay thi mo tab "Cong viec".
 *  - TASK_CLOSED gui cho CA 2 ben, khong kem applicationId: tim don cua minh theo taskId truoc,
 *    co -> nguoi nhan la Tasker, khong -> la Poster cua task (web cung lam vay tu 2026-10-31).
 * Loi mang khi tra cuu -> rot xuong duong mac dinh (khung chat) hoac null, khong nem loi ra ngoai.
 */
export async function resolveNotificationTarget(item: NotificationItemResponse): Promise<NotificationTarget | null> {
  const { type, taskId, applicationId } = item

  if (POSTER_CANDIDATE_TYPES.has(type)) {
    return taskId ? { role: 'poster', screen: 'PosterTaskDetail', params: { taskId, focusApplicationId: applicationId ?? undefined } } : null
  }
  // TASK_REJECTED_BY_ADMIN va loi moi truc tiep Tasker da phan hoi (TASK_INVITE_ACCEPTED/DECLINED, 2026-10-28,
  // doi ten tien to 2026-11-16) luon gui cho Poster, mo chi tiet viec cua Poster (nhu web: /viec-cua-toi/:taskId).
  // TASK_OVERDUE (2026-11-13): Poster nhan nhac "viec da qua gio hen" -> mo chi tiet viec de doi gio/huy.
  if (type === 'TASK_REJECTED_BY_ADMIN' || type === 'TASK_OVERDUE' || type === 'TASK_INVITE_ACCEPTED'
    || type === 'TASK_INVITE_DECLINED') {
    return taskId ? { role: 'poster', screen: 'PosterTaskDetail', params: { taskId } } : null
  }
  // KYC/chung chi/loi moi nhan duoc (2026-10-28) luon gui cho Tasker, mo dung man cua Tasker.
  if (type === 'KYC_APPROVED' || type === 'KYC_REJECTED') return { role: 'tasker', screen: 'TaskerKyc', params: undefined }
  if (type === 'CERTIFICATION_APPROVED' || type === 'CERTIFICATION_REJECTED') {
    return { role: 'tasker', screen: 'TaskerSkills', params: undefined }
  }
  // Loi moi het han/bi Poster thu hoi (them 2026-11-16) cung mo list cong viec cua Tasker, giong
  // loi moi nhan duoc - Tasker tu xem lai trang thai don trong tab "Da ket thuc".
  if (type === 'TASK_INVITE_RECEIVED' || type === 'TASK_INVITE_EXPIRED' || type === 'TASK_INVITE_REVOKED') {
    return { role: 'tasker', screen: 'TaskerMyJobs', params: undefined }
  }
  // TASK_URGENT_NEW (2026-11-15): Tasker chua co don nao cho viec nay, mo chi tiet viec trong feed de xem va ung tuyen.
  if (type === 'TASK_URGENT_NEW') {
    return taskId ? { role: 'tasker', screen: 'TaskerJobDetail', params: { taskId } } : { role: 'tasker', screen: 'TaskerMyJobs', params: undefined }
  }
  if (TASKER_JOB_TYPES.has(type)) {
    if (applicationId) return { role: 'tasker', screen: 'TaskerMyJobDetail', params: { applicationId } }
    return null
  }
  // 2026-11-04: BE ghi san vai tro nguoi nhan (recipientRole, V100) - TASK_CLOSED cua Poster khong can tra cuu.
  // TASK_EXPIRED (2026-11-13) gui CA 2 ben nhu TASK_CLOSED: Poster mo chi tiet viec, Tasker mo don cua minh (CANCELLED).
  if ((type === 'TASK_CLOSED' || type === 'TASK_EXPIRED') && taskId && item.recipientRole === 'POSTER') {
    return { role: 'poster', screen: 'PosterTaskDetail', params: { taskId } }
  }
  if (type === 'TASK_CANCELLED' || type === 'TASK_CLOSED' || type === 'TASK_EXPIRED' || type === 'TASK_OVERDUE_APPLICANT') {
    if (!taskId) return null
    try {
      const myAppId = await findMyApplicationIdForTask(taskId)
      if (myAppId) return { role: 'tasker', screen: 'TaskerMyJobDetail', params: { applicationId: myAppId } }
    } catch {
      // Khong tra cuu duoc - roi xuong nhanh mac dinh ben duoi.
    }
    return type === 'TASK_CANCELLED' || type === 'TASK_OVERDUE_APPLICANT' || item.recipientRole === 'TASKER'
      ? { role: 'tasker', screen: 'TaskerMyJobs', params: undefined }
      : { role: 'poster', screen: 'PosterTaskDetail', params: { taskId } }
  }
  if (POSTER_BOOKING_TYPES.has(type) && taskId) return { role: 'poster', screen: 'PosterTaskDetail', params: { taskId } }
  // Nguoi dang xac nhan hoan tat: thong bao nay chi gui cho Tasker.
  if (type === 'BOOKING_COMPLETED' && applicationId) return { role: 'tasker', screen: 'TaskerMyJobDetail', params: { applicationId } }
  // Da biet vai tro tu BE thi khong can hoi chat status (van can khi Poster thieu taskId, vd REVIEW_RECEIVED).
  if (ROLE_LOOKUP_TYPES.has(type) && applicationId && item.recipientRole === 'TASKER') {
    return { role: 'tasker', screen: 'TaskerMyJobDetail', params: { applicationId } }
  }
  if (ROLE_LOOKUP_TYPES.has(type) && taskId && item.recipientRole === 'POSTER') {
    return { role: 'poster', screen: 'PosterTaskDetail', params: { taskId } }
  }
  if (ROLE_LOOKUP_TYPES.has(type) && applicationId) {
    try {
      const status = await getApplicationChatStatus(applicationId)
      return status.viewerRole === 'POSTER'
        ? { role: 'poster', screen: 'PosterTaskDetail', params: { taskId: taskId ?? status.taskId } }
        : { role: 'tasker', screen: 'TaskerMyJobDetail', params: { applicationId } }
    } catch {
      // Rot xuong khung chat ben duoi.
    }
  }
  return applicationId
    ? { role: null, screen: 'ChatDetail', params: { applicationId, scrollToMessageId: item.chatMessageId ?? undefined } }
    : null
}

/** "5 phut truoc"/"3 gio truoc"/... cho thong bao moi, qua 7 ngay hien ngay gio day du. */
export function formatNotificationTime(iso: string): string {
  const date = new Date(iso)
  const minutes = Math.floor((Date.now() - date.getTime()) / 60000)
  if (minutes < 1) return 'Vừa xong'
  if (minutes < 60) return `${minutes} phút trước`
  const hours = Math.floor(minutes / 60)
  if (hours < 24) return `${hours} giờ trước`
  const days = Math.floor(hours / 24)
  if (days < 7) return `${days} ngày trước`
  const p = (n: number) => String(n).padStart(2, '0')
  return `${p(date.getHours())}:${p(date.getMinutes())} · ${p(date.getDate())}/${p(date.getMonth() + 1)}/${date.getFullYear()}`
}

/** Nhan nhom theo ngay cho SectionList - "Hom nay"/"Hom qua"/"Truoc do". */
export function dayGroupLabel(iso: string): string {
  const startOfToday = new Date()
  startOfToday.setHours(0, 0, 0, 0)
  const t = new Date(iso).getTime()
  if (t >= startOfToday.getTime()) return 'Hôm nay'
  if (t >= startOfToday.getTime() - 86400000) return 'Hôm qua'
  return 'Trước đó'
}

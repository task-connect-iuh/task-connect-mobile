import { apiFetch } from './client'

// Khop dung vn.taskconnect.notification.api.NotificationType (UC17) va task-connect-fe/src/api/
// notifications.ts - truoc day mobile tu dat 1 danh sach rieng (TASK_COMPLETED, PAYMENT_RECEIVED,
// CHAT_MESSAGE_RECEIVED...) khong co that o backend, thieu 1 nua so loai that.
export type NotificationType =
  | 'TASK_APPLICATION_CREATED' | 'TASK_ASSIGNED' | 'EXTRA_COST_APPROVED' | 'BOOKING_REPORTED_COMPLETED'
  | 'BOOKING_COMPLETED' | 'PAYMENT_RELEASED' | 'REVIEW_INVITED' | 'REVIEW_RECEIVED' | 'TASK_CLOSED'
  | 'TASK_CANCELLED' | 'PRICE_PROPOSAL_CREATED' | 'PRICE_PROPOSAL_ACCEPTED' | 'PRICE_PROPOSAL_REJECTED'
  | 'TASK_APPLICATION_WITHDRAWN' | 'TASK_TIME_CHANGED_NEEDS_RECONFIRM' | 'TASK_TIME_RECONFIRMED'
  | 'TASK_APPLICATION_REJECTED' | 'TASK_APPLICATION_REJECTED_AUTO' | 'TASK_REJECTED_BY_ADMIN'
  | 'TASK_APPLICATION_REJECTED_BY_ADMIN'
  | 'RESCHEDULE_PROPOSAL_CREATED' | 'RESCHEDULE_PROPOSAL_ACCEPTED' | 'RESCHEDULE_PROPOSAL_REJECTED' | 'RESCHEDULE_PROPOSAL_EXPIRED'
  | 'BOOKING_TASKER_MOVING' | 'BOOKING_TASKER_ARRIVED'
  | 'KYC_APPROVED' | 'KYC_REJECTED' | 'CERTIFICATION_APPROVED' | 'CERTIFICATION_REJECTED'
  // Doi ten tien to 2026-11-16 (hop nhat luong moi): backend thuc te la TASK_INVITE_* (module Task),
  // khong phai TASKER_INVITE_* - them 2 gia tri con thieu EXPIRED/REVOKED.
  | 'TASK_INVITE_RECEIVED' | 'TASK_INVITE_ACCEPTED' | 'TASK_INVITE_DECLINED' | 'TASK_INVITE_EXPIRED' | 'TASK_INVITE_REVOKED'
  | 'EXTRA_COST_SUBMITTED' | 'EXTRA_COST_REJECTED'
  // Nhac lich 20:00 toi hom truoc ngay hen, gui ca Poster lan Tasker (2026-11-04).
  | 'BOOKING_SCHEDULE_REMINDER'
  | 'TASK_OVERDUE' | 'TASK_OVERDUE_APPLICANT' | 'TASK_EXPIRED' | 'TASK_URGENT_NEW'

// Khop dung vn.taskconnect.notification.dto.response.NotificationItemResponse - id la UUID (chuoi),
// co da doc la "read" (khong phai "isRead" nhu ban mobile cu - doc nham field nen moi dong luon hien
// "chua doc" va moi lan bam deu goi lai API danh dau doc).
// Khop dung vn.taskconnect.notification.api.NotificationRecipientRole - vai tro cua nguoi nhan trong giao dich.
export type NotificationRecipientRole = 'POSTER' | 'TASKER'

export interface NotificationItemResponse {
  id: string
  type: NotificationType
  // Thong bao nay gui cho minh o vai tro nao - null voi dong cu khong xac dinh duoc (V100).
  recipientRole: NotificationRecipientRole | null
  title: string
  body: string
  taskId: string | null
  applicationId: string | null
  // Chi khac null cho PRICE_PROPOSAL_*/RESCHEDULE_PROPOSAL_* - dung de cuon toi dung card trong khung chat.
  chatMessageId: string | null
  moneyRelated: boolean
  read: boolean
  createdAt: string
}

// Khop dung vn.taskconnect.common.response.PageResponse.
export interface PageResponse<T> {
  content: T[]
  page: number
  size: number
  totalElements: number
  totalPages: number
}

// Payload publish qua WebSocket toi "/user/queue/notifications" (NotificationPushMessage.java).
export interface NotificationPushMessage {
  type: NotificationType
  taskId: string | null
  applicationId: string | null
  unreadCount: number
}

/**
 * Danh sach thong bao cua tai khoan dang dang nhap - phan trang, moi nhat truoc. unreadOnly cho tab
 * "Chua doc", role cho pill "Dang viec"/"Nhan viec" (bo trong = moi vai tro).
 */
export function getNotifications(unreadOnly = false, page = 0, size = 20, role?: NotificationRecipientRole) {
  const roleParam = role ? `&role=${role}` : ''
  return apiFetch<PageResponse<NotificationItemResponse>>(
    `/notifications?unreadOnly=${unreadOnly}&page=${page}&size=${size}${roleParam}`,
  )
}

/** So badge tab "Thong bao" hien tai - tach rieng khoi getNotifications() cho nhe. */
export function getUnreadCount() {
  return apiFetch<number>('/notifications/unread-count')
}

/** Danh dau 1 thong bao da doc. */
export function markAsRead(notificationId: string) {
  return apiFetch<void>(`/notifications/${notificationId}/read`, { method: 'POST' })
}

/** "Danh dau da doc het" - danh dau toan bo thong bao chua doc cua chinh minh. */
export function markAllAsRead() {
  return apiFetch<void>('/notifications/read-all', { method: 'POST' })
}

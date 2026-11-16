import { apiFetch } from './client'
import type { LocationType } from './users'

// Khop dung enum that cua backend, xem vn.taskconnect.task.api.TaskStatus.
// EXPIRED (V114, 2026-11-13): viec OPEN qua gio hen ma chua giao ai thi tu het han (xem TaskExpiryService).
export type TaskStatus = 'PENDING_REVIEW' | 'OPEN' | 'ASSIGNED' | 'COMPLETED' | 'CLOSED' | 'CANCELLED' | 'REJECTED' | 'EXPIRED'

// Khop dung vn.taskconnect.task.api.SuppliesStatus.
export type SuppliesStatus = 'FULL' | 'PARTIAL' | 'UNKNOWN'

// Khop dung vn.taskconnect.task.api.TaskApplicationStatus - 12 gia tri.
export type TaskApplicationStatus =
  | 'PENDING'
  | 'ACCEPTED'
  | 'REJECTED'
  | 'NEEDS_RECONFIRM'
  | 'INQUIRING'
  | 'INVITED'
  | 'WITHDRAWN'
  | 'REJECTED_AUTO'
  | 'DECLINED'
  | 'INVITE_EXPIRED'
  | 'CANCELLED'
  | 'TIME_CHANGED_NEEDS_RECONFIRM'

// Khop dung vn.taskconnect.task.api.TaskApplicationInitiator.
export type TaskApplicationInitiator = 'TASKER' | 'POSTER'

// Khop dung vn.taskconnect.booking.api.BookingStatus.
export type BookingStatus =
  | 'PENDING_ESCROW'
  | 'CONFIRMED'
  | 'MOVING'
  | 'ARRIVED'
  | 'WORKING'
  | 'AWAITING_CONFIRMATION'
  | 'COMPLETED'

export interface TaskFeedItemResponse {
  id: string
  categoryId: string
  categoryName: string
  title: string
  description: string
  addressText: string
  lat: number
  lng: number
  locationType: LocationType | null
  arrivalNotes: string | null
  suppliesStatus: SuppliesStatus
  suppliesNote: string | null
  budgetAmount: number | null
  scheduledAt: string | null
  imageUrls: string[]
  posterId: string
  posterName: string | null
  posterAvatarUrl: string | null
  createdAt: string
  distanceKm: number | null
  // Viec gap (2026-11-15, V115) - xem PosterTaskResponse.urgent; feed uu tien viec gap len dau.
  urgent: boolean
}

export interface ApplyToTaskPayload {
  message?: string
  proposedPrice?: number
  priceReason?: string
}

export interface MyApplicationResponse {
  applicationId: string
  status: TaskApplicationStatus
  initiatedBy: TaskApplicationInitiator
  expiresAt: string | null
  proposedArrivalText: string | null
  message: string | null
  createdAt: string
  respondedAt: string | null
  taskId: string
  taskTitle: string
  taskDescription: string
  taskAddressText: string
  taskLat: number
  taskLng: number
  taskLocationType: LocationType | null
  taskArrivalNotes: string | null
  taskSuppliesStatus: SuppliesStatus
  taskSuppliesNote: string | null
  taskBudgetAmount: number | null
  taskScheduledAt: string | null
  taskStatus: TaskStatus
  categoryId: string
  categoryName: string
  posterName: string | null
  // Ma tai khoan Poster - de Tasker bam avatar mo ho so cong khai cua Poster.
  posterId: string
  taskImageUrls: string[]
  agreedPriceAmount: number | null
  hasBooking: boolean
  bookingStatus: BookingStatus | null
  previousScheduledAt: string | null
  pendingProposalAmount: number | null
  pendingProposalProposedBy: TaskApplicationInitiator | null
  timeChangedAt: string | null
  pendingProposalAt: string | null
  taskRejectionReason: string | null
  taskCancelReason: string | null
  taskReviewedAt: string | null
  distanceKm: number | null
  // Gio lam viec moi do POSTER de xuat, Tasker chua tra loi (null neu khong co) - khop web/BE.
  pendingRescheduleProposedTime: string | null
  // Ngay tien that (2026-10-28, khoi Thong ke o Tong quan): luc tam giu / luc giai ngan, null khi chua co booking / chua giai ngan - khop web/BE.
  escrowHeldAt: string | null
  escrowReleasedAt: string | null
  // Ly do don dang TIME_CHANGED_NEEDS_RECONFIRM (2026-11-06, gop xac nhan gio va gia thanh 1 nut "Van nhan viec"):
  // timeChangePending = Poster da doi gio ma chua xac nhan; priceRejectionPending = Poster da tu choi de xuat gia
  // ma chua co gia moi duoc dong y / chua xac nhan - khop web/BE.
  timeChangePending: boolean
  priceRejectionPending: boolean
  // Viec gap (2026-11-15, V115) - xem PosterTaskResponse.urgent; de the viec cua Tasker hien nhan "Việc cần gấp".
  taskUrgent: boolean
}

/** Feed cong viec dang mo cho Tasker duyet - chi role TASKER goi duoc. */
export function browseOpenTasks(params: { categoryId?: string; keyword?: string } = {}) {
  const search = new URLSearchParams()
  if (params.categoryId) search.set('categoryId', params.categoryId)
  if (params.keyword) search.set('keyword', params.keyword)
  const qs = search.toString()
  return apiFetch<TaskFeedItemResponse[]>(`/tasks${qs ? `?${qs}` : ''}`)
}

/** Chi tiet 1 cong viec dang mo - dung khi Tasker vao thang URL /tim-viec/:id. */
export function getFeedTask(taskId: string) {
  return apiFetch<TaskFeedItemResponse>(`/tasks/${taskId}/browse`)
}

/**
 * 1 viec Tasker da duoc chon (da thanh toan, chua xong) co gio hen trung voi viec dang xem - khop
 * ScheduleConflictResponse o BE. "Trung" = gio hen cach nhau it hon tham so he thong
 * booking_conflict_window_minutes (app khong biet con so nay, chi nhan ket qua da loc).
 */
export interface ScheduleConflict {
  taskId: string
  taskTitle: string
  scheduledAt: string
}

/** Cac viec Tasker da nhan trung gio voi viec nay - rong = khong trung. Chi tham khao, khong chan ung tuyen. */
export function getScheduleConflicts(taskId: string) {
  return apiFetch<ScheduleConflict[]>(`/tasks/${taskId}/schedule-conflicts`)
}

/** Tasker gui don ung tuyen 1 cong viec. */
export function applyToTask(taskId: string, payload: ApplyToTaskPayload) {
  return apiFetch<void>(`/tasks/${taskId}/applications`, { method: 'POST', body: payload })
}

/** Tasker bam "Nhan tin hoi them" - tao don INQUIRING + mo kenh chat ngay. */
export function createInquiry(taskId: string, message: string) {
  return apiFetch<void>(`/tasks/${taskId}/applications/inquire`, { method: 'POST', body: { message } })
}

/** Tasker rut mot don dang PENDING hoac INQUIRING cua chinh minh. */
export function withdrawApplication(taskId: string, applicationId: string) {
  return apiFetch<void>(`/tasks/${taskId}/applications/${applicationId}/withdraw`, { method: 'POST' })
}

/** Tasker bam "Van nhan viec" sau khi Poster doi thoi gian - don TIME_CHANGED_NEEDS_RECONFIRM tro ve PENDING. */
export function reconfirmApplication(taskId: string, applicationId: string) {
  return apiFetch<void>(`/tasks/${taskId}/applications/${applicationId}/reconfirm`, { method: 'POST' })
}

/** Tasker bam "Ung tuyen" tu the "Dang hoi them" - chuyen don INQUIRING thanh PENDING. */
export function applyFromInquiry(taskId: string, applicationId: string) {
  return apiFetch<void>(`/tasks/${taskId}/applications/${applicationId}/apply-from-inquiry`, { method: 'POST' })
}

/** Toan bo don ung tuyen (moi trang thai) cua chinh Tasker dang dang nhap - dung cho man "Viec da nhan". */
export function getMyApplications() {
  return apiFetch<MyApplicationResponse[]>('/tasks/applications/mine')
}

/**
 * 1 dong trong so thu nhap Tasker - khop EarningLedgerEntryResponse.java (port tu web api/tasks.ts). Backend ghep san
 * ten viec/taskId vao WithdrawRequestSummary cua Payment; taskId/taskTitle co the null neu khong suy ra duoc.
 */
export interface EarningLedgerEntry {
  id: string
  bookingId: string | null
  taskId: string | null
  taskTitle: string | null
  bankAccountId: string | null
  amount: number
  status: 'PENDING' | 'PROCESSING' | 'COMPLETED' | 'FAILED'
  failureReason: string | null
  retryCount: number
  nextRetryAt: string | null
  createdAt: string
  completedAt: string | null
}

/** So thu nhap day du (kem ten viec) cua chinh Tasker dang goi, moi nhat truoc. */
export function getMyEarnings() {
  return apiFetch<EarningLedgerEntry[]>('/tasks/applications/my-earnings')
}

/** Khop ApplicationActivityStatsResponse.java - chi so ung tuyen cho khoi "Hieu qua ho so" (Tasker: ty le nhan viec; Poster: ung tuyen/viec). */
export interface ApplicationActivityStats {
  taskerDecidedCount: number
  taskerAcceptedCount: number
  taskerSuccessRatePercent: number | null
  posterPublishedTaskCount: number
  posterApplicationCount: number
  posterAvgApplicationsPerTask: number | null
}

/** GET /tasks/applications/my-activity-stats - chi so ung tuyen cua chinh minh o ca hai vai. */
export function getMyActivityStats() {
  return apiFetch<ApplicationActivityStats>('/tasks/applications/my-activity-stats')
}

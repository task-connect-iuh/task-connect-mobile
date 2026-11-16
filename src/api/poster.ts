import { apiFetch } from './client'
import type { BookingStatus, SuppliesStatus, TaskApplicationInitiator, TaskApplicationStatus, TaskStatus } from './tasks'
import type { LocationType } from './users'

// Port tu task-connect-fe/src/api/tasks.ts (TaskResponse, TaskApplicationResponse...) - mobile
// dung CHUNG endpoint voi web (/tasks/...), khong co nhom /poster/tasks/... rieng.

export interface TimeChangeSummaryResponse {
  changedAt: string
  fromScheduledAt: string | null
  toScheduledAt: string | null
  waitingCount: number
  reconfirmedCount: number
  withdrawnCount: number
}

export interface PosterTaskResponse {
  id: string
  categoryId: string
  categoryName: string
  title: string
  description: string
  addressText: string
  // Toa do dia diem lam viec (khop TaskResponse.lat/lng cua BE/web) - ban do live va canh bao "da den noi".
  lat: number
  lng: number
  locationType: string | null
  arrivalNotes: string | null
  suppliesStatus: SuppliesStatus
  suppliesNote: string | null
  budgetAmount: number | null
  scheduledAt: string | null
  status: TaskStatus
  rejectionReason: string | null
  cancelReason: string | null
  imageUrls: string[]
  createdAt: string
  // Lan doi trang thai cuoi (khop TaskResponse.updatedAt cua BE/web) - dung lam moc ngay cho khoi Thong ke.
  updatedAt: string
  pendingApplicantCount: number
  inquiringApplicantCount: number
  newApplicantCount: number
  pendingPriceProposalCount: number
  budgetLocked: boolean
  suppliesLocked: boolean
  winningApplicationId: string | null
  needsPosterAction: boolean
  // 3 ly do cu the tao nen needsPosterAction (khop web/BE): cho nghiem thu / tong tien chi phi phat
  // sinh dang cho duyet / gio lam viec moi do TASKER de xuat chua tra loi.
  awaitingCompletionConfirm: boolean
  pendingExtraCostTotal: number | null
  pendingRescheduleProposedTime: string | null
  // Ngay tien that (2026-10-28, khoi Thong ke o Tong quan): luc tam giu / luc giai ngan, null khi chua co booking / chua giai ngan - khop web/BE.
  escrowHeldAt: string | null
  escrowReleasedAt: string | null
  // Viec gap (2026-11-15, V115): tu suy ra tu gio hen luc dang/sua gio, chi la nhan - phi y nhu viec thuong.
  urgent: boolean
  finalAmount: number | null
  taskerName: string | null
  timeChangeSummary: TimeChangeSummaryResponse | null
}

export interface TaskApplicationDetailResponse {
  id: string
  taskerId: string
  taskerName: string | null
  taskerAvatarUrl: string | null
  proposedArrivalText: string | null
  message: string | null
  status: TaskApplicationStatus
  initiatedBy: TaskApplicationInitiator
  expiresAt: string | null
  createdAt: string
  respondedAt: string | null
  agreedPriceAmount: number | null
  pendingProposalAmount: number | null
  pendingProposalProposedBy: TaskApplicationInitiator | null
  hasBooking: boolean
  bookingStatus: BookingStatus | null
  events: TaskApplicationEventResponse[]
}

export interface TaskApplicationEventResponse {
  type: 'CREATED' | 'WITHDRAWN' | 'TIME_RECONFIRMED' | 'PRICE_PROPOSAL_ACCEPTED'
  occurredAt: string
  amount: number | null
  actor: TaskApplicationInitiator | null
  causedByTimeChange: boolean
  isNewSinceLastView: boolean
}

export type PaymentMethod = 'FULL_ESCROW' | 'FEE_ONLY_ESCROW'

export interface ExtraCostItem {
  id: string
  name: string
  amount: number
  photoUrl: string | null
}

export interface ExtraCostBatch {
  id: string
  batchNo: number
  status: 'PENDING' | 'APPROVED' | 'REJECTED' | 'WITHDRAWN'
  note: string | null
  items: ExtraCostItem[]
  totalAmount: number
  submittedByName: string | null
  submittedAt: string
}

export interface ExtraCostMoneySummaryResponse {
  feeBaseAmount: number
  paymentMethod: PaymentMethod
  heldAmount: number
  approvedBatches: ExtraCostBatch[]
  pendingBatch: ExtraCostBatch | null
  approvedExtraTotal: number
  requiredTotal: number
  deltaNeeded: number
}

/** Lay danh sach cong viec da dang cua Poster dang dang nhap. */
export function getMyPostedTasks() {
  return apiFetch<PosterTaskResponse[]>('/tasks/mine')
}

/** Lay chi tiet 1 task cua Poster. */
export function getPosterTask(taskId: string) {
  return apiFetch<PosterTaskResponse>(`/tasks/${taskId}`)
}

/** Lay danh sach ung vien cua mot task. */
export function getTaskApplications(taskId: string) {
  return apiFetch<TaskApplicationDetailResponse[]>(`/tasks/${taskId}/applications`)
}

/** Lay chi tiet 1 task cua Poster - bao gom danh sach ung vien (combine 2 calls). */
export async function getPosterTaskDetail(taskId: string) {
  const [task, applications] = await Promise.all([
    getPosterTask(taskId),
    getTaskApplications(taskId),
  ])
  return { task, applications }
}

/**
 * Kiem tra nhanh truoc khi mo lua chon phuong thuc thanh toan (2026-11-08): resolve neu chon duoc, reject ApiError
 * 409 TASKER_SCHEDULE_CONFLICT (message san de toast) neu Tasker da nhan viec khac trung gio.
 */
export function checkCandidateSelectable(taskId: string, applicationId: string) {
  return apiFetch<null>(`/tasks/${taskId}/applications/${applicationId}/selectable`)
}

/** UC11 "Chon nguoi nay" - giu tien escrow + tao booking trong 1 transaction. */
export function confirmApplication(taskId: string, applicationId: string, paymentMethod: PaymentMethod) {
  return apiFetch<unknown>(`/tasks/${taskId}/applications/${applicationId}/confirm`, {
    method: 'POST',
    body: { paymentMethod },
  })
}

/** Poster tu choi 1 don ung tuyen. */
export function rejectApplication(taskId: string, applicationId: string) {
  return apiFetch<unknown>(`/tasks/${taskId}/applications/${applicationId}/reject`, { method: 'POST' })
}

/** Poster tu huy cong viec (OPEN/PENDING_REVIEW) - ly do bat buoc. */
export function cancelTask(taskId: string, cancelReason: string) {
  return apiFetch<void>(`/tasks/${taskId}/cancel`, { method: 'PATCH', body: { cancelReason } })
}

/** Doi moc "da mo trang chi tiet" - fire-and-forget, xem TaskService.markTaskViewedByPoster (BE). */
export function markTaskViewed(taskId: string) {
  return apiFetch<void>(`/tasks/${taskId}/mark-viewed`, { method: 'POST' })
}

/** Doi moc "da xem danh sach ung vien" - fire-and-forget. */
export function markApplicantsViewed(taskId: string) {
  return apiFetch<void>(`/tasks/${taskId}/applications/mark-viewed`, { method: 'POST' })
}

export function getExtraCostSummary(applicationId: string) {
  return apiFetch<ExtraCostMoneySummaryResponse>(`/tasks/applications/${applicationId}/extra-costs/summary`)
}

export function approveExtraCostBatch(applicationId: string, batchId: string) {
  return apiFetch<ExtraCostMoneySummaryResponse>(
    `/tasks/applications/${applicationId}/extra-costs/${batchId}/approve`, { method: 'POST' })
}

export function rejectExtraCostBatch(applicationId: string, batchId: string) {
  return apiFetch<ExtraCostMoneySummaryResponse>(
    `/tasks/applications/${applicationId}/extra-costs/${batchId}/reject`, { method: 'POST' })
}

export function topUpExtraCostEscrow(applicationId: string) {
  return apiFetch<ExtraCostMoneySummaryResponse>(
    `/tasks/applications/${applicationId}/extra-costs/top-up`, { method: 'POST' })
}

export type TaskEditableField = 'budgetAmount' | 'suppliesStatus' | 'suppliesNote'
export const FIELD_LOCKED_ERROR_CODE = 'TSK-409-FIELD_LOCKED_HAS_APPLICANTS'

export interface UpdateTaskPayload {
  locationType?: string | null
  arrivalNotes?: string | null
  suppliesStatus: SuppliesStatus
  suppliesNote?: string | null
  budgetAmount?: number | null
  scheduledAt?: string | null
}

/** Poster sua cong viec (UC07) - chi khi OPEN/PENDING_REVIEW; 409 FIELD_LOCKED khi co don PENDING. */
export function updateTask(taskId: string, payload: UpdateTaskPayload) {
  return apiFetch<PosterTaskResponse>(`/tasks/${taskId}`, { method: 'PATCH', body: payload })
}

export interface ExtraCostItemInput {
  name: string
  amount: number
  photoUrl?: string
}

/** Tasker dang 1 batch chi phi phat sinh moi (port tu web api/tasks.ts). */
export function submitExtraCostBatch(applicationId: string, note: string | undefined, items: ExtraCostItemInput[]) {
  return apiFetch<ExtraCostMoneySummaryResponse>(`/tasks/applications/${applicationId}/extra-costs`, {
    method: 'POST',
    body: { note, items },
  })
}

/** Tasker tu thu hoi batch dang cho duyet cua chinh minh. */
export function withdrawExtraCostBatch(applicationId: string, batchId: string) {
  return apiFetch<ExtraCostMoneySummaryResponse>(
    `/tasks/applications/${applicationId}/extra-costs/${batchId}/withdraw`, { method: 'POST' })
}

export interface ExtraCostImageUploadUrlResponse {
  uploadUrl: string
  publicUrl: string
  expiresAt: string
}

/** Presigned PUT URL de Tasker tai anh minh chung chi phi phat sinh len S3. */
export function createExtraCostImageUploadUrl(applicationId: string, contentType: string) {
  return apiFetch<ExtraCostImageUploadUrlResponse>(
    `/tasks/applications/${applicationId}/extra-cost-images/upload-url`, { method: 'POST', body: { contentType } })
}

// ---------------------------------------------------------------------------
// Dang viec moi (UC06) - port tu task-connect-fe/src/api/tasks.ts, khop CreateTaskRequest.java.
// ---------------------------------------------------------------------------

export interface CreateTaskPayload {
  categoryId: string
  title: string
  description: string
  addressText: string
  lat: number
  lng: number
  locationType?: LocationType
  arrivalNotes?: string
  suppliesStatus: SuppliesStatus
  suppliesNote?: string
  budgetAmount?: number
  scheduledAt?: string
  estimatedWorkersNeeded?: number
  imageUrls?: string[]
}

export interface TaskImageUploadUrlResponse {
  uploadUrl: string
  publicUrl: string
  expiresAt: string
}

/** Dang mot cong viec moi - chi tai khoan mang role TASK_POSTER goi duoc. */
export function createTask(payload: CreateTaskPayload) {
  return apiFetch<PosterTaskResponse>('/tasks', { method: 'POST', body: payload })
}

/** Xin presigned URL de tai 1 anh minh hoa len S3 (toi da 5 anh/viec, tung URL rieng). */
export function createTaskImageUploadUrl(contentType: string) {
  return apiFetch<TaskImageUploadUrlResponse>('/tasks/images-upload-url', { method: 'POST', body: { contentType } })
}

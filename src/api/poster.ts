import { apiFetch } from './client'
import type { BookingStatus, EscrowHoldStatus, SuppliesStatus, TaskApplicationInitiator, TaskApplicationStatus, TaskStatus } from './tasks'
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
  // 2 truong sau chi co gia tri khi bookingStatus = PENDING_ESCROW (dang cho Poster thanh toan) hoac CANCELLED
  // voi escrowStatus FAILED (het han thanh toan lan truoc) - dung de hien badge "Cho ban thanh toan"/"Lan truoc
  // chua thanh toan kip" va nut "Tiep tuc thanh toan" tren the ung vien (khop TaskCandidatesPage.tsx web).
  escrowExpiresAt: string | null
  escrowStatus: EscrowHoldStatus | null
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

/**
 * Khop ExtraCostBatchStatus.java (BE) - mo hinh "khoang gia + xac nhan gia thuc te" (quyet dinh
 * nguoi dung 2026-10-29): APPROVED chi la duyet KHOANG gia, chi CONFIRMED moi cong vao
 * requiredTotal; EXPIRED la lazy-revert khi Tasker khong xac nhan gia kip 6h.
 */
export type ExtraCostBatchStatus = 'PENDING' | 'APPROVED' | 'CONFIRMED' | 'REJECTED' | 'WITHDRAWN' | 'EXPIRED'

/** Khop ExtraCostWithdrawReason.java (BE) - ly do Tasker thu hoi batch da duoc duyet khoang gia. */
export type ExtraCostWithdrawReason = 'OUT_OF_STOCK' | 'WRONG_SPEC' | 'PRICE_MISMATCH' | 'OTHER'

export const EXTRA_COST_WITHDRAW_REASON_LABEL: Record<ExtraCostWithdrawReason, string> = {
  OUT_OF_STOCK: 'Hết hàng',
  WRONG_SPEC: 'Không đúng mẫu',
  PRICE_MISMATCH: 'Chênh giá',
  OTHER: 'Khác',
}

export interface ExtraCostItem {
  id: string
  name: string
  minAmount: number
  maxAmount: number
  /** Gia thuc te - chi khac null sau khi Tasker goi confirm-price (batch CONFIRMED). */
  actualAmount: number | null
  photoUrl: string | null
  /** Anh hoa don, bat buoc khi xac nhan gia thuc te. */
  receiptPhotoUrl: string | null
}

export interface ExtraCostBatch {
  id: string
  batchNo: number
  status: ExtraCostBatchStatus
  note: string | null
  items: ExtraCostItem[]
  /** Tong gia THUC TE - null khi batch chua CONFIRMED (luc do dung totalMin/totalMax). */
  totalAmount: number | null
  totalMinAmount: number
  totalMaxAmount: number
  submittedByAccountId: string | null
  submittedByName: string | null
  submittedAt: string
  reviewedByAccountId: string | null
  reviewedByName: string | null
  reviewedAt: string | null
  /** Han Tasker phai xac nhan gia thuc te (6h ke tu khi Poster duyet khoang gia). */
  confirmDeadlineAt: string | null
  confirmedAt: string | null
  withdrawReasonCode: ExtraCostWithdrawReason | null
  withdrawReasonNote: string | null
}

export interface ExtraCostMoneySummaryResponse {
  feeBaseAmount: number
  paymentMethod: PaymentMethod
  heldAmount: number
  confirmedBatches: ExtraCostBatch[]
  approvedBatches: ExtraCostBatch[]
  pendingBatch: ExtraCostBatch | null
  confirmedExtraTotal: number
  requiredTotal: number
  deltaNeeded: number
  checkoutUrl: string | null
  checkoutExpiresAt: string | null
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

/**
 * Khop dung ConfirmApplicationResponse.java (khong lay truong application long vao, loadDetail() se tai lai danh
 * sach ung vien ngay sau). checkoutUrl chi khac null voi paymentMethod FULL_ESCROW - FEE_ONLY_ESCROW giai ngan
 * dong bo ngay trong confirm() nen luon null (xem TaskApplicationService.confirm(), BE).
 */
export interface ConfirmApplicationResponse {
  bookingId: string
  feeBaseAmount: number
  paymentMethod: PaymentMethod
  escrowHeldAmount: number
  platformFee: number
  payoutEstimate: number
  checkoutUrl: string | null
}

/**
 * UC11 "Chon nguoi nay" - voi FEE_ONLY_ESCROW: giu tien escrow + tao booking CONFIRMED + giao viec (assignTo +
 * tu choi cac ung vien khac) trong 1 transaction. Voi FULL_ESCROW: chi tao booking PENDING_ESCROW, Task VAN OPEN
 * va cac ung vien khac VAN PENDING - giao viec thuc su chi xay ra khi webhook PayOS bao escrow da HELD (xem
 * TaskApplicationService.confirm()/finalizeAfterEscrowHeld(), BE) - checkoutUrl tra ve chi dung duoc 1 lan, man
 * hinh thanh toan phai goi lai requestEscrowCheckoutLink() de xin link moi khi can.
 */
export function confirmApplication(taskId: string, applicationId: string, paymentMethod: PaymentMethod) {
  return apiFetch<ConfirmApplicationResponse>(`/tasks/${taskId}/applications/${applicationId}/confirm`, {
    method: 'POST',
    body: { paymentMethod },
  })
}

/** Poster tu choi 1 don ung tuyen. */
export function rejectApplication(taskId: string, applicationId: string) {
  return apiFetch<unknown>(`/tasks/${taskId}/applications/${applicationId}/reject`, { method: 'POST' })
}

/**
 * Poster tu thu hoi mot loi moi Tasker chua phan hoi (INVITED -> INVITE_REVOKED, 2026-11-16) -
 * dong luon kenh chat cua loi moi do. KHONG chan moi lai nguoi nay sau nay (INVITE_REVOKED khong
 * thuoc BLOCKING_APPLICATION_STATUSES ben BE) - khac han DECLINED (Tasker tu choi).
 * Port revokeInvite() cua task-connect-fe/src/api/tasks.ts.
 */
export function revokeInvite(taskId: string, applicationId: string) {
  return apiFetch<unknown>(`/tasks/${taskId}/invitations/${applicationId}/revoke`, { method: 'POST' })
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
  minAmount: number
  maxAmount: number
  photoUrl?: string
}

/** Khop ConfirmExtraCostPriceRequest.ConfirmedItemPrice (BE) - anh hoa don BAT BUOC. */
export interface ConfirmExtraCostItemPrice {
  itemId: string
  actualAmount: number
  receiptPhotoUrl: string
}

/** Tasker dang 1 batch chi phi phat sinh moi (port tu web api/tasks.ts). */
export function submitExtraCostBatch(applicationId: string, note: string | undefined, items: ExtraCostItemInput[]) {
  return apiFetch<ExtraCostMoneySummaryResponse>(`/tasks/applications/${applicationId}/extra-costs`, {
    method: 'POST',
    body: { note, items },
  })
}

/**
 * Tasker xac nhan gia THUC TE cho batch da duoc duyet khoang gia (APPROVED -> CONFIRMED) - moi
 * khoan phai nam trong khoang da duyet va kem anh hoa don (xem ConfirmExtraCostPriceRequest.java).
 */
export function confirmExtraCostPrice(
  applicationId: string, batchId: string, items: ConfirmExtraCostItemPrice[],
) {
  return apiFetch<ExtraCostMoneySummaryResponse>(
    `/tasks/applications/${applicationId}/extra-costs/${batchId}/confirm-price`,
    { method: 'POST', body: { items } })
}

/**
 * Tasker tu thu hoi batch cua chinh minh. Ly do tuy chon khi batch con PENDING nhung BAT BUOC khi
 * batch da APPROVED (Poster da dong y khoang gia roi - xem TaskExtraCostService.withdraw(), BE).
 */
export function withdrawExtraCostBatch(
  applicationId: string, batchId: string,
  reason?: { reasonCode: ExtraCostWithdrawReason; reasonNote?: string },
) {
  return apiFetch<ExtraCostMoneySummaryResponse>(
    `/tasks/applications/${applicationId}/extra-costs/${batchId}/withdraw`,
    { method: 'POST', body: reason })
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

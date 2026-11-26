import { apiFetch } from './client'
import type { LocationType } from './users'

// Khop dung enum that cua backend, xem vn.taskconnect.task.api.TaskStatus.
// EXPIRED (V114, 2026-11-13): viec OPEN qua gio hen ma chua giao ai thi tu het han (xem TaskExpiryService).
export type TaskStatus = 'PENDING_REVIEW' | 'OPEN' | 'ASSIGNED' | 'COMPLETED' | 'CLOSED' | 'CANCELLED' | 'REJECTED' | 'EXPIRED'

// Khop dung vn.taskconnect.task.api.SuppliesStatus.
export type SuppliesStatus = 'FULL' | 'PARTIAL' | 'UNKNOWN'

// Khop dung vn.taskconnect.task.api.TaskApplicationStatus - 13 gia tri. INVITE_REVOKED them
// 2026-11-16 (hop nhat luong "Poster moi Tasker" ve module Task) - Poster tu thu hoi 1 loi moi
// truoc khi Tasker phan hoi, khac DECLINED (Tasker tu choi) va INVITE_EXPIRED (qua han tu dong).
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
  | 'INVITE_REVOKED'
  | 'CANCELLED'
  | 'TIME_CHANGED_NEEDS_RECONFIRM'

// Khop dung vn.taskconnect.task.api.TaskApplicationInitiator.
export type TaskApplicationInitiator = 'TASKER' | 'POSTER'

// Khop dung vn.taskconnect.booking.api.BookingStatus. CANCELLED (addendum 2026-11-11): PENDING_ESCROW
// het han thanh toan, hoac Poster huy 1 booking dang CONFIRMED trong cua so cho phep.
export type BookingStatus =
  | 'PENDING_ESCROW'
  | 'CONFIRMED'
  | 'MOVING'
  | 'ARRIVED'
  | 'WORKING'
  | 'AWAITING_CONFIRMATION'
  | 'COMPLETED'
  | 'CANCELLED'

// Khop dung vn.taskconnect.payment.api.EscrowHoldStatus (01-domain-glossary.md). PENDING = cho PayOS xac nhan giu
// tien; HELD = da giu thanh cong; RELEASED = da giai ngan cho Tasker; REFUNDED = da hoan ve Poster (huy booking);
// FAILED = het han thanh toan ma PayOS khong xac nhan giu duoc (xem PaymentEscrowExpiryJob).
export type EscrowHoldStatus = 'PENDING' | 'HELD' | 'RELEASED' | 'REFUNDED' | 'FAILED'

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

// Loi moi truc tiep (UC09, Poster chu dong moi 1 Tasker goi y) - tu 2026-11-16 hop nhat ve 1 dong
// task_applications status INVITED, khong con bang/endpoint rieng cua module Matching. Port tu
// task-connect-fe/src/api/tasks.ts.

export interface InviteTaskerPayload {
  taskerId: string
  // Don vi VND - neu co, BE gui kem 1 tin nhan PRICE_PROPOSAL trong kenh chat cua loi moi, KHONG
  // ghi truc tiep vao task_applications.proposed_price.
  proposedPrice?: number
  message?: string
}

// Chi 2 truong thuc su duoc dung sau khi goi 3 ham duoi (cap nhat badge/trang thai cuc bo) - BE
// tra ve TaskApplicationResponse day du hon nhung cac man con lai deu refetch qua getMyApplications()/
// getTaskApplications() ngay sau, khong can parse them.
export interface TaskApplicationActionResponse {
  id: string
  status: TaskApplicationStatus
}

/** Poster moi 1 Tasker (tu danh sach AI goi y hoac ung vien) nhan 1 cong viec OPEN cua minh. */
export function inviteTasker(taskId: string, payload: InviteTaskerPayload) {
  return apiFetch<TaskApplicationActionResponse>(`/tasks/${taskId}/invitations`, { method: 'POST', body: payload })
}

/** Tasker chap nhan loi moi - don chuyen INVITED -> PENDING, Poster van phai bam "Chon nguoi nay" (UC11). */
export function acceptInvite(taskId: string, applicationId: string) {
  return apiFetch<TaskApplicationActionResponse>(`/tasks/${taskId}/invitations/${applicationId}/accept`, { method: 'POST' })
}

/** Tasker tu choi loi moi - don chuyen DECLINED, chan Poster moi lai minh cho dung viec nay vinh vien. */
export function declineInvite(taskId: string, applicationId: string) {
  return apiFetch<TaskApplicationActionResponse>(`/tasks/${taskId}/invitations/${applicationId}/decline`, { method: 'POST' })
}

/** Ma loi khi mot Tasker da co don active (ung tuyen/dang hoi/dang duoc moi) cho cung 1 viec - dung de an nut "Moi" o man goi y Tasker. */
export const ALREADY_APPLIED_ERROR_CODE = 'TSK-409-ALREADY_APPLIED'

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

// --- Tro ly AI luc dang viec (UC06) - port tu task-connect-fe/src/api/tasks.ts (2026-11-24, huy
// quyet dinh 2026-10-28 ve bo AI khoi man Dang viec cua mobile, xem docs/PROGRESS-MOBILE.md).

// Khop ClarifyingQuestionResponse.java - 1 cau hoi lam ro AI sinh khi anh chi cho thay trieu
// chung be mat, khong du de xac dinh category (xem TaskImageSuggestionResponse.clarifyingQuestions).
export interface ClarifyingQuestionResponse {
  key: string
  text: string
  placeholder: string
}

// Khop TaskImageSuggestionResponse.java - goi y dien form (tieu de/mo ta/danh muc) tu 1 anh
// minh hoa DA TAI LEN S3 (co publicUrl). available=false nghia la AI het quota/loi mang, cac
// truong con lai deu rong - man dang viec hien toast va de Poster tu dien tay, KHONG chan dang viec.
export interface TaskImageSuggestionResponse {
  available: boolean
  title: string | null
  description: string | null
  suggestedCategoryId: string | null
  suggestedCategoryConfidence: number
  clarifyingQuestions: ClarifyingQuestionResponse[]
}

/** Goi y dien form tu 1 anh da tai len S3 (dung publicUrl vua nhan tu createTaskImageUploadUrl). */
export function analyzeTaskImage(imageUrl: string) {
  return apiFetch<TaskImageSuggestionResponse>('/tasks/analyze-image', {
    method: 'POST',
    body: { imageUrl },
  })
}

// Khop TaskPriceSuggestionResponse.java - goi y muc gia dua tren cac task TUONG TU da chot gia
// trong qua khu, cung category. available=false nghia la chua du du lieu hoac AI loi/het quota.
export interface TaskPriceSuggestionResponse {
  available: boolean
  suggestedAmount: number | null
  sampleSize: number
}

/** Goi y muc gia dua tren title/description/categoryId HIEN TAI tren form (tu AI dien tu anh hoac tu go tay). */
export function suggestTaskPrice(categoryId: string, title: string, description: string) {
  return apiFetch<TaskPriceSuggestionResponse>('/tasks/suggest-price', {
    method: 'POST',
    body: { categoryId, title, description },
  })
}

// Khop AnsweredQuestionRequest.java - 1 cau hoi lam ro da duoc Poster tra loi, gui kem khi goi
// refineClarifyingAnswers (chi gui cau DA tra loi, da loc cau de trong o client).
export interface AnsweredQuestion {
  questionText: string
  answer: string
}

// Khop RefineClarifyingAnswersResponse.java - mo ta da duoc AI gop + viet lai tu mo ta hien tai
// + cac cau tra loi trong sheet "Hoi them". available=false nghia la AI het quota/loi mang - man
// Dang viec tu fallback ve cach ghep tho "{questionText} {answer}." (xem ClarifyAssistantSheet.tsx).
export interface RefineClarifyingAnswersResponse {
  available: boolean
  refinedDescription: string | null
}

/** Gop mo ta hien tai + cac cau tra loi trong sheet "Hoi them" thanh 1 doan mo ta AI viet lai. */
export function refineClarifyingAnswers(originalDescription: string, answers: AnsweredQuestion[]) {
  return apiFetch<RefineClarifyingAnswersResponse>('/tasks/refine-description', {
    method: 'POST',
    body: { originalDescription, answers },
  })
}

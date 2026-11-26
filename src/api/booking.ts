import { apiFetch } from './client'
import type { BookingStatus, EscrowHoldStatus } from './tasks'
import type { PaymentMethod } from './poster'

// Vong doi di chuyen / lam viec / hoan tat cua Booking sau khi da giao viec (ASSIGNED). Port tu
// task-connect-fe/src/api/tasks.ts (khop dung BookingSummary.java) - mobile dung CHUNG endpoint voi web.

/** Khop dung BookingSummary.java. */
export interface BookingSummaryResponse {
  id: string
  applicationId: string
  taskId: string
  posterId: string
  taskerId: string
  feeBaseAmount: number
  paymentMethod: PaymentMethod
  status: BookingStatus
  scheduledAt: string | null
  // Chi khac null tren ket qua cua confirmApplicationCompletion() (giai ngan THAT vua thanh cong) -
  // cac ham khac luon tra null cho 2 truong nay.
  platformFee: number | null
  taskerNetAmount: number | null
  // 3 truong sau chi lien quan man hinh thanh toan escrow (PENDING_ESCROW) - khop BookingSummary.java (BE).
  // checkoutUrl: link PayOS, doc lai moi lan qua requestEscrowCheckoutLink() (idempotent) vi link tra ve tu
  // confirmApplication() chi dung duoc 1 lan. escrowExpiresAt: han chot that cua escrow hold PENDING, null
  // neu booking khong con PENDING_ESCROW hoac la FEE_ONLY_ESCROW. escrowStatus: chi tra cuu khi booking
  // PENDING_ESCROW hoac CANCELLED, dung de phan biet CANCELLED do het han (FAILED, khong bi tru tien) voi
  // CANCELLED do Poster huy sau khi da tra tien (REFUNDED, tien dang hoan ve).
  checkoutUrl: string | null
  escrowExpiresAt: string | null
  escrowStatus: EscrowHoldStatus | null
  // refundCompletedAt them (vang loi hoan tien khi Poster huy booking, 2026-11-26) - khac null khi
  // escrowStatus=REFUNDED VA EscrowRefundPayoutJob da doi chieu PayOS xac nhan chi tien hoan xong.
  refundCompletedAt: string | null
}

/** Tasker bam "Bat dau di chuyen" - Booking chuyen CONFIRMED -> MOVING. */
export function startBookingMoving(applicationId: string) {
  return apiFetch<BookingSummaryResponse>(`/tasks/applications/${applicationId}/booking/start-moving`, { method: 'POST' })
}

/** Tasker bam "Toi da den noi" - Booking chuyen MOVING -> ARRIVED. */
export function markBookingArrived(applicationId: string) {
  return apiFetch<BookingSummaryResponse>(`/tasks/applications/${applicationId}/booking/arrived`, { method: 'POST' })
}

/** Booking chuyen ARRIVED -> WORKING (mobile goi noi tiep ngay sau markBookingArrived, giong web). */
export function startBookingWorking(applicationId: string) {
  return apiFetch<BookingSummaryResponse>(`/tasks/applications/${applicationId}/booking/start-working`, { method: 'POST' })
}

/** Tasker gui vi tri hien tai (dinh ky luc MOVING) de Poster thay marker di chuyen live qua WebSocket. */
export function updateBookingTaskerLocation(applicationId: string, lat: number, lng: number) {
  return apiFetch<BookingSummaryResponse>(`/tasks/applications/${applicationId}/booking/location`, {
    method: 'PATCH',
    body: { lat, lng },
  })
}

/** Tasker bam "Bao da xong" - Booking chuyen WORKING -> AWAITING_CONFIRMATION, cho Poster nghiem thu. */
export function reportApplicationDone(applicationId: string) {
  return apiFetch<BookingSummaryResponse>(`/tasks/applications/${applicationId}/booking/report-done`, { method: 'POST' })
}

/** Poster bam "Xac nhan hoan tat" - Booking COMPLETED, Task COMPLETED va giai ngan THAT cho Tasker. */
export function confirmApplicationCompletion(applicationId: string) {
  return apiFetch<BookingSummaryResponse>(`/tasks/applications/${applicationId}/booking/confirm-complete`, { method: 'POST' })
}

/**
 * Xin lai (idempotent) checkoutUrl PayOS + trang thai that cua 1 booking PENDING_ESCROW (UC11 FULL_ESCROW) - dung
 * de man hinh thanh toan mo lai duoc link khi Poster roi trang giua chung chua tra, hoac khi link cu da het han
 * hien thi. Khop BookingFacade.requestEscrowCheckoutLink() (BE) qua controller TaskApplicationController.
 */
export function requestEscrowCheckoutLink(taskId: string, applicationId: string) {
  return apiFetch<BookingSummaryResponse>(`/tasks/${taskId}/applications/${applicationId}/escrow-checkout-link`, { method: 'POST' })
}

/**
 * Poster huy 1 lich hen dang CONFIRMED truoc gio hen (UC14, 2026-11-11) - Booking chuyen CANCELLED, Task mo lai
 * OPEN, hoan tien 100% neu la luong chuyen khoan (tu dong o backend qua payoutCancellationRefund()). BE tra 409
 * BKG-409-BOOKING_CANCELLATION_WINDOW_EXPIRED neu goi qua sat gio hen - khong tu tinh lai cua so gio ben client
 * (tranh lech dong ho/timezone), de nguyen message loi tu BE hien ra.
 */
export function cancelApplicationBooking(applicationId: string) {
  return apiFetch<BookingSummaryResponse>(`/tasks/applications/${applicationId}/booking/cancel`, { method: 'POST' })
}

// Nghia vu nop phi nen tang cua don tra tien mat (FEE_ONLY_ESCROW) - port tu task-connect-fe/src/api/tasks.ts,
// khop dung PlatformFeeObligationSummary.java. Tao luc Poster nghiem thu, Tasker tu thanh toan qua PayOS.

export type PlatformFeeObligationStatus = 'PENDING' | 'OVERDUE' | 'PAID'

/** Khop dung PlatformFeeObligationSummary.java. */
export interface PlatformFeeObligationSummary {
  id: string
  bookingId: string
  amount: number
  status: PlatformFeeObligationStatus
  dueAt: string
  checkoutUrl: string | null
}

/** Tasker xem nghia vu nop phi nen tang cua booking nay - null neu booking la FULL_ESCROW hoac chua nghiem thu xong. */
export function getPlatformFeeObligation(applicationId: string) {
  return apiFetch<PlatformFeeObligationSummary | null>(`/tasks/applications/${applicationId}/booking/platform-fee`)
}

/** Mot nghia vu phi nen tang CHUA tra, kem ten viec - khop MyPlatformFeeObligation ben web (api/tasks.ts). */
export interface MyPlatformFeeObligation {
  bookingId: string
  taskId: string | null
  taskTitle: string | null
  amount: number
  status: PlatformFeeObligationStatus
  dueAt: string
}

/** Danh sach nghia vu phi nen tang CHUA tra cua chinh Tasker - rong neu khong con no gi. */
export function getMyPlatformFeeObligations() {
  return apiFetch<MyPlatformFeeObligation[]>('/tasks/applications/my-platform-fee-obligations')
}

/** Tasker bam "Thanh toan" cho nghia vu phi nen tang - xin checkoutUrl PayOS. */
export function requestPlatformFeeObligationCheckoutLink(applicationId: string) {
  return apiFetch<PlatformFeeObligationSummary | null>(
    `/tasks/applications/${applicationId}/booking/platform-fee/checkout-link`,
    { method: 'POST' },
  )
}

import { apiFetch } from './client'

// Port tu task-connect-fe/src/api/payment.ts - phan tai khoan nhan tien va chi tra (man Thu nhap, mobile 2026-11-02).
// Theo quy tac ngon ngu cua PROGRESS-PAYMENT-MODULE.md: UI KHONG dung tu "vi"/"rut tien", endpoint backend van giu ten cu.
export type BankAccountStatus = 'PENDING_VERIFICATION' | 'VERIFIED' | 'REJECTED'

export type WithdrawRequestStatus = 'PENDING' | 'PROCESSING' | 'COMPLETED' | 'FAILED'

/** Khop vn.taskconnect.payment.api.dto.BankAccountSummary - maskedAccountNumber da che, vd "******1234". */
export interface BankAccountSummary {
  id: string
  bankBin: string
  maskedAccountNumber: string
  accountHolderName: string
  status: BankAccountStatus
  createdAt: string
}

/** Khop vn.taskconnect.payment.api.dto.WithdrawRequestSummary - ket qua tra ve khi bam "Thu chuyen lai". */
export interface WithdrawRequestSummary {
  id: string
  bookingId: string | null
  bankAccountId: string | null
  amount: number
  status: WithdrawRequestStatus
  failureReason: string | null
  retryCount: number
  nextRetryAt: string | null
  createdAt: string
  completedAt: string | null
}

/**
 * Tong hop tien cho man Tong quan - khop vn.taskconnect.payment.api.dto.OverviewSummary (port tu web). Mobile chi dung
 * heldAsTasker cho the "Tien he thong dang giu cho ban" cua Tasker.
 */
export interface OverviewSummary {
  /** Tong held_amount dang giu (HELD) cua tat ca booking accountId nay la POSTER. */
  heldAsPoster: number
  /** Tong held_amount da giai ngan (RELEASED) cua tat ca booking accountId nay la POSTER. */
  releasedAsPoster: number
  /** Tong held_amount dang giu (HELD) cua tat ca booking accountId nay la TASKER. */
  heldAsTasker: number
  /** Tong tien da chi tra thanh cong (COMPLETED) cho Tasker nay. */
  completedPayouts: number
}

/** Tong hop tam giu/giai ngan cho man Tong quan - GET /payment/overview, dung chung Poster va Tasker. */
export function getOverviewSummary() {
  return apiFetch<OverviewSummary>('/payment/overview')
}

/** Danh sach tai khoan ngan hang da lien ket cua chinh Tasker, moi nhat truoc. */
export function getBankAccounts() {
  return apiFetch<BankAccountSummary[]>('/payment/bank-accounts')
}

/**
 * Lien ket 1 tai khoan ngan hang moi - accountHolderName phai khop ten da KYC VERIFIED (backend tu chuan hoa dau/hoa
 * thuong roi so sanh), nem PAY-400-BANK_ACCOUNT_NAME_MISMATCH neu sai, PAY-409-BANK_ACCOUNT_ALREADY_LINKED neu trung,
 * PAY-409-KYC_NOT_VERIFIED neu chua KYC.
 */
export function linkBankAccount(bankBin: string, bankAccountNumber: string, accountHolderName: string) {
  return apiFetch<BankAccountSummary>('/payment/bank-accounts', {
    method: 'POST',
    body: { bankBin, bankAccountNumber, accountHolderName },
  })
}

/** Kich hoat lai DUNG 1 yeu cau chi tra da FAILED han (het 6 lan tu thu lai) - khong chon lai so tien/tai khoan. */
export function retryWithdrawal(withdrawRequestId: string) {
  return apiFetch<WithdrawRequestSummary>(`/payment/withdrawals/${withdrawRequestId}/retry`, { method: 'POST' })
}

/**
 * Danh sach ngan hang hay dung de lien ket - PayOS khong co endpoint tra danh sach ngan hang kem BIN nen liet ke thu
 * cong, GIONG HET COMMON_BANKS cua web (sua mot ben thi sua ca hai). Backend khong validate bankBin theo danh sach nay.
 */
export const COMMON_BANKS: Array<{ bin: string, name: string }> = [
  { bin: '970436', name: 'Vietcombank' },
  { bin: '970407', name: 'Techcombank' },
  { bin: '970422', name: 'MB Bank' },
  { bin: '970415', name: 'VietinBank' },
  { bin: '970418', name: 'BIDV' },
  { bin: '970416', name: 'ACB' },
  { bin: '970432', name: 'VPBank' },
  { bin: '970403', name: 'Sacombank' },
  { bin: '970441', name: 'VIB' },
  { bin: '970423', name: 'TPBank' },
]

/** Ten ngan hang theo BIN, khong co trong danh sach thi tra lai chinh BIN. */
export function bankNameByBin(bin: string): string {
  return COMMON_BANKS.find((b) => b.bin === bin)?.name ?? bin
}

import { apiFetch } from './client'

// Port tu task-connect-fe/src/api/systemParameters.ts - ty le phi nen tang (tab "Cong viec") va cac
// nguong chat (thu hoi, ghim, dinh kem) de validate phia client.
export interface SystemParametersResponse {
  platformFeeRate: number
  maxConcurrentInvitesPerTask: number
  inviteExpiryHours: number
  chatMessageRecallWindowMinutes: number
  chatMaxPinnedMessagesPerChannel: number
  chatImageMaxCountPerMessage: number
  chatImageMaxSizeMb: number
  chatVideoMaxCountPerMessage: number
  chatVideoMaxSizeMb: number
  chatVideoMaxDurationSeconds: number
  chatFileMaxCountPerMessage: number
  chatFileMaxSizeMb: number
  chatVoiceMaxDurationSeconds: number
  chatVoiceMaxSizeMb: number
  // Them 2026-11-05 (V104, mac dinh 180) - 2 viec cua cung Tasker co gio hen cach nhau it hon so phut nay
  // la trung gio; dung cho banner "Hai viec da nhan sat gio nhau" o TaskerMyJobsScreen.
  bookingConflictWindowMinutes: number
  // Them 2026-11-13 (V114) - gio hen viec OPEN phai cach hien tai it nhat so phut nay (mac dinh 180) khi dang/sua
  // gio/chon Tasker; va so gio an han (mac dinh 24) truoc khi viec co ung vien qua gio hen tu het han.
  taskMinLeadMinutes: number
  taskExpiryGraceHours: number
  // Them 2026-11-15 (V115) - so gio toi da tu luc dang den gio hen de viec duoc coi la viec gap (mac dinh 6); viec hen
  // trong cung ngay Viet Nam cung la gap. Dung de bao truoc "viec nay se duoc gan nhan Viec gap" luc Poster chon gio.
  taskUrgentWindowHours: number
  // Them 2026-11-16 (V117) - so phut truoc gio hen ma de xuat doi gio tu het han va khong tao/dong y duoc nua (mac dinh 60);
  // dung de vo hieu hoa nut "Doi gio" sau moc nay.
  rescheduleProposalExpiryLeadMinutes: number
  // Them 2026-11-16 (V119) - Tasker chi bam duoc "Bat dau di chuyen" khi con toi da so phut nay toi gio hen (mac dinh 180).
  bookingStartMovingLeadMinutes: number
  // Thoi han Poster phai thanh toan escrow sau khi "Chon nguoi nay" voi FULL_ESCROW truoc khi booking tu chuyen
  // PENDING_ESCROW -> CANCELLED (xem PaymentEscrowExpiryJob, BE) - dung de hien dem nguoc tren man hinh thanh toan.
  escrowPaymentTimeoutMinutes: number
}

export function getSystemParameters() {
  return apiFetch<SystemParametersResponse>('/system-parameters')
}

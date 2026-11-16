import type { KycStatus, TaskerSkillResponse } from '../../api/users'

// Trang thai KYC Tasker con viec phai lam - VERIFYING khong tinh vi chi con cho Admin duyet.
const KYC_NEEDS_ACTION = new Set<KycStatus>(['NOT_SUBMITTED', 'REJECTED', 'CANCELLED'])

/**
 * Ly do hien badge "!" o tab Ho so cua Tasker, null neu khong co gi phai lam - port dung logic
 * profileNeedsActionReason() trong AppShell.tsx (web), sua 1 ben thi sua ca 2. KYC uu tien truoc
 * (chua nop KYC thi khoi ky nang con bi khoa, xem TaskerSkillsScreen). Ky nang chi tinh khi Tasker
 * tu lam duoc gi: co chung chi bi tu choi, hoac khong co nhom nao VERIFIED/PENDING.
 */
export function profileNeedsActionReason(kycStatus: KycStatus | null, skills: TaskerSkillResponse[] | null): string | null {
  if (kycStatus && KYC_NEEDS_ACTION.has(kycStatus)) {
    return kycStatus === 'REJECTED' ? 'Hồ sơ xác minh danh tính bị từ chối, cần nộp lại' : 'Bạn chưa xác minh danh tính'
  }
  if (!kycStatus || !skills) return null
  if (skills.some((skill) => skill.verificationStatus === 'REJECTED')) return 'Có chứng chỉ bị từ chối, cần nộp lại'
  if (!skills.some((skill) => skill.verificationStatus === 'VERIFIED' || skill.verificationStatus === 'PENDING')) {
    return 'Bạn chưa khai báo kỹ năng nào để nhận việc'
  }
  return null
}

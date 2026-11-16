import { create } from 'zustand'
import type { KycStatus, TaskerSkillResponse } from '../api/users'

// Trang thai KYC + danh sach ky nang cua chinh Tasker, chi dung cho badge "!" o tab Ho so
// (TaskerTabs.tsx) - port cua useProfileStore.kycStatus + useTaskerSkillsBadgeStore o web
// (AppShell.tsx). useProfileBadgeSync tu fetch; KycScreen/TaskerSkillsScreen ghi de sau moi lan
// tai lai (vua nop/huy) de badge doi ngay ma khong cho push. null = chua tai, khong hien badge.
interface ProfileBadgeStore {
  kycStatus: KycStatus | null
  skills: TaskerSkillResponse[] | null
  setKycStatus: (kycStatus: KycStatus | null) => void
  setSkills: (skills: TaskerSkillResponse[] | null) => void
}

export const useProfileBadgeStore = create<ProfileBadgeStore>((set) => ({
  kycStatus: null,
  skills: null,
  setKycStatus: (kycStatus) => set({ kycStatus }),
  setSkills: (skills) => set({ skills }),
}))

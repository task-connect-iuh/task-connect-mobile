import { create } from 'zustand'

// So viec "Can ban xu ly" (badge tab Cong viec) - port cua useJobsBadgeStore o web.
interface JobsBadgeStore {
  needsActionCount: number
  setNeedsActionCount: (count: number) => void
}

export const useJobsBadgeStore = create<JobsBadgeStore>((set) => ({
  needsActionCount: 0,
  setNeedsActionCount: (count) => set({ needsActionCount: Math.max(0, count) }),
}))

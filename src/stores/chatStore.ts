import { create } from 'zustand'

// Tong so tin nhan chua doc (badge tab Tin nhan) - port cua useChatInboxStore o web.
interface ChatStore {
  totalUnreadCount: number
  setTotalUnreadCount: (count: number) => void
}

export const useChatStore = create<ChatStore>((set) => ({
  totalUnreadCount: 0,
  setTotalUnreadCount: (count) => set({ totalUnreadCount: Math.max(0, count) }),
}))

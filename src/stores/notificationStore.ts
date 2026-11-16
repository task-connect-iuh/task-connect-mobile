import { create } from 'zustand'
import type { NotificationPushMessage } from '../api/notifications'
import type { NotificationTarget } from '../features/notifications/notificationTarget'

interface NotificationStore {
  unreadCount: number
  setUnreadCount: (count: number) => void
  incrementUnreadCount: (delta: number) => void

  lastPush: NotificationPushMessage | null
  setLastPush: (push: NotificationPushMessage) => void

  // Dich dieu huong dang cho khi bam 1 thong bao thuoc vai tro khac vai tro dang xem: doi
  // activeRole lam RootNavigator thay ca stack (PosterStack <-> TaskerStack), navigation cu mat
  // hieu luc, nen phai gui lai dich cho stack moi tu dieu huong sau khi mount (xem
  // usePendingNotificationTarget). Tuong duong setActiveRole() + navigate() lien nhau cua web.
  pendingTarget: NotificationTarget | null
  setPendingTarget: (target: NotificationTarget | null) => void
}

export const useNotificationStore = create<NotificationStore>((set) => ({
  unreadCount: 0,
  setUnreadCount: (count) => set({ unreadCount: count }),
  incrementUnreadCount: (delta) => set((state) => ({
    unreadCount: Math.max(0, state.unreadCount + delta),
  })),

  lastPush: null,
  setLastPush: (push) => set({ lastPush: push }),

  pendingTarget: null,
  setPendingTarget: (target) => set({ pendingTarget: target }),
}))

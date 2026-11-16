import { useCallback, useEffect } from 'react'
import { getInbox } from '../api/chat'
import { useChatStore } from '../stores/chatStore'
import { useChatSocket } from './useChatSocket'
import { useAuthStore } from '../stores/authStore'

/**
 * Giu badge Tin nhan o tab bar dung: lay tong unreadCount tu GET /chat/inbox?tab=ALL luc dau, khi
 * ket noi lai, va moi lan nhan ping /user/queue/inbox (ping khong mang san tong). Mount 1 lan o Tabs.
 */
export function useChatUnreadSync() {
  const loggedIn = useAuthStore((state) => !!state.session)

  const refresh = useCallback(() => {
    getInbox('ALL')
      .then((items) => items.reduce((sum, item) => sum + item.unreadCount, 0))
      .then((total) => useChatStore.getState().setTotalUnreadCount(total))
      .catch(() => {})
  }, [])

  useChatSocket({ applicationId: null, onInboxPing: refresh, onReconnect: refresh })

  useEffect(() => {
    if (loggedIn) refresh()
    else useChatStore.getState().setTotalUnreadCount(0)
  }, [loggedIn, refresh])
}

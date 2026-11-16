import { useCallback, useEffect, useRef } from 'react'
import { AppState } from 'react-native'
import { useWebSocket } from './useWebSocket'
import { getUnreadCount } from '../api/notifications'
import { useAuthStore } from '../stores/authStore'
import { useNotificationStore } from '../stores/notificationStore'
import type { NotificationPushMessage } from '../api/notifications'

/**
 * Giu badge tab "Thong bao" dung - tuong duong phan thong bao cua AppShell.tsx/useAppShellSocket.ts
 * (web): lay so chua doc luc dang nhap, khi ket noi lai va khi app quay lai tu nen; nghe
 * /user/queue/notifications de cap nhat ngay + bao lastPush cho man dang mo tu tai lai. Mount 1 lan
 * o Tabs (truoc day chi mount trong NotificationsScreen nen badge = 0 cho toi khi mo tab do).
 */
export function useNotificationSocket() {
  const { subscribe, isConnected } = useWebSocket()
  const loggedIn = useAuthStore((state) => !!state.session)
  const wasConnected = useRef(false)

  const refresh = useCallback(() => {
    getUnreadCount()
      .then((count) => useNotificationStore.getState().setUnreadCount(count))
      .catch(() => {})
  }, [])

  useEffect(() => subscribe('/user/queue/notifications', (message) => {
    try {
      const push: NotificationPushMessage = JSON.parse(message.body)
      const store = useNotificationStore.getState()
      store.setUnreadCount(push.unreadCount)
      store.setLastPush(push)
    } catch (error) {
      console.error('[NotificationSocket] Failed to parse notification:', error)
    }
  }), [subscribe])

  useEffect(() => {
    if (loggedIn) refresh()
    else useNotificationStore.getState().setUnreadCount(0)
  }, [loggedIn, refresh])

  // Mat ket noi roi noi lai: co the da lo push trong luc mat ket noi - doc lai so that tu server.
  useEffect(() => {
    if (isConnected && !wasConnected.current && loggedIn) refresh()
    wasConnected.current = isConnected
  }, [isConnected, loggedIn, refresh])

  useEffect(() => {
    if (!loggedIn) return undefined
    const sub = AppState.addEventListener('change', (state) => { if (state === 'active') refresh() })
    return () => sub.remove()
  }, [loggedIn, refresh])

  return { isConnected, refresh }
}

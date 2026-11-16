import { useCallback, useEffect } from 'react'
import { AppState } from 'react-native'
import { getMyPostedTasks } from '../api/poster'
import { getMyPlatformFeeObligations } from '../api/booking'
import type { MyPlatformFeeObligation } from '../api/booking'
import { getMyApplications } from '../api/tasks'
import { posterNeedsAction } from '../features/poster/taskStatus'
import { feeObligationOf, needsTaskerAction } from '../features/tasker/applicationStatus'
import { useAuthStore } from '../stores/authStore'
import { useChatStore } from '../stores/chatStore'
import { useJobsBadgeStore } from '../stores/jobsBadgeStore'
import { useNotificationStore } from '../stores/notificationStore'

/**
 * Giu badge "Can ban xu ly" o tab Cong viec dung - port cua effect badge "Viec cua toi" trong
 * AppShell.tsx (web), cung logic voi tab "Can ban xu ly" cua TaskerMyJobsScreen/PosterMyTasksScreen.
 * Khong co kenh WebSocket rieng nen tinh lai luc dau va moi khi so tin nhan chua doc / thong bao
 * thay doi (thong bao moi = ung vien moi, giao viec, de xuat doi gio, bao xong...).
 * Mount 1 lan o Tabs.
 */
export function useJobsBadgeSync(role: 'tasker' | 'poster') {
  const loggedIn = useAuthStore((state) => !!state.session)
  const chatUnreadCount = useChatStore((state) => state.totalUnreadCount)
  const notificationUnreadCount = useNotificationStore((state) => state.unreadCount)
  const lastPush = useNotificationStore((state) => state.lastPush)

  const refresh = useCallback(() => {
    const setCount = useJobsBadgeStore.getState().setNeedsActionCount
    if (role === 'tasker') {
      // Nghia vu phi nen tang (luong tra tien mat) cung tinh vao "Can ban xu ly" - loi API nay khong lam mat badge cac ly do khac.
      Promise.all([getMyApplications(), getMyPlatformFeeObligations().catch((): MyPlatformFeeObligation[] => [])])
        .then(([applications, obligations]) => setCount(
          applications.filter((a) => needsTaskerAction(a) || feeObligationOf(a, obligations) != null).length,
        ))
        .catch(() => {})
    } else {
      getMyPostedTasks()
        .then((tasks) => setCount(tasks.filter(posterNeedsAction).length))
        .catch(() => {})
    }
  }, [role])

  useEffect(() => {
    if (loggedIn) refresh()
    else useJobsBadgeStore.getState().setNeedsActionCount(0)
  }, [loggedIn, refresh, chatUnreadCount, notificationUnreadCount, lastPush])

  // App quay lai tu nen (vd vua xu ly viec tren web) - doc lai de badge khong giu so cu.
  useEffect(() => {
    if (!loggedIn) return undefined
    const sub = AppState.addEventListener('change', (state) => { if (state === 'active') refresh() })
    return () => sub.remove()
  }, [loggedIn, refresh])
}

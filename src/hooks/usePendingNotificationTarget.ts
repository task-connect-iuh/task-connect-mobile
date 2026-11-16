import { useEffect } from 'react'
import { useNavigation } from '@react-navigation/native'
import { useNotificationStore } from '../stores/notificationStore'

/**
 * Hoan tat 1 lan bam thong bao can doi vai tro: NotificationsScreen ghi pendingTarget roi doi
 * activeRole, RootNavigator mount stack moi - hook nay (mount trong PosterTabs/TaskerTabs, la man
 * dau cua stack) doc dich dang cho dung vai tro cua minh va dieu huong toi do, roi xoa dich.
 */
export function usePendingNotificationTarget(role: 'poster' | 'tasker') {
  const navigation = useNavigation<any>()
  const pendingTarget = useNotificationStore((state) => state.pendingTarget)

  useEffect(() => {
    if (!pendingTarget || (pendingTarget.role !== null && pendingTarget.role !== role)) return
    useNotificationStore.getState().setPendingTarget(null)
    if (pendingTarget.screen === 'TaskerMyJobs') navigation.navigate('TaskerTabs', { screen: 'TaskerMyJobs' })
    else navigation.navigate(pendingTarget.screen, pendingTarget.params)
  }, [pendingTarget, role, navigation])
}

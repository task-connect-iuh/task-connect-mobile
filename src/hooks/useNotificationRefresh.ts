import { useEffect, useRef } from 'react'
import { useIsFocused } from '@react-navigation/native'
import type { NotificationType } from '../api/notifications'
import { useNotificationStore } from '../stores/notificationStore'

/**
 * Goi onRefresh moi khi co 1 push thong bao (WebSocket, xem useNotificationSocket.ts) thuoc dung tap
 * `types` - de man hinh dang mo tu tai lai du lieu ma khong bat nguoi dung roi man hinh roi vao lai
 * (2026-10-28). Port cua task-connect-fe/src/features/notifications/useNotificationRefresh.ts.
 * `taskId` tuy chon: truyen vao (khac undefined) thi chi tai lai khi push mang dung taskId do (man chi
 * tiet 1 viec); bo qua thi tai lai voi moi push thuoc `types`. onRefresh duoc giu qua ref nen luon goi
 * ban moi nhat ma khong bat effect chay lai theo moi lan render.
 */
export function useNotificationRefresh(
  types: ReadonlySet<NotificationType>,
  onRefresh: () => void,
  taskId?: string,
) {
  const lastPush = useNotificationStore((state) => state.lastPush)
  // Tab/man ben duoi trong stack van con mount khi nguoi dung dang o noi khac - chi tai lai khi man hinh
  // dang duoc focus; quay lai thi useFocusEffect cua chinh man hinh do da tu tai moi.
  const isFocused = useIsFocused()
  const onRefreshRef = useRef(onRefresh)
  onRefreshRef.current = onRefresh

  useEffect(() => {
    if (!isFocused) return
    if (!lastPush || !types.has(lastPush.type)) return
    if (taskId !== undefined && lastPush.taskId !== taskId) return
    onRefreshRef.current()
    // Chi phan ung voi push MOI - types/taskId on dinh trong vong doi man hinh, khong dua vao deps.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [lastPush])
}

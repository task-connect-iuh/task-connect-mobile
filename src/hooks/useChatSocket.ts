import { useEffect, useRef } from 'react'
import { useWebSocket } from './useWebSocket'
import type { ChatMessageResponse, InboxPingEvent } from '../api/chat'

interface UseChatSocketOptions {
  /** Kenh dang mo (null = chi nhan ping Inbox). */
  applicationId: string | null
  /** Tin nhan/de xuat moi tren dung kenh dang mo (topic /topic/chat/{applicationId}). */
  onMessage?: (message: ChatMessageResponse) => void
  /** Bat ky thay doi nao lien quan Inbox cua chinh minh (queue rieng /user/queue/inbox). */
  onInboxPing?: (event: InboxPingEvent) => void
  /** Goi moi khi (re)connect xong - de refetch bu tin nhan bi lo luc mat ket noi. */
  onReconnect?: () => void
}

/** Port cua useChatSocket web, chay tren ket noi STOMP dung chung cua useWebSocket. */
export function useChatSocket({ applicationId, onMessage, onInboxPing, onReconnect }: UseChatSocketOptions) {
  const { subscribe, isConnected } = useWebSocket()
  const messageRef = useRef(onMessage)
  const pingRef = useRef(onInboxPing)
  const reconnectRef = useRef(onReconnect)
  messageRef.current = onMessage
  pingRef.current = onInboxPing
  reconnectRef.current = onReconnect

  useEffect(() => {
    if (!onInboxPing) return undefined
    return subscribe('/user/queue/inbox', (frame) => pingRef.current?.(JSON.parse(frame.body)))
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [subscribe, !!onInboxPing])

  useEffect(() => {
    if (!applicationId) return undefined
    return subscribe(`/topic/chat/${applicationId}`, (frame) => messageRef.current?.(JSON.parse(frame.body)))
  }, [subscribe, applicationId])

  const wasConnected = useRef(false)
  useEffect(() => {
    if (isConnected && wasConnected.current) reconnectRef.current?.()
    wasConnected.current = isConnected
  }, [isConnected])

  return { isConnected }
}

import { useEffect, useSyncExternalStore } from 'react'
import { AppState } from 'react-native'
import { Client, type IMessage, type StompSubscription } from '@stomp/stompjs'
import { useAuthStore } from '../stores/authStore'

// Backend STOMP la WebSocket thuan o /ws (khong SockJS), xac thuc bang header Authorization trong CONNECT
// (xem WebSocketConfig.java). Chi giu 1 ket noi duy nhat cho ca app: chat, thong bao... cung dung chung.
const API_BASE = process.env.EXPO_PUBLIC_API_BASE_URL ?? 'http://localhost:8080/api/v1'
const WS_URL = `${API_BASE.replace(/\/api\/v1\/?$/, '').replace(/^http/, 'ws')}/ws`

type Handler = (message: IMessage) => void

interface Entry {
  destination: string
  handler: Handler
  sub: StompSubscription | null
}

let client: Client | null = null
let connected = false
let activeToken: string | null = null
let users = 0
const entries = new Set<Entry>()
const listeners = new Set<() => void>()

function setConnected(value: boolean) {
  if (connected === value) return
  connected = value
  listeners.forEach((l) => l())
}

function attach(entry: Entry) {
  if (client?.connected && !entry.sub) {
    entry.sub = client.subscribe(entry.destination, entry.handler)
  }
}

function start(token: string) {
  if (client && activeToken === token) return
  stop()
  activeToken = token
  const next = new Client({
    brokerURL: WS_URL,
    connectHeaders: { Authorization: `Bearer ${token}` },
    reconnectDelay: 4000,
    heartbeatIncoming: 10000,
    heartbeatOutgoing: 10000,
    // React Native: WebSocket text frame cat bo ky tu NULL ket thuc frame STOMP nen stompjs khong parse duoc
    // tin gui ve (ket noi duoc nhung khong nhan realtime) - hai co nay la cach chinh thuc cho RN
    // (https://stomp-js.github.io/guide/stompjs/rx-stomp/ng2-stompjs/react-native-and-stompjs.html).
    forceBinaryWSFrames: true,
    appendMissingNULLonIncoming: true,
  })
  next.onConnect = () => {
    // Moi lan (re)connect STOMP tao session moi nen phai dang ky lai het cac subscription cu.
    entries.forEach((entry) => {
      entry.sub = null
      attach(entry)
    })
    setConnected(true)
  }
  next.onWebSocketClose = () => {
    entries.forEach((entry) => { entry.sub = null })
    setConnected(false)
  }
  next.onWebSocketError = () => {
    console.warn('[WebSocket] Khong ket noi duoc toi', WS_URL)
  }
  next.onStompError = (frame) => {
    console.warn('[WebSocket] STOMP error:', frame.headers['message'])
  }
  client = next
  next.activate()
}

function stop() {
  const old = client
  client = null
  activeToken = null
  entries.forEach((entry) => { entry.sub = null })
  setConnected(false)
  old?.deactivate().catch(() => {})
}

function subscribeTo(destination: string, handler: Handler): () => void {
  const entry: Entry = { destination, handler, sub: null }
  entries.add(entry)
  attach(entry)
  return () => {
    entries.delete(entry)
    try { entry.sub?.unsubscribe() } catch { /* ket noi da dong */ }
    entry.sub = null
  }
}

function subscribeStore(listener: () => void) {
  listeners.add(listener)
  return () => { listeners.delete(listener) }
}

/**
 * Hook dung chung 1 ket noi STOMP. subscribe() duoc phep goi truoc khi ket noi xong (se tu dang ky khi
 * connect va dang ky lai khi reconnect); tra ve ham huy. Ket noi tu dong dong khi het component dung.
 */
export function useWebSocket() {
  const token = useAuthStore((state) => state.session?.accessToken) ?? null
  const isConnected = useSyncExternalStore(subscribeStore, () => connected)

  useEffect(() => {
    users += 1
    return () => {
      users -= 1
      if (users === 0) stop()
    }
  }, [])

  useEffect(() => {
    if (token) start(token)
    else stop()
  }, [token])

  // Quay lai app tu nen: Android thuong cat WebSocket ngam - ep ket noi lai ngay thay vi doi nhip reconnect.
  useEffect(() => {
    const sub = AppState.addEventListener('change', (state) => {
      if (state === 'active' && client && !client.connected) {
        client.deactivate().catch(() => {}).finally(() => client?.activate())
      }
    })
    return () => sub.remove()
  }, [])

  return { isConnected, subscribe: subscribeTo }
}

import { AppState, PermissionsAndroid, Platform, Vibration } from 'react-native'
import {
  RTCIceCandidate, RTCPeerConnection, RTCSessionDescription, mediaDevices,
  type MediaStream,
} from 'react-native-webrtc'
import { create } from 'zustand'
import { ApiError } from '../../api/client'
import { getIceServers, sendCallSignal } from '../../api/call'
import type { CallPushMessage, CallSignalType } from '../../api/call'
import { toast } from '../../stores/toastStore'

// Port tu task-connect-fe/src/features/call/callManager.ts (2026-11-16, cuoc goi thoai trong app, WebRTC, chi do chuong
// khi nguoi nhan dang mo app). Trang thai + dong co nam o MODULE de song sot qua viec doi man hinh - CallHost.tsx chi nhan
// tin bao hieu tu WebSocket va ve giao dien. Khac web: dung react-native-webrtc, am thanh ben kia tu phat (khong can the
// audio), chuong bang rung (khong co file am thanh), uuid tu Math.random (Hermes khong co crypto.randomUUID).

export type CallPhase = 'idle' | 'outgoing' | 'incoming' | 'connecting' | 'active'

interface CallState {
  phase: CallPhase
  applicationId: string | null
  callId: string | null
  peerName: string
  muted: boolean
  /** Moc bat dau noi may (ms), de hien dong ho. */
  answeredAt: number | null
  /** Ben goi: may nguoi nhan da xac nhan dang do chuong (RINGING) - false thi hien "Dang ket noi". */
  ringing: boolean
}

const IDLE: CallState = {
  phase: 'idle', applicationId: null, callId: null, peerName: '', muted: false, answeredAt: null, ringing: false,
}

export const useCallStore = create<CallState>(() => IDLE)

// Mat ket noi tam thoi (disconnected) chi ket thuc cuoc goi neu keo dai qua so giay nay - mang di dong chap chon thuong tu hoi phuc.
const DISCONNECT_GRACE_MS = 8000
// Mau rung chuong: nghi 0, rung 700ms, nghi 1300ms, lap lai (mili giay).
const RING_VIBRATION_PATTERN = [0, 700, 1300]

let pc: RTCPeerConnection | null = null
let localStream: MediaStream | null = null
let pendingCandidates: Array<Record<string, unknown>> = []
let disconnectTimer: ReturnType<typeof setTimeout> | null = null

/** UUID v4 bang Math.random - callId chi can dung dinh dang UUID cho backend, khong phai gia tri bao mat. */
function uuidv4() {
  return 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, (c) => {
    const r = Math.floor(Math.random() * 16)
    return (c === 'x' ? r : (r & 0x3) | 0x8).toString(16)
  })
}

function errorMessage(error: unknown, fallback: string) {
  return error instanceof ApiError ? error.message : fallback
}

/** Gui 1 tin bao hieu cho cuoc goi hien tai, loi mang chi bo qua (mat ket noi se tu ket thuc cuoc goi). */
function signal(type: CallSignalType, payload?: unknown) {
  const { applicationId, callId } = useCallStore.getState()
  if (!applicationId || !callId) return Promise.resolve()
  return sendCallSignal(applicationId, { type, callId, payload: payload === undefined ? undefined : JSON.stringify(payload) })
    .catch(() => {})
}

/** Don dep toan bo: dong ket noi, tat micro, dung rung, ve idle. notice != null thi bao nguoi dung 1 dong. */
function cleanup(notice?: string) {
  if (disconnectTimer) clearTimeout(disconnectTimer)
  disconnectTimer = null
  pc?.close()
  pc = null
  localStream?.getTracks().forEach((track) => track.stop())
  localStream = null
  pendingCandidates = []
  Vibration.cancel()
  useCallStore.setState(IDLE)
  if (notice) toast.danger(notice)
}

/** Xin quyen micro (Android hoi quyen, iOS hoi luc getUserMedia); null (da bao loi) neu bi tu choi hoac khong co thiet bi. */
async function acquireMicrophone(): Promise<MediaStream | null> {
  if (Platform.OS === 'android') {
    const result = await PermissionsAndroid.request(PermissionsAndroid.PERMISSIONS.RECORD_AUDIO)
    if (result !== PermissionsAndroid.RESULTS.GRANTED) {
      toast.danger('Cần cho phép quyền micro để gọi thoại. Hãy bật trong Cài đặt của ứng dụng.')
      return null
    }
  }
  try {
    return await mediaDevices.getUserMedia({ audio: true, video: false })
  } catch {
    toast.danger('Không dùng được micro. Hãy cho phép quyền micro cho ứng dụng rồi thử lại.')
    return null
  }
}

/** Dung RTCPeerConnection: gan micro cuc bo, day ICE candidate qua backend, theo doi trang thai ket noi. */
async function createPeerConnection(applicationId: string, stream: MediaStream) {
  const { iceServers } = await getIceServers(applicationId)
  const connection = new RTCPeerConnection({ iceServers })
  stream.getTracks().forEach((track) => connection.addTrack(track, stream))
  connection.addEventListener('icecandidate', (event) => {
    if (event.candidate) void signal('CANDIDATE', event.candidate.toJSON())
  })
  connection.addEventListener('connectionstatechange', () => {
    if (connection !== pc) return
    const connectionState = connection.connectionState
    if (connectionState === 'connected') {
      if (disconnectTimer) clearTimeout(disconnectTimer)
      disconnectTimer = null
      if (useCallStore.getState().phase !== 'active') useCallStore.setState({ phase: 'active', answeredAt: Date.now() })
    } else if (connectionState === 'failed') {
      void signal('END')
      cleanup('Cuộc gọi bị mất kết nối.')
    } else if (connectionState === 'disconnected') {
      disconnectTimer ??= setTimeout(() => {
        if (connection === pc && connection.connectionState !== 'connected') {
          void signal('END')
          cleanup('Cuộc gọi bị mất kết nối.')
        }
      }, DISCONNECT_GRACE_MS)
    }
  })
  pc = connection
}

/** Them cac ICE candidate den som (truoc khi co remote description) vao ket noi. */
async function flushPendingCandidates() {
  const queued = pendingCandidates
  pendingCandidates = []
  for (const candidate of queued) {
    await pc?.addIceCandidate(new RTCIceCandidate(candidate as never)).catch(() => {})
  }
}

/** Bam "Goi": xin micro, gui INVITE; neu server tu choi (ngoai cua so goi...) thi bao loi va ve idle. */
export async function startCall(applicationId: string, peerName: string) {
  if (useCallStore.getState().phase !== 'idle') return
  const stream = await acquireMicrophone()
  if (!stream) return
  localStream = stream
  const callId = uuidv4()
  useCallStore.setState({ ...IDLE, phase: 'outgoing', applicationId, callId, peerName })
  try {
    await sendCallSignal(applicationId, { type: 'INVITE', callId })
  } catch (error) {
    cleanup(errorMessage(error, 'Không thể bắt đầu cuộc gọi, thử lại sau.'))
  }
}

/** Bam "Nghe" (ben duoc goi): xin micro, dung ket noi san sang nhan OFFER roi gui ACCEPT. */
export async function acceptCall() {
  const { phase, applicationId } = useCallStore.getState()
  if (phase !== 'incoming' || !applicationId) return
  Vibration.cancel()
  const stream = await acquireMicrophone()
  if (!stream) {
    void signal('REJECT')
    cleanup()
    return
  }
  localStream = stream
  try {
    await createPeerConnection(applicationId, stream)
    useCallStore.setState({ phase: 'connecting' })
    await signal('ACCEPT')
  } catch (error) {
    void signal('REJECT')
    cleanup(errorMessage(error, 'Không thể nhận cuộc gọi, thử lại sau.'))
  }
}

/** Bam "Tu choi" (ben duoc goi). */
export function rejectCall() {
  void signal('REJECT')
  cleanup()
}

/** Bam "Ket thuc"/"Huy": huy neu con do chuong (ben goi), tu choi neu dang bi goi, nguoc lai ket thuc cuoc goi dang noi. */
export function hangUp() {
  const { phase } = useCallStore.getState()
  if (phase === 'incoming') {
    rejectCall()
    return
  }
  void signal(phase === 'outgoing' ? 'CANCEL' : 'END')
  cleanup()
}

/** Bat/tat micro cuc bo (khong bao cho ben kia). */
export function toggleMute() {
  const muted = !useCallStore.getState().muted
  localStream?.getAudioTracks().forEach((track) => { track.enabled = !muted })
  useCallStore.setState({ muted })
}

/** Ben goi nhan ACCEPT: dung ket noi, tao OFFER va gui di. */
async function onAccepted() {
  const { phase, applicationId } = useCallStore.getState()
  if (phase !== 'outgoing' || !applicationId || !localStream) return
  try {
    useCallStore.setState({ phase: 'connecting' })
    await createPeerConnection(applicationId, localStream)
    const offer = await pc!.createOffer({})
    await pc!.setLocalDescription(offer)
    await signal('OFFER', offer)
  } catch (error) {
    void signal('END')
    cleanup(errorMessage(error, 'Không thể kết nối cuộc gọi.'))
  }
}

/** Ben duoc goi nhan OFFER: dat remote description, tao ANSWER va gui lai. */
async function onOffer(sdp: { type: string, sdp: string }) {
  if (!pc) return
  try {
    await pc.setRemoteDescription(new RTCSessionDescription(sdp as never))
    await flushPendingCandidates()
    const answer = await pc.createAnswer()
    await pc.setLocalDescription(answer)
    await signal('ANSWER', answer)
  } catch {
    void signal('END')
    cleanup('Không thể kết nối cuộc gọi.')
  }
}

/** Ben goi nhan ANSWER: dat remote description. */
async function onAnswer(sdp: { type: string, sdp: string }) {
  if (!pc) return
  try {
    await pc.setRemoteDescription(new RTCSessionDescription(sdp as never))
    await flushPendingCandidates()
  } catch {
    void signal('END')
    cleanup('Không thể kết nối cuộc gọi.')
  }
}

/** Xu ly 1 tin bao hieu server day xuong (goi tu CallHost). Tin cua cuoc goi khac (callId khong khop) bi bo qua. */
export function handleCallPush(message: CallPushMessage) {
  const state = useCallStore.getState()
  if (message.type === 'INVITE') {
    if (state.phase !== 'idle') {
      // Dang trong cuoc goi khac: tu choi tu dong (server chi chan BUSY theo tung application).
      void sendCallSignal(message.applicationId, { type: 'REJECT', callId: message.callId }).catch(() => {})
      return
    }
    // App dang o nen (quyet dinh nguoi dung 2026-11-16: chi do chuong khi app dang mo): khong hien, khong xac nhan - server
    // het call_ring_ack_timeout_seconds se bao nguoi goi "chua lien lac duoc".
    if (AppState.currentState !== 'active') return
    useCallStore.setState({
      ...IDLE, phase: 'incoming', applicationId: message.applicationId, callId: message.callId,
      peerName: message.fromName ?? 'Người dùng',
    })
    Vibration.vibrate(RING_VIBRATION_PATTERN, true)
    // Xac nhan cho server la may nay dang do chuong (nguoi goi doi sang "Dang do chuong"). Server tu choi (cuoc goi da het,
    // vd tin moi den tre sau khi app thuc day) thi bo cuoc goi nay luon.
    void sendCallSignal(message.applicationId, { type: 'RINGING', callId: message.callId })
      .catch(() => { if (useCallStore.getState().callId === message.callId) cleanup() })
    return
  }
  if (state.callId !== message.callId) return
  switch (message.type) {
    case 'RINGING':
      if (state.phase === 'outgoing') useCallStore.setState({ ringing: true })
      break
    case 'ACCEPT':
      void onAccepted()
      break
    case 'OFFER':
      if (message.payload) void onOffer(JSON.parse(message.payload) as { type: string, sdp: string })
      break
    case 'ANSWER':
      if (message.payload) void onAnswer(JSON.parse(message.payload) as { type: string, sdp: string })
      break
    case 'CANDIDATE': {
      if (!message.payload) break
      const candidate = JSON.parse(message.payload) as Record<string, unknown>
      if (pc?.remoteDescription) void pc.addIceCandidate(new RTCIceCandidate(candidate as never)).catch(() => {})
      else pendingCandidates.push(candidate)
      break
    }
    case 'REJECT':
      cleanup(`${state.peerName || 'Người kia'} đã từ chối cuộc gọi.`)
      break
    case 'BUSY':
      cleanup('Người kia đang trong một cuộc gọi khác.')
      break
    case 'UNAVAILABLE':
      cleanup('Chưa liên lạc được, người kia không mở ứng dụng. Hãy nhắn tin cho họ.')
      break
    case 'MISSED':
      cleanup(state.phase === 'incoming' ? undefined : 'Người kia không nghe máy. Hãy nhắn tin cho họ.')
      break
    case 'CANCEL':
    case 'END':
      cleanup(state.phase === 'incoming' ? undefined : 'Cuộc gọi đã kết thúc.')
      break
    default:
      break
  }
}

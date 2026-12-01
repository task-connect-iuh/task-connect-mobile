import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { ActivityIndicator, FlatList, StyleSheet, Text, TextInput, View } from 'react-native'
import { Pressable } from '../../../components/Pressable'
import { Feather } from '@expo/vector-icons'
import { useNavigation, type NavigationProp } from '@react-navigation/native'
import * as DocumentPicker from 'expo-document-picker'
import * as ImagePicker from 'expo-image-picker'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import {
  acceptPriceProposal, acceptRescheduleProposal, createPriceProposal, createRescheduleProposal, getApplicationChatStatus,
  getInbox, getMessages, getPrivateNote, markChannelRead, pinMessage, reactToMessage, recallMessage, rejectPriceProposal,
  rejectRescheduleProposal, sendAttachmentMessage, sendTextMessage, unpinMessage, withdrawPriceProposal,
  withdrawRescheduleProposal,
  type ChatApplicationStatusResponse, type ChatInboxItemResponse, type ChatMessageResponse, type ChatMessageType,
} from '../../../api/chat'
import {
  approveExtraCostBatch, checkCandidateSelectable, confirmApplication, confirmExtraCostPrice, getExtraCostSummary,
  getPosterTask, rejectApplication, rejectExtraCostBatch,
  submitExtraCostBatch, topUpExtraCostEscrow, withdrawExtraCostBatch,
  type ExtraCostMoneySummaryResponse, type PaymentMethod,
} from '../../../api/poster'
import { getSystemParameters, type SystemParametersResponse } from '../../../api/systemParameters'
import {
  applyFromInquiry, getMyApplications, reconfirmApplication, withdrawApplication,
  type TaskApplicationStatus, type TaskStatus,
} from '../../../api/tasks'
import { toast } from '../../../stores/toastStore'
import { BANK_MISSING_TOAST, useBankLinked } from '../../../hooks/useBankLinked'
import { Alert } from '../../../components/Alert'
import { CounterpartAvatarButton } from '../../profile/components/CounterpartProfileModal'
import { BottomSheet, SheetAction } from '../../../components/BottomSheet'
import { Badge } from '../../../components/Badge'
import { Button } from '../../../components/Button'
import { KeyboardSafeView } from '../../../components/KeyboardSafeView'
import { PriceHistoryModal } from '../../poster/components/PriceHistoryModal'
import { PayOSCheckoutModal } from '../../payment/PayOSCheckoutModal'
import { useChatSocket } from '../../../hooks/useChatSocket'
import { useAuthStore } from '../../../stores/authStore'
import { useChatStore } from '../../../stores/chatStore'
import { useNotificationStore } from '../../../stores/notificationStore'
import { borderWidth, colors, radius, spacing, typography } from '../../../theme/tokens'
import { formatClock, formatVnd } from '../../../utils/chatFormat'
import { validateAttachmentSelection, uploadChatAttachments, type PickedFile } from '../../../utils/chatAttachment'
import { formatShortDateTime } from '../../../utils/taskForm'
import { formatLead, isRescheduleTooLate, isScheduleTooSoon, useTaskTimingParams } from '../../../utils/taskTiming'
import { PinnedMessagesBar, ReplyComposerBar, SystemMessageRow } from '../components/ChatBits'
import { ChatMessageBubble } from '../components/ChatMessageBubble'
import {
  ExtraCostBatchCard, PriceProposalCard, RescheduleProposalCard, TimeChangeReconfirmCard,
} from '../components/ChatCards'
import { VoiceRecorderBar } from '../components/VoiceBits'
import { reconfirmKindOfSystemBody } from '../reconfirmMessages'
import { confirmDespiteScheduleConflict } from '../../../utils/scheduleConflict'
import { TaskQuickView, type TaskQuickViewData } from '../components/TaskQuickView'
import { PrivateNoteSheet } from '../components/PrivateNoteSheet'
import {
  ConfirmExtraCostPriceSheet, ConfirmSheet, ExtraCostSheet, MessageActionsSheet, PaymentMethodSheet,
  PriceProposalSheet, RescheduleSheet, TaskEditDiffSheet, WithdrawExtraCostReasonSheet,
} from '../components/ChatSheets'

const TERMINAL: TaskApplicationStatus[] = ['WITHDRAWN', 'REJECTED', 'REJECTED_AUTO', 'DECLINED', 'INVITE_EXPIRED', 'CANCELLED']
// Khop whitelist FILE cua BE (ChatAttachmentContentTypes).
const DOCUMENT_MIME_TYPES = [
  'application/pdf', 'application/msword',
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  'application/vnd.ms-excel',
  'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  'application/zip',
]
const WEEKDAYS = ['Chủ nhật', 'Thứ 2', 'Thứ 3', 'Thứ 4', 'Thứ 5', 'Thứ 6', 'Thứ 7']

// Ngu canh cong viec cua kenh chat - du truong cho the "Xem nhanh cong viec" (TaskQuickView). finalAmount/status
// khong lay o day: gia chot tinh theo de xuat da Dong y cua CHINH kenh nay (agreedPrice), trang thai theo taskStatus.
type TaskCtx = Omit<TaskQuickViewData, 'finalAmount' | 'status'>

interface Props {
  route: {
    params: {
      applicationId: string
      counterpartName?: string
      counterpartAvatarUrl?: string | null
      openProposalDialog?: boolean
      scrollToMessageId?: string
    }
  }
}

function mergeMessage(list: ChatMessageResponse[], msg: ChatMessageResponse) {
  const next = list.some((m) => m.id === msg.id) ? list.map((m) => (m.id === msg.id ? msg : m)) : [...list, msg]
  return next.sort((a, b) => new Date(a.createdAt).getTime() - new Date(b.createdAt).getTime())
}

function isNearBottom(e: { contentOffset: { y: number }, contentSize: { height: number }, layoutMeasurement: { height: number } }) {
  return e.contentSize.height - (e.contentOffset.y + e.layoutMeasurement.height) < 120
}

function formatSchedule(iso: string | null) {
  if (!iso) return 'Chưa có'
  const d = new Date(iso)
  const p = (n: number) => String(n).padStart(2, '0')
  return `${WEEKDAYS[d.getDay()]}, ${p(d.getHours())}:${p(d.getMinutes())} · ${p(d.getDate())}/${p(d.getMonth() + 1)}`
}

export function ChatDetailScreen({ route }: Props) {
  const { applicationId, counterpartName: hintName, counterpartAvatarUrl: hintAvatar } = route.params
  // Gio hen toi thieu cach hien tai de chon duoc Tasker (2026-11-13, khop BE TaskScheduleGuard).
  const { minLeadMinutes, rescheduleLeadMinutes } = useTaskTimingParams()
  const navigation = useNavigation<NavigationProp<Record<string, object | undefined>>>()
  const insets = useSafeAreaInsets()
  const viewerId = useAuthStore((s) => s.session?.account.id) ?? ''
  const setTotalUnread = useChatStore((s) => s.setTotalUnreadCount)

  const [messages, setMessages] = useState<ChatMessageResponse[]>([])
  const [loaded, setLoaded] = useState(false)
  const [loadError, setLoadError] = useState('')
  const [item, setItem] = useState<ChatInboxItemResponse | null>(null)
  const [noChannel, setNoChannel] = useState<ChatApplicationStatusResponse | null>(null)
  const [ctx, setCtx] = useState<TaskCtx | null>(null)
  // Ly do THAT SU dang cho Tasker xac nhan (doc tu don cua Tasker, lam moi cung ctx) - the "Van nhan viec" hien theo day.
  const [reconfirmReasons, setReconfirmReasons] = useState<{ time: boolean; price: boolean; timeIsFirstSet: boolean } | null>(null)
  const [extra, setExtra] = useState<ExtraCostMoneySummaryResponse | null>(null)
  const [params, setParams] = useState<SystemParametersResponse | null>(null)

  const [text, setText] = useState('')
  const [replyTo, setReplyTo] = useState<ChatMessageResponse | null>(null)
  const [sending, setSending] = useState(false)
  const [busy, setBusy] = useState(false)
  const { bankMissing } = useBankLinked()

  const [infoOpen, setInfoOpen] = useState(false)
  const [plusOpen, setPlusOpen] = useState(false)
  const [recording, setRecording] = useState(false)
  const [actionsFor, setActionsFor] = useState<ChatMessageResponse | null>(null)
  const [priceOpen, setPriceOpen] = useState(false)
  const [rescheduleOpen, setRescheduleOpen] = useState(false)
  const [extraOpen, setExtraOpen] = useState(false)
  // Phien PayOS "Nap" chi phi phat sinh dang mo (url + so tien con thieu) - xem payExtraCost().
  const [topUp, setTopUp] = useState<{ url: string, amount: number } | null>(null)
  // Batch dang mo sheet "Xac nhan gia thuc te" / "Huy khoan nay" (mo hinh khoang gia, 2026-10-31).
  const [confirmPriceBatchId, setConfirmPriceBatchId] = useState<string | null>(null)
  const [withdrawReasonBatchId, setWithdrawReasonBatchId] = useState<string | null>(null)
  const [payOpen, setPayOpen] = useState(false)
  const [withdrawOpen, setWithdrawOpen] = useState(false)
  const [diffFor, setDiffFor] = useState<string | null>(null)
  const [taskOpen, setTaskOpen] = useState(false)
  const [historyOpen, setHistoryOpen] = useState(false)
  // Ghi chu rieng (2026-11-09, dong bo web) - hasNote chi de hien cham tren nut, noi dung tai trong PrivateNoteSheet.
  const [noteOpen, setNoteOpen] = useState(false)
  const [hasNote, setHasNote] = useState(false)

  useEffect(() => {
    getPrivateNote(applicationId).then((note) => setHasNote(note.content.length > 0)).catch(() => setHasNote(false))
  }, [applicationId])

  const listRef = useRef<FlatList<ChatMessageResponse>>(null)
  const autoOpened = useRef(false)
  const stickToBottom = useRef(!route.params.scrollToMessageId)

  // Thong bao ngan cua man chat nay di qua toast toan cuc (khop web); 'info' = loi huong dan chan thao tac nen hien nhu danger.
  const say = useCallback((t: string, tone: 'success' | 'danger' | 'info' = 'success') => {
    if (tone === 'success') toast.success(t)
    else toast.danger(t)
  }, [])
  const fail = useCallback((e: unknown, fallback: string) => say(e instanceof Error ? e.message : fallback, 'danger'), [say])

  // ---------- Du lieu ----------

  const refreshInbox = useCallback(async () => {
    try {
      const all = await getInbox('ALL')
      setItem(all.find((i) => i.applicationId === applicationId) ?? null)
      setTotalUnread(all.reduce((s, i) => s + i.unreadCount, 0))
      return all
    } catch { return null }
  }, [applicationId, setTotalUnread])

  const refetchMessages = useCallback(async () => {
    const list = await getMessages(applicationId)
    setMessages(list.sort((a, b) => new Date(a.createdAt).getTime() - new Date(b.createdAt).getTime()))
  }, [applicationId])

  const taskId = item?.taskId ?? noChannel?.taskId ?? null
  const viewerRole = item?.viewerRole ?? noChannel?.viewerRole ?? null
  const isPoster = viewerRole === 'POSTER'
  const isTasker = viewerRole === 'TASKER'
  const appStatus = (item?.applicationStatus ?? noChannel?.applicationStatus ?? null) as TaskApplicationStatus | null
  const taskStatus = (item?.taskStatus ?? noChannel?.taskStatus ?? null) as TaskStatus | null
  const hasBooking = item?.hasBooking ?? false
  const paymentMethod = item?.paymentMethod ?? null

  const refreshContext = useCallback(async () => {
    if (!taskId || !viewerRole) return
    try {
      if (viewerRole === 'POSTER') {
        const t = await getPosterTask(taskId)
        setCtx({
          title: t.title, description: t.description, addressText: t.addressText, scheduledAt: t.scheduledAt,
          budgetAmount: t.budgetAmount, categoryName: t.categoryName, imageUrls: t.imageUrls,
          lat: t.lat ?? null, lng: t.lng ?? null, locationType: t.locationType, arrivalNotes: t.arrivalNotes,
          suppliesStatus: t.suppliesStatus, suppliesNote: t.suppliesNote, createdAt: t.createdAt,
        })
      } else {
        const mine = (await getMyApplications()).find((a) => a.applicationId === applicationId)
        if (mine) {
          setCtx({
            title: mine.taskTitle, description: mine.taskDescription, addressText: mine.taskAddressText,
            scheduledAt: mine.taskScheduledAt, budgetAmount: mine.taskBudgetAmount, categoryName: mine.categoryName,
            imageUrls: mine.taskImageUrls, lat: mine.taskLat ?? null, lng: mine.taskLng ?? null,
            locationType: mine.taskLocationType, arrivalNotes: mine.taskArrivalNotes,
            suppliesStatus: mine.taskSuppliesStatus, suppliesNote: mine.taskSuppliesNote, createdAt: null,
          })
          setReconfirmReasons({
            time: mine.timeChangePending, price: mine.priceRejectionPending, timeIsFirstSet: mine.previousScheduledAt == null,
          })
        }
      }
    } catch { /* ngu canh phu - bo qua */ }
  }, [taskId, viewerRole, applicationId])

  const refreshExtra = useCallback(async () => {
    if (taskStatus === 'ASSIGNED' && paymentMethod === 'FULL_ESCROW') {
      try { setExtra(await getExtraCostSummary(applicationId)) } catch { /* bo qua */ }
    } else {
      setExtra(null)
    }
  }, [applicationId, taskStatus, paymentMethod])

  useEffect(() => {
    let cancelled = false
    ;(async () => {
      try {
        const [all, list] = await Promise.all([getInbox('ALL'), getMessages(applicationId)])
        if (cancelled) return
        const found = all.find((i) => i.applicationId === applicationId) ?? null
        setItem(found)
        setMessages(list.sort((a, b) => new Date(a.createdAt).getTime() - new Date(b.createdAt).getTime()))
        if (!found) setNoChannel(await getApplicationChatStatus(applicationId))
        markChannelRead(applicationId).catch(() => {})
        setTotalUnread(all.reduce((s, i) => s + (i.applicationId === applicationId ? 0 : i.unreadCount), 0))
        getSystemParameters().then((p) => { if (!cancelled) setParams(p) }).catch(() => {})
      } catch (e) {
        if (!cancelled) setLoadError(e instanceof Error ? e.message : 'Không tải được cuộc trò chuyện.')
      } finally {
        if (!cancelled) setLoaded(true)
      }
    })()
    return () => { cancelled = true }
  }, [applicationId, setTotalUnread])

  useEffect(() => { refreshContext() }, [refreshContext])
  useEffect(() => { refreshExtra() }, [refreshExtra])

  useChatSocket({
    applicationId,
    onMessage: (msg) => {
      setMessages((prev) => mergeMessage(prev, msg))
      markChannelRead(applicationId).catch(() => {})
      if (msg.messageType === 'SYSTEM') {
        refetchMessages().catch(() => {})
        refreshContext()
        refreshExtra()
      }
      refreshInbox()
    },
    onInboxPing: (ping) => {
      refreshInbox()
      // Tin SYSTEM dinh huong rieng cho minh khong di qua topic chung (tranh lo cho ben kia), chi bao qua ping.
      if (ping.refreshMessages && ping.applicationId === applicationId) {
        refetchMessages().catch(() => {})
        refreshContext()
        refreshExtra()
      }
    },
    onReconnect: () => { refetchMessages().catch(() => {}); refreshInbox() },
  })

  // ---------- Dan xuat ----------

  const channelClosed = item?.status === 'CLOSED'
  const preemptiveBlocked = !item && !!noChannel
    && ((appStatus != null && TERMINAL.includes(appStatus)) || taskStatus === 'REJECTED')
  const chatBlocked = channelClosed || preemptiveBlocked
  const counterpartName = item?.counterpartName ?? noChannel?.counterpartName ?? hintName ?? 'Cuộc trò chuyện'
  const counterpartAvatar = item?.counterpartAvatarUrl ?? noChannel?.counterpartAvatarUrl ?? hintAvatar ?? null

  const pendingPrice = useMemo(
    () => messages.find((m) => m.messageType === 'PRICE_PROPOSAL' && m.proposalStatus === 'PROPOSED' && !m.recalledAt) ?? null,
    [messages])
  const pendingReschedule = useMemo(
    () => messages.find((m) => m.messageType === 'RESCHEDULE_PROPOSAL' && m.proposalStatus === 'PROPOSED' && !m.recalledAt) ?? null,
    [messages])
  const pendingExtraMsg = useMemo(
    () => messages.find((m) => m.messageType === 'EXTRA_COST_BATCH' && m.extraCostBatch?.status === 'PENDING') ?? null,
    [messages])
  const lastReconfirmId = useMemo(() => {
    // Chi Tasker thay cac the nay nen Poster khong co "tin gan nhat" nao.
    const l = messages.filter((m) => isTasker && m.messageType === 'SYSTEM' && reconfirmKindOfSystemBody(m.body) != null)
    return l.length ? l[l.length - 1].id : null
  }, [messages, isTasker])
  const agreedPrice = useMemo(() => {
    const acc = messages.filter((m) => m.messageType === 'PRICE_PROPOSAL' && m.proposalStatus === 'ACCEPTED')
    return acc.length ? acc[acc.length - 1].priceProposalAmount : null
  }, [messages])
  const feeBase = agreedPrice ?? ctx?.budgetAmount ?? null
  const feeRate = params?.platformFeeRate ?? null
  const fee = feeBase != null && feeRate != null ? Math.round(feeBase * feeRate) : null

  const selectable = isPoster && !hasBooking && (appStatus === 'PENDING' || appStatus === 'INVITED')
  const activeCandidate = isPoster && taskStatus === 'OPEN' && !hasBooking
    && (appStatus === 'PENDING' || appStatus === 'INVITED' || appStatus === 'INQUIRING')
  const canWithdraw = isTasker && !hasBooking && (appStatus === 'PENDING' || appStatus === 'TIME_CHANGED_NEEDS_RECONFIRM')
  const canApply = isTasker && appStatus === 'INQUIRING'
  const assigned = taskStatus === 'ASSIGNED'
  // Qua moc (gio hen - rescheduleLeadMinutes) thi BE chan tao/dong y doi lich (RESCHEDULE_NOT_ALLOWED).
  const rescheduleTooLate = isRescheduleTooLate(ctx?.scheduledAt, rescheduleLeadMinutes)
  // De xuat gia chi con khi viec dang OPEN va chua ai duoc chon (2026-11-08, yeu cau nguoi dung) -
  // sau khi nhan viec/hoan tat/dong thi khong con thuong luong gia (BE cung chan, xem TaskPriceNegotiationService).
  const canProposePrice = taskStatus === 'OPEN' && !hasBooking

  // Poster -> man chi tiet viec cua minh; Tasker -> chi tiet viec da ung tuyen (tab Cong viec).
  const openTaskDetail = () => {
    if (!taskId) return
    const role = isPoster ? 'poster' : 'tasker'
    // Kenh chat thuoc vai tro khac vai tro dang hoat dong (Inbox gom ca 2 vai tro): man chi tiet chi ton tai
    // trong stack cua vai tro do, nen doi vai tro roi de usePendingNotificationTarget dieu huong sau khi stack moi mount.
    if (useAuthStore.getState().activeRole !== role) {
      useNotificationStore.getState().setPendingTarget(isPoster
        ? { role: 'poster', screen: 'PosterTaskDetail', params: { taskId } }
        : { role: 'tasker', screen: 'TaskerMyJobDetail', params: { applicationId } })
      useAuthStore.getState().setActiveRole(role)
      return
    }
    if (isPoster) navigation.navigate('PosterTaskDetail', { taskId })
    else navigation.navigate('TaskerMyJobDetail', { applicationId })
  }

  const jumpTo = useCallback((id: string) => {
    const i = messages.findIndex((m) => m.id === id)
    stickToBottom.current = false
    if (i >= 0) listRef.current?.scrollToIndex({ index: i, animated: true, viewPosition: 0.3 })
  }, [messages])

  useEffect(() => {
    if (!loaded || autoOpened.current) return
    autoOpened.current = true
    if (route.params.openProposalDialog && !chatBlocked) setPriceOpen(true)
    if (route.params.scrollToMessageId) setTimeout(() => jumpTo(route.params.scrollToMessageId!), 400)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [loaded])

  // Vao chat la dung o cuoi: scrollToEnd lai sau khi layout on dinh (the cao khong dong deu, ngu canh tai sau lam doi chieu cao).
  useEffect(() => {
    if (!loaded || route.params.scrollToMessageId) return
    const timers = [100, 350, 800].map((ms) => setTimeout(() => {
      if (stickToBottom.current) listRef.current?.scrollToEnd({ animated: false })
    }, ms))
    return () => timers.forEach(clearTimeout)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [loaded])

  // ---------- Hanh dong ----------

  const run = async (fn: () => Promise<void>, errMsg: string) => {
    setBusy(true)
    try { await fn() } catch (e) { fail(e, errMsg) } finally { setBusy(false) }
  }
  const afterProposal = async () => { await refetchMessages(); await refreshInbox(); refreshContext() }

  const send = async () => {
    const body = text.trim()
    if (!body || sending || chatBlocked) return
    setSending(true)
    try {
      const first = messages.length === 0
      const msg = await sendTextMessage(applicationId, body, replyTo?.id)
      setText('')
      setReplyTo(null)
      if (first) await refetchMessages(); else setMessages((p) => mergeMessage(p, msg))
      refreshInbox()
      stickToBottom.current = true
      setTimeout(() => listRef.current?.scrollToEnd({ animated: true }), 100)
    } catch (e) { fail(e, 'Không gửi được tin nhắn.') } finally { setSending(false) }
  }

  /** 'CAMERA' = chup anh bang camera dien thoai roi gui nhu 1 tin nhan IMAGE. */
  const attach = async (kind: 'IMAGE' | 'VIDEO' | 'CAMERA') => {
    setPlusOpen(false)
    let res: ImagePicker.ImagePickerResult
    if (kind === 'CAMERA') {
      const permission = await ImagePicker.requestCameraPermissionsAsync()
      if (!permission.granted) { say('Cần cấp quyền camera để chụp ảnh.', 'danger'); return }
      res = await ImagePicker.launchCameraAsync({ mediaTypes: ['images'], quality: 0.8 })
    } else {
      res = await ImagePicker.launchImageLibraryAsync({
        mediaTypes: kind === 'IMAGE' ? ['images'] : ['videos'],
        allowsMultipleSelection: kind === 'IMAGE',
        quality: 0.8,
      })
    }
    if (res.canceled || res.assets.length === 0) return
    const sendKind = kind === 'CAMERA' ? 'IMAGE' : kind
    await sendFiles(sendKind, res.assets.map((a, i) => ({
      uri: a.uri,
      fileName: a.fileName ?? `${sendKind.toLowerCase()}-${Date.now()}-${i}`,
      mimeType: a.mimeType ?? (sendKind === 'IMAGE' ? 'image/jpeg' : 'video/mp4'),
      fileSizeBytes: a.fileSize ?? 0,
    })))
  }

  const pickDocuments = async () => {
    setPlusOpen(false)
    const res = await DocumentPicker.getDocumentAsync({
      type: DOCUMENT_MIME_TYPES, multiple: true, copyToCacheDirectory: true,
    })
    if (res.canceled || res.assets.length === 0) return
    await sendFiles('FILE', res.assets.map((a) => ({
      uri: a.uri, fileName: a.name, mimeType: a.mimeType ?? 'application/octet-stream', fileSizeBytes: a.size ?? 0,
    })))
  }

  const sendFiles = async (kind: 'IMAGE' | 'VIDEO' | 'FILE' | 'VOICE', files: PickedFile[]) => {
    const problem = validateAttachmentSelection(kind as ChatMessageType, files, params)
    if (problem) { say(problem, 'danger'); return }
    setSending(true)
    try {
      const first = messages.length === 0
      const uploaded = await uploadChatAttachments(applicationId, kind, files)
      const msg = await sendAttachmentMessage(applicationId, kind, uploaded, { replyToMessageId: replyTo?.id })
      setReplyTo(null)
      if (first) await refetchMessages(); else setMessages((p) => mergeMessage(p, msg))
      refreshInbox()
    } catch (e) { fail(e, 'Không gửi được tệp.') } finally { setSending(false) }
  }

  const onReact = (messageId: string, emoji: string) => {
    if (chatBlocked) return
    reactToMessage(applicationId, messageId, emoji)
      .then((m) => setMessages((p) => mergeMessage(p, m))).then(refreshInbox).catch((e) => fail(e, 'Không thả được cảm xúc.'))
  }
  const onTogglePin = (m: ChatMessageResponse) => {
    if (chatBlocked) return
    ;(m.pinnedAt ? unpinMessage : pinMessage)(applicationId, m.id)
      .then((r) => setMessages((p) => mergeMessage(p, r))).then(refreshInbox).catch((e) => fail(e, 'Không ghim được tin nhắn.'))
  }
  const onRecall = (m: ChatMessageResponse) => {
    if (chatBlocked) return
    recallMessage(applicationId, m.id)
      .then((r) => setMessages((p) => mergeMessage(p, r))).then(refreshInbox).catch((e) => fail(e, 'Không thu hồi được tin nhắn.'))
  }

  const proposalAct = (fn: () => Promise<unknown>, okMsg: string) =>
    run(async () => { await fn(); await afterProposal(); say(okMsg) }, 'Thao tác không thành công.')

  const doSelect = (method: PaymentMethod) => run(async () => {
    await confirmApplication(taskId!, applicationId, method)
    setPayOpen(false)
    await refreshInbox(); await refetchMessages(); refreshContext()
    say('Đã chọn Tasker này cho công việc.')
  }, 'Không chọn được Tasker.')

  const onSelectPress = () => {
    if (feeBase == null) return say('Chưa có mức giá nào được chốt — thương lượng qua chat trước khi chọn người này.', 'info')
    if (!ctx?.scheduledAt) return say('Công việc chưa có thời gian mong muốn — bổ sung trước khi chọn người này.', 'info')
    if (isScheduleTooSoon(ctx.scheduledAt, minLeadMinutes)) return say(`Giờ hẹn đã qua hoặc còn chưa tới ${formatLead(minLeadMinutes)} — sửa giờ hẹn của công việc rồi chọn người này.`, 'info')
    if (pendingPrice) return say('Đang có một đề xuất giá chờ trả lời — xử lý đề xuất đó trước khi chọn người này.', 'info')
    // Kiem tra trung gio TRUOC khi mo sheet chon phuong thuc: bao toast ngay, khong mo sheet (2026-11-08).
    void run(async () => {
      await checkCandidateSelectable(taskId!, applicationId)
      setPayOpen(true)
    }, 'Không kiểm tra được ứng viên này, thử lại sau.')
  }

  const extraAct = (fn: () => Promise<ExtraCostMoneySummaryResponse>, okMsg: string) =>
    run(async () => { setExtra(await fn()); await refetchMessages(); say(okMsg) }, 'Thao tác không thành công.')

  /**
   * "Thanh toan {deltaNeeded}" trong khoi tien cua chat - topUpExtraCostEscrow() tra ve checkoutUrl
   * cua phien PayOS vua tao cho phan chenh lech; truoc 2026-11-25 cho nay chi setExtra roi bao "Da
   * thanh toan." nen Poster bam khong thay gi xay ra va cung chua tra dong nao. Mo WebView PayOS
   * trong app (PayOSCheckoutModal) va chi tai lai summary khi dong - khong tu ket luan da tra.
   */
  const payExtraCost = () =>
    run(async () => {
      const summary = await topUpExtraCostEscrow(applicationId)
      setExtra(summary)
      if (summary.checkoutUrl) setTopUp({ url: summary.checkoutUrl, amount: summary.deltaNeeded })
      else if (summary.deltaNeeded <= 0) say('Khoản phát sinh đã được thanh toán đủ.')
      else say('Chưa tạo được link thanh toán, thử lại sau.', 'danger')
    }, 'Thanh toán thất bại, thử lại sau.')

  // DTO cua the chat (ExtraCostBatchCard) KHONG mang id tung khoan - phai lay ExtraCostBatch day du
  // tu extra.approvedBatches de mo 2 sheet duoi (xac nhan gia / huy co ly do), giong web InboxPage.
  const confirmPriceBatch = extra?.approvedBatches.find((b) => b.id === confirmPriceBatchId) ?? null
  const withdrawReasonBatch = extra?.approvedBatches.find((b) => b.id === withdrawReasonBatchId) ?? null

  // ---------- Hien thi ----------

  const renderItem = ({ item: m }: { item: ChatMessageResponse }) => {
    const common = {
      message: m, viewerAccountId: viewerId, busy,
      onOpenActions: setActionsFor, onReact, readOnly: chatBlocked,
    }
    switch (m.messageType) {
      case 'SYSTEM':
        const reconfirmKind = reconfirmKindOfSystemBody(m.body)
        if (reconfirmKind) {
          // Poster khong can cac the nay (la viec chinh ho vua lam; tu choi gia da co dong "X đã từ chối đề xuất giá."
          // ngay tren, xac nhan xong co dong "X đã xác nhận vẫn nhận công việc này.") - chi Tasker thay
          // (yeu cau nguoi dung 2026-11-08).
          if (!isTasker) return null
          return (
            <TimeChangeReconfirmCard
              createdAt={m.createdAt}
              kind={reconfirmKind}
              reasons={m.id === lastReconfirmId ? reconfirmReasons : null}
              fallbackPriceLabel={ctx?.budgetAmount != null ? `${ctx.budgetAmount.toLocaleString('vi-VN')} ₫` : null}
              newScheduledAtLabel={ctx?.scheduledAt ? formatShortDateTime(ctx.scheduledAt) : null}
              pendingResponse={m.id === lastReconfirmId && appStatus === 'TIME_CHANGED_NEEDS_RECONFIRM'}
              canReconfirm={isTasker && !chatBlocked}
              busy={busy}
              onReconfirm={() => run(async () => {
                // Canh bao mem neu gio MOI (sau khi Poster doi) trung viec da nhan.
                if (!(await confirmDespiteScheduleConflict(taskId!, 'reconfirm'))) return
                await reconfirmApplication(taskId!, applicationId)
                await refreshInbox(); await refetchMessages()
                say('Đã xác nhận lại, bạn vẫn nhận việc này.')
              }, 'Không xác nhận lại được.')}
              actionLabel={m.refTaskEditId ? 'Xem chi tiết thay đổi' : undefined}
              onAction={m.refTaskEditId ? () => setDiffFor(m.id) : undefined}
            />
          )
        }
        return (
          <SystemMessageRow
            body={m.body ?? ''} createdAt={m.createdAt}
            actionLabel={m.refTaskEditId ? 'Xem chi tiết thay đổi' : undefined}
            onAction={m.refTaskEditId ? () => setDiffFor(m.id) : undefined}
          />
        )
      case 'PRICE_PROPOSAL':
        return (
          <PriceProposalCard
            {...common} platformFeeRate={feeRate}
            onAccept={() => proposalAct(() => acceptPriceProposal(applicationId, m.id), 'Đã đồng ý đề xuất giá.')}
            onReject={() => proposalAct(() => rejectPriceProposal(applicationId, m.id), 'Đã từ chối đề xuất giá.')}
            onWithdraw={() => proposalAct(() => withdrawPriceProposal(applicationId, m.id), 'Đã thu hồi đề xuất giá.')}
          />
        )
      case 'RESCHEDULE_PROPOSAL':
        return (
          <RescheduleProposalCard
            {...common}
            onAccept={() => proposalAct(() => acceptRescheduleProposal(applicationId, m.id), 'Đã đồng ý đổi lịch.')}
            onReject={() => proposalAct(() => rejectRescheduleProposal(applicationId, m.id), 'Đã từ chối đổi lịch.')}
            onWithdraw={() => proposalAct(() => withdrawRescheduleProposal(applicationId, m.id), 'Đã thu hồi đề xuất đổi lịch.')}
          />
        )
      case 'EXTRA_COST_BATCH':
        return (
          <ExtraCostBatchCard
            {...common}
            onApprove={() => extraAct(() => approveExtraCostBatch(applicationId, m.extraCostBatch!.id), 'Đã đồng ý khoản chi phí phát sinh.')}
            onReject={() => extraAct(() => rejectExtraCostBatch(applicationId, m.extraCostBatch!.id), 'Đã từ chối khoản chi phí phát sinh.')}
            onWithdraw={() => extraAct(() => withdrawExtraCostBatch(applicationId, m.extraCostBatch!.id), 'Đã thu hồi khoản chi phí phát sinh.')}
            onOpenConfirmPrice={() => setConfirmPriceBatchId(m.extraCostBatch!.id)}
            onOpenWithdrawReason={() => setWithdrawReasonBatchId(m.extraCostBatch!.id)}
          />
        )
      default:
        return (
          <ChatMessageBubble
            message={m} allMessages={messages} viewerAccountId={viewerId}
            onOpenActions={setActionsFor} onReact={onReact} onJumpTo={jumpTo} readOnly={chatBlocked}
          />
        )
    }
  }

  const closedReasonText = preemptiveBlocked
    ? (taskStatus === 'REJECTED'
      ? 'Quản trị viên đã từ chối công việc này, bạn không thể nhắn tin cho công việc này nữa.'
      : 'Ứng tuyển này đã kết thúc, bạn không thể bắt đầu hội thoại nữa.')
    : 'Bạn vẫn xem lại được toàn bộ nội dung và lịch sử giá, nhưng không gửi thêm tin nhắn hay đề xuất giá.'

  return (
    <KeyboardSafeView style={styles.root}>
      {/* Header */}
      <View style={[styles.header, { paddingTop: insets.top + spacing.sp2 }]}>
        <Pressable onPress={() => navigation.goBack()} hitSlop={12} accessibilityLabel="Quay lại">
          <Feather name="arrow-left" size={22} color={colors.textTitle} />
        </Pressable>
        <CounterpartAvatarButton accountId={item?.counterpartAccountId ?? noChannel?.counterpartAccountId} viewerRole={viewerRole} name={counterpartName} src={counterpartAvatar} size={36} />
        <View style={{ flex: 1 }}>
          <Text style={styles.name} numberOfLines={1}>{counterpartName}</Text>
          <View style={styles.badges}>
            {activeCandidate && (appStatus === 'INQUIRING'
              ? <Badge tone="neutral">Đang hỏi thêm</Badge>
              : <Badge tone="brand">Ứng viên</Badge>)}
            {channelClosed && <Badge tone="neutral" icon="lock">Đã đóng</Badge>}
            {/* Co badge (Ung vien / Dang hoi them / Da dong) thi khong chen them ten viec ben canh - da co trong bang thong tin. */}
            {ctx && !activeCandidate && !channelClosed && <Text style={styles.sub} numberOfLines={1}>{ctx.title}</Text>}
          </View>
        </View>
        {viewerRole && taskId && (
          <Pressable onPress={openTaskDetail} hitSlop={12} accessibilityLabel="Xem chi tiết công việc">
            <Feather name="briefcase" size={22} color={colors.textMuted} />
          </Pressable>
        )}
        <Pressable onPress={() => setInfoOpen((v) => !v)} hitSlop={12} accessibilityLabel="Thông tin công việc">
          <Feather name="info" size={22} color={infoOpen ? colors.brand : colors.textMuted} />
        </Pressable>
      </View>

      {/* Bang thong tin tien + cong viec (an mac dinh) */}
      {infoOpen && (
        <View style={styles.info}>
          {ctx && (
            <>
              <Text style={styles.infoTitle} numberOfLines={2}>{ctx.title}</Text>
              <Text style={styles.infoLine}>{ctx.addressText}</Text>
              <Text style={styles.infoLine}>{formatSchedule(ctx.scheduledAt)} · {ctx.categoryName}</Text>
            </>
          )}
          <View style={styles.infoLinks}>
            {ctx && (
              <Pressable onPress={() => setTaskOpen(true)} style={({ pressed }) => [styles.infoPill, pressed && styles.infoPillPressed]}>
                <Feather name="file-text" size={15} color={colors.brand} />
                <Text style={styles.infoPillText}>Xem chi tiết công việc</Text>
              </Pressable>
            )}
            <Pressable onPress={() => setHistoryOpen(true)} style={({ pressed }) => [styles.infoPill, pressed && styles.infoPillPressed]}>
              <Feather name="clock" size={15} color={colors.brand} />
              <Text style={styles.infoPillText}>Lịch sử giá</Text>
            </Pressable>
            <Pressable
              onPress={() => setNoteOpen(true)}
              style={({ pressed }) => [styles.infoPill, pressed && styles.infoPillPressed]}
              accessibilityLabel={hasNote ? 'Ghi chú của bạn, đã có ghi chú' : 'Ghi chú của bạn'}
            >
              <Feather name="edit-3" size={15} color={colors.brand} />
              <Text style={styles.infoPillText}>Ghi chú của bạn</Text>
              {hasNote && <View style={styles.noteDot} />}
            </Pressable>
          </View>
          {feeBase != null && (
            <View style={styles.money}>
              <MoneyRow label={agreedPrice != null ? 'Giá đã chốt' : 'Ngân sách ban đầu'} value={formatVnd(feeBase)}
                badge={paymentMethod === 'FULL_ESCROW' ? 'Đã lưu trên hệ thống' : undefined} />
              {fee != null && <MoneyRow label="Phí nền tảng" value={`−${formatVnd(fee)}`} />}
              {fee != null && <MoneyRow label="Tasker thực nhận" value={formatVnd(feeBase - fee)} strong />}
              {paymentMethod === 'FEE_ONLY_ESCROW' && (
                <Text style={styles.infoLine}>
                  Việc này trả tiền mặt trực tiếp — hệ thống không giữ đồng nào. Sau khi người đăng xác nhận hoàn tất, tasker tự nộp phí nền tảng cho TaskConnect.
                </Text>
              )}
              {/* Chi batch CONFIRMED moi cong vao requiredTotal (mo hinh khoang gia + xac nhan gia
                  thuc te, 2026-10-31) - approvedBatches/pendingBatch chi hien KHOANG gia de tham khao. */}
              {extra && (extra.confirmedBatches.length > 0 || extra.approvedBatches.length > 0 || extra.pendingBatch) && (
                <>
                  {extra.confirmedBatches.map((b) => (
                    <MoneyRow key={b.id} label={`Chi phí phát sinh #${b.batchNo}`} value={`+${formatVnd(b.totalAmount ?? 0)}`} />
                  ))}
                  {extra.approvedBatches.map((b) => (
                    <MoneyRow key={b.id} label={`Đã duyệt khoảng giá #${b.batchNo} · chờ xác nhận`}
                      value={`+${formatVnd(b.totalMinAmount)} – ${formatVnd(b.totalMaxAmount)}`} />
                  ))}
                  {extra.pendingBatch && (
                    <MoneyRow label="Đang chờ duyệt"
                      value={`+${formatVnd(extra.pendingBatch.totalMinAmount)} – ${formatVnd(extra.pendingBatch.totalMaxAmount)}`} />
                  )}
                  <MoneyRow label="Tổng cần giữ" value={formatVnd(extra.requiredTotal)} strong />
                  {isPoster && extra.deltaNeeded > 0 && !chatBlocked && (
                    <Button loading={busy} disabled={busy}
                      onPress={() => void payExtraCost()}>
                      {`Thanh toán ${formatVnd(extra.deltaNeeded)}`}
                    </Button>
                  )}
                </>
              )}
              {canProposePrice && (
                <Text style={styles.footnote}>Số trong chat chỉ là lời nói. Giá chốt chỉ đổi khi một đề xuất được bấm Đồng ý.</Text>
              )}
            </View>
          )}
          <Text style={styles.footnote}>Nội dung chat được lưu lại.</Text>
        </View>
      )}

      <PinnedMessagesBar messages={messages} onJumpTo={jumpTo} />

      {/* Danh sach tin */}
      {!loaded ? (
        <View style={styles.center}><ActivityIndicator color={colors.brand} /></View>
      ) : loadError ? (
        <View style={styles.pad}><Alert tone="danger" title="Không tải được">{loadError}</Alert></View>
      ) : (
        <FlatList
          ref={listRef}
          data={messages}
          keyExtractor={(m) => m.id}
          renderItem={renderItem}
          contentContainerStyle={styles.list}
          ItemSeparatorComponent={() => <View style={{ height: spacing.sp3 }} />}
          // Mac dinh luon dung o cuoi cuoc tro chuyen (tin moi nhat); chi ngung bam day khi nguoi dung chu dong cuon len.
          onContentSizeChange={() => { if (stickToBottom.current) listRef.current?.scrollToEnd({ animated: false }) }}
          onLayout={() => { if (stickToBottom.current) listRef.current?.scrollToEnd({ animated: false }) }}
          scrollEventThrottle={64}
          // Chi nguoi dung chu dong cuon moi tat "bam day": FlatList ao hoa nen noi dung con lon dan sau lan scrollToEnd
          // dau tien (cac the cao khong dong deu) - neu onScroll tu tat co khi do thi se dung lung chung o phia tren cuoi.
          onScrollBeginDrag={() => { stickToBottom.current = false }}
          onScrollEndDrag={(e) => { stickToBottom.current = isNearBottom(e.nativeEvent) }}
          onMomentumScrollEnd={(e) => { stickToBottom.current = isNearBottom(e.nativeEvent) }}
          onScrollToIndexFailed={(info) => {
            listRef.current?.scrollToOffset({ offset: info.averageItemLength * info.index, animated: true })
          }}
          ListHeaderComponent={chatBlocked ? (
            <Alert tone="warning" title={preemptiveBlocked ? 'Không thể bắt đầu hội thoại' : 'Hội thoại đã đóng'}>
              {closedReasonText}
            </Alert>
          ) : null}
          ListEmptyComponent={
            <Text style={styles.empty}>Chưa có tin nhắn nào — gửi tin đầu tiên để bắt đầu hội thoại.</Text>
          }
          ListFooterComponent={
            <View style={{ gap: spacing.sp3, marginTop: spacing.sp3 }}>
              {pendingPrice && !chatBlocked && (
                <Alert tone="info" title="Đang có một đề xuất giá chờ trả lời"
                  footer={<Pressable onPress={() => jumpTo(pendingPrice.id)}><Text style={styles.link}>Xem đề xuất</Text></Pressable>}>
                  Mỗi công việc chỉ có một đề xuất mở tại một thời điểm — xử lý đề xuất hiện tại trước khi gửi đề xuất mới.
                </Alert>
              )}
              {isTasker && pendingExtraMsg && !chatBlocked && (
                <Alert tone="info" title="Đang có một khoản chi phí phát sinh chờ người đăng duyệt"
                  footer={<Pressable onPress={() => jumpTo(pendingExtraMsg.id)}><Text style={styles.link}>Xem khoản này</Text></Pressable>}>
                  Chỉ được đăng khoản mới sau khi khoản này được xử lý xong.
                </Alert>
              )}
            </View>
          }
        />
      )}

      {/* Thanh hanh dong chinh */}
      {!chatBlocked && (selectable || canApply) && (
        <View style={styles.actionBar}>
          {selectable && (
            <>
              <View style={{ flex: 1 }}><Button disabled={busy} onPress={onSelectPress}>Chọn người này</Button></View>
              <View style={{ flex: 1 }}>
                <Button variant="secondary" disabled={busy} onPress={() => run(async () => {
                  await rejectApplication(taskId!, applicationId)
                  await refreshInbox(); await refetchMessages()
                  say('Đã từ chối ứng viên này.')
                }, 'Không từ chối được ứng viên.')}>Từ chối</Button>
              </View>
            </>
          )}
          {canApply && (
            <View style={{ flex: 1 }}>
              <Button disabled={busy} loading={busy} onPress={() => bankMissing ? say(BANK_MISSING_TOAST, 'danger') : run(async () => {
                // Canh bao mem trung gio truoc khi chuyen don INQUIRING -> PENDING.
                if (!(await confirmDespiteScheduleConflict(taskId!))) return
                await applyFromInquiry(taskId!, applicationId)
                await refreshInbox(); await refetchMessages()
                say('Đã gửi ứng tuyển.')
              }, 'Không gửi được ứng tuyển.')}>Ứng tuyển</Button>
            </View>
          )}
        </View>
      )}

      {/* Composer */}
      {chatBlocked ? (
        <View style={[styles.blocked, { paddingBottom: insets.bottom + spacing.sp3 }]}>
          <Text style={styles.blockedText}>
            {preemptiveBlocked ? 'Không thể bắt đầu hội thoại — không gửi được tin nhắn.' : 'Hội thoại đã đóng — không gửi được tin nhắn.'}
          </Text>
        </View>
      ) : (
        <View style={{ paddingBottom: insets.bottom }}>
          {replyTo && <ReplyComposerBar target={replyTo} viewerAccountId={viewerId} onCancel={() => setReplyTo(null)} />}
          {recording ? (
            <VoiceRecorderBar
              maxDurationSeconds={params?.chatVoiceMaxDurationSeconds ?? 120}
              onCancel={() => setRecording(false)}
              onError={(m) => say(m, 'danger')}
              onSend={(file) => { setRecording(false); sendFiles('VOICE', [file]) }}
            />
          ) : (
          <View style={styles.composer}>
            <Pressable onPress={() => setPlusOpen(true)} hitSlop={8} style={styles.plus} accessibilityLabel="Thêm">
              <Feather name="plus" size={22} color={colors.brand} />
            </Pressable>
            <TextInput
              style={styles.input} value={text} onChangeText={setText} placeholder="Nhập tin nhắn…"
              placeholderTextColor={colors.textFaint} multiline maxLength={2000}
            />
            <Pressable onPress={send} disabled={sending || !text.trim()} style={[styles.send, (sending || !text.trim()) && { opacity: 0.5 }]} accessibilityLabel="Gửi">
              {sending ? <ActivityIndicator color={colors.white} /> : <Feather name="send" size={18} color={colors.white} />}
            </Pressable>
            {!text.trim() && (
              <Pressable onPress={() => setRecording(true)} disabled={sending} style={styles.plus} accessibilityLabel="Ghi âm">
                <Feather name="mic" size={22} color={colors.brand} />
              </Pressable>
            )}
          </View>
          )}
        </View>
      )}

      {/* Menu "+" - cac thao tac phu */}
      <BottomSheet visible={plusOpen} title="Thao tác" onClose={() => setPlusOpen(false)}>
        <SheetAction icon="camera" label="Chụp ảnh" onPress={() => attach('CAMERA')} />
        <SheetAction icon="image" label="Gửi ảnh" onPress={() => attach('IMAGE')} />
        <SheetAction icon="video" label="Gửi video" onPress={() => attach('VIDEO')} />
        <SheetAction icon="file-text" label="Gửi tài liệu (PDF, Word, Excel, ZIP)" onPress={pickDocuments} />
        {canProposePrice && (
          <SheetAction icon="dollar-sign" label={pendingPrice ? 'Đề xuất giá (đang có đề xuất chờ)' : 'Đề xuất giá'}
            disabled={!!pendingPrice} onPress={() => { setPlusOpen(false); setPriceOpen(true) }} />
        )}
        {isTasker && assigned && paymentMethod === 'FULL_ESCROW' && (
          <SheetAction icon="plus-circle" label={extra?.pendingBatch ? 'Chi phí phát sinh (đang chờ duyệt)' : 'Chi phí phát sinh'}
            disabled={!!extra?.pendingBatch} onPress={() => { setPlusOpen(false); setExtraOpen(true) }} />
        )}
        {/* Qua han doi gio thi an han muc nay (yeu cau nguoi dung 2026-11-16). */}
        {assigned && !rescheduleTooLate && (
          <SheetAction icon="calendar"
            label={pendingReschedule ? 'Đề xuất đổi lịch (đang có đề xuất chờ)' : 'Đề xuất đổi lịch'}
            disabled={!!pendingReschedule} onPress={() => { setPlusOpen(false); setRescheduleOpen(true) }} />
        )}
        {canWithdraw && (
          <SheetAction icon="log-out" label="Rút ứng tuyển" tone="danger" onPress={() => { setPlusOpen(false); setWithdrawOpen(true) }} />
        )}
      </BottomSheet>

      <MessageActionsSheet
        message={actionsFor} viewerAccountId={viewerId} canInteract={!chatBlocked}
        onClose={() => setActionsFor(null)}
        onReact={(e) => actionsFor && onReact(actionsFor.id, e)}
        onReply={() => actionsFor && setReplyTo(actionsFor)}
        onTogglePin={() => actionsFor && onTogglePin(actionsFor)}
        onRecall={() => actionsFor && onRecall(actionsFor)}
      />
      <PriceProposalSheet
        visible={priceOpen} onClose={() => setPriceOpen(false)}
        onSubmit={async (amount, note) => {
          await createPriceProposal(applicationId, amount, note || undefined)
          await afterProposal()
          say('Đã gửi đề xuất giá.')
        }}
      />
      <RescheduleSheet
        visible={rescheduleOpen} onClose={() => setRescheduleOpen(false)}
        currentScheduledAt={ctx?.scheduledAt}
        onSubmit={async (iso, note) => {
          await createRescheduleProposal(applicationId, iso, note || undefined)
          await afterProposal()
          say('Đã gửi đề xuất đổi lịch.')
        }}
      />
      <ExtraCostSheet
        visible={extraOpen} applicationId={applicationId} onClose={() => setExtraOpen(false)}
        onSubmit={async (note, items) => {
          setExtra(await submitExtraCostBatch(applicationId, note || undefined, items))
          await refetchMessages()
          say('Đã đăng chi phí phát sinh.')
        }}
      />
      <ConfirmExtraCostPriceSheet
        visible={confirmPriceBatch != null} applicationId={applicationId} batch={confirmPriceBatch}
        onClose={() => setConfirmPriceBatchId(null)}
        onSubmit={async (items) => {
          setExtra(await confirmExtraCostPrice(applicationId, confirmPriceBatch!.id, items))
          await refetchMessages()
          say('Đã xác nhận giá thực tế.')
        }}
      />
      <WithdrawExtraCostReasonSheet
        visible={withdrawReasonBatch != null} batch={withdrawReasonBatch}
        onClose={() => setWithdrawReasonBatchId(null)}
        onSubmit={async (reason) => {
          setExtra(await withdrawExtraCostBatch(applicationId, withdrawReasonBatch!.id, reason))
          await refetchMessages()
          say('Đã huỷ khoản chi phí phát sinh.')
        }}
      />
      <PaymentMethodSheet
        visible={payOpen} feeBase={feeBase} platformFeeRate={feeRate} busy={busy}
        onClose={() => setPayOpen(false)} onChoose={doSelect}
      />
      <ConfirmSheet
        visible={withdrawOpen} danger busy={busy} title="Rút ứng tuyển việc này?" confirmLabel="Rút ứng tuyển"
        message="Người đăng việc sẽ không còn thấy bạn trong danh sách ứng viên. Bạn có thể ứng tuyển lại nếu việc vẫn đang mở."
        onClose={() => setWithdrawOpen(false)}
        onConfirm={() => run(async () => {
          await withdrawApplication(taskId!, applicationId)
          setWithdrawOpen(false)
          await refreshInbox(); await refetchMessages()
          say('Đã rút ứng tuyển.')
        }, 'Không rút được ứng tuyển.')}
      />
      <TaskEditDiffSheet applicationId={applicationId} messageId={diffFor} onClose={() => setDiffFor(null)} />
      {ctx && (
        <TaskQuickView
          visible={taskOpen} onClose={() => setTaskOpen(false)}
          task={{ ...ctx, finalAmount: agreedPrice ?? null, status: taskStatus }}
        />
      )}
      <PriceHistoryModal visible={historyOpen} applicationId={applicationId} taskerName={counterpartName} onClose={() => setHistoryOpen(false)} />
      <PrivateNoteSheet visible={noteOpen} applicationId={applicationId} onClose={() => setNoteOpen(false)} onHasNoteChange={setHasNote} />
      {topUp && (
        <PayOSCheckoutModal
          url={topUp.url}
          amount={topUp.amount}
          successNote="Khoản phát sinh đã được ghi nhận và giữ trên hệ thống cùng với giá đã chốt. Quay lại ứng dụng, số tiền sẽ tự cập nhật trong vài giây."
          onClose={() => { setTopUp(null); void refreshExtra() }}
        />
      )}
    </KeyboardSafeView>
  )
}

function MoneyRow({ label, value, strong, badge }: { label: string, value: string, strong?: boolean, badge?: string }) {
  return (
    <View style={styles.moneyRow}>
      <Text style={[styles.infoLine, strong && styles.strong]}>{label}</Text>
      {badge && <Badge tone="success">{badge}</Badge>}
      <Text style={[styles.moneyValue, strong && styles.strong]}>{value}</Text>
    </View>
  )
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: colors.bgApp },
  header: {
    flexDirection: 'row', alignItems: 'center', gap: spacing.sp3, paddingHorizontal: spacing.sp4, paddingBottom: spacing.sp2,
    backgroundColor: colors.surfaceCard, borderBottomWidth: borderWidth.hair, borderBottomColor: colors.border,
  },
  name: { fontFamily: typography.fontBold, fontSize: typography.body.fontSize, lineHeight: typography.body.lineHeight, color: colors.textTitle },
  badges: { flexDirection: 'row', alignItems: 'center', gap: spacing.sp2 },
  sub: { flexShrink: 1, fontFamily: typography.fontCore, fontSize: typography.xs.fontSize, lineHeight: typography.xs.lineHeight, color: colors.textMuted },
  info: {
    gap: spacing.sp2, padding: spacing.sp4, backgroundColor: colors.surfaceCard,
    borderBottomWidth: borderWidth.hair, borderBottomColor: colors.border,
  },
  infoTitle: { fontFamily: typography.fontBold, fontSize: typography.body.fontSize, lineHeight: typography.body.lineHeight, color: colors.textTitle },
  infoLine: { flexShrink: 1, fontFamily: typography.fontCore, fontSize: typography.sm.fontSize, lineHeight: typography.sm.lineHeight, color: colors.textBody },
  infoLinks: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sp2 },
  infoPill: {
    flexDirection: 'row', alignItems: 'center', gap: spacing.sp1, minHeight: 40, paddingHorizontal: spacing.sp3,
    borderRadius: radius.pill, borderWidth: borderWidth.hair, borderColor: colors.borderBrand, backgroundColor: colors.surfaceCard,
  },
  infoPillPressed: { transform: [{ translateY: 1 }] },
  noteDot: { width: 7, height: 7, borderRadius: radius.pill, backgroundColor: colors.brand },
  infoPillText: { fontFamily: typography.fontSemibold, fontSize: typography.sm.fontSize, lineHeight: typography.sm.lineHeight, color: colors.brand },
  link: { fontFamily: typography.fontMedium, fontSize: typography.sm.fontSize, lineHeight: typography.sm.lineHeight, color: colors.textLink },
  money: { gap: spacing.sp2, padding: spacing.sp3, borderRadius: radius.md, backgroundColor: colors.moneyTint },
  moneyRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.sp2 },
  moneyValue: { marginLeft: 'auto', fontFamily: typography.fontSemibold, fontSize: typography.sm.fontSize, lineHeight: typography.sm.lineHeight, color: colors.textTitle },
  strong: { fontFamily: typography.fontBold, color: colors.moneyStrong },
  footnote: { fontFamily: typography.fontCore, fontSize: typography.xs.fontSize, lineHeight: typography.xs.lineHeight, color: colors.textMuted },
  center: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  pad: { padding: spacing.sp4 },
  list: { padding: spacing.sp4, flexGrow: 1 },
  empty: { textAlign: 'center', fontFamily: typography.fontCore, fontSize: typography.sm.fontSize, lineHeight: typography.sm.lineHeight, color: colors.textMuted, marginTop: spacing.sp8 },
  actionBar: {
    flexDirection: 'row', gap: spacing.sp3, padding: spacing.sp3, backgroundColor: colors.surfaceCard,
    borderTopWidth: borderWidth.hair, borderTopColor: colors.border,
  },
  composer: {
    flexDirection: 'row', alignItems: 'flex-end', gap: spacing.sp2, padding: spacing.sp3, backgroundColor: colors.surfaceCard,
    borderTopWidth: borderWidth.hair, borderTopColor: colors.border,
  },
  plus: { width: spacing.tapMin, height: spacing.tapMin, alignItems: 'center', justifyContent: 'center' },
  input: {
    flex: 1, maxHeight: 120, minHeight: spacing.tapMin, paddingHorizontal: spacing.sp3, paddingVertical: spacing.sp2,
    borderWidth: borderWidth.base, borderColor: colors.border, borderRadius: radius.lg, backgroundColor: colors.bgApp,
    fontFamily: typography.fontCore, fontSize: typography.body.fontSize, color: colors.textBody,
  },
  send: {
    width: spacing.tapMin, height: spacing.tapMin, alignItems: 'center', justifyContent: 'center',
    borderRadius: radius.pill, backgroundColor: colors.brand,
  },
  blocked: {
    padding: spacing.sp4, backgroundColor: colors.bgSunken, borderTopWidth: borderWidth.hair, borderTopColor: colors.border,
  },
  blockedText: { textAlign: 'center', fontFamily: typography.fontCore, fontSize: typography.sm.fontSize, lineHeight: typography.sm.lineHeight, color: colors.textMuted },
})

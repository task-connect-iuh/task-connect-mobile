import { apiFetch } from './client'
import type { ExtraCostBatchStatus, ExtraCostWithdrawReason, PaymentMethod } from './poster'
import type { TaskApplicationStatus, TaskStatus } from './tasks'

// Port tu task-connect-fe/src/api/chat.ts - khop dung payload that cua backend (vn.taskconnect.chat.*).
// Truoc 2026-10-22 file nay dung hinh dang tu che (id so, content, senderId...) nen khong khop BE.

export type ChannelStatus = 'OPEN' | 'CLOSED'

export type ChatMessageType =
  | 'TEXT' | 'SYSTEM' | 'PRICE_PROPOSAL' | 'RESCHEDULE_PROPOSAL' | 'IMAGE' | 'FILE' | 'VIDEO' | 'VOICE'
  | 'EXTRA_COST_BATCH'

// EXPIRED chi ap dung cho de xuat doi lich chua duyet, he thong tu dong dong (BE: ChatService.sweepExpiredRescheduleProposals).
export type ProposalStatus = 'PROPOSED' | 'ACCEPTED' | 'REJECTED' | 'WITHDRAWN' | 'EXPIRED'
export type InboxTab = 'ALL' | 'NEEDS_RESPONSE' | 'IN_PROGRESS' | 'CLOSED'

// Re-export cho cac man hinh chat dang import tu day (nguon that nam o api/poster.ts).
export type { ExtraCostBatchStatus, ExtraCostWithdrawReason } from './poster'

// Khop ExtraCostBatchSummary.java (BE) - mo hinh khoang gia + xac nhan gia thuc te (2026-10-31):
// moi khoan la 1 KHOANG min/max, actualAmount/receiptPhotoUrl chi co sau khi Tasker xac nhan gia.
export interface ExtraCostBatchCardItem {
  name: string
  minAmount: number
  maxAmount: number
  actualAmount: number | null
  photoUrl: string | null
  receiptPhotoUrl: string | null
}

export interface ExtraCostBatchCard {
  id: string
  batchNo: number
  status: ExtraCostBatchStatus
  note: string | null
  items: ExtraCostBatchCardItem[]
  /** null khi batch chua CONFIRMED - luc do hien khoang totalMin/totalMax. */
  totalAmount: number | null
  totalMinAmount: number
  totalMaxAmount: number
  submittedAt: string
  reviewedAt: string | null
  confirmDeadlineAt: string | null
  withdrawReasonCode: ExtraCostWithdrawReason | null
  withdrawReasonNote: string | null
}

export interface ChatAttachmentResponse {
  url: string
  fileName: string
  mimeType: string
  fileSizeBytes: number
  sortOrder: number
}

export interface ChatReactionResponse {
  accountId: string
  accountName: string | null
  emoji: string
}

export interface ChatInboxItemResponse {
  applicationId: string
  channelId: string
  taskId: string
  taskTitle: string
  counterpartAccountId: string
  counterpartName: string | null
  counterpartAvatarUrl: string | null
  viewerRole: string
  status: ChannelStatus
  lastMessagePreview: string | null
  lastMessageAt: string
  needsResponse: boolean
  applicationStatus: TaskApplicationStatus
  hasBooking: boolean
  taskStatus: TaskStatus
  paymentMethod: PaymentMethod | null
  unreadCount: number
}

export interface ChatApplicationStatusResponse {
  applicationId: string
  taskId: string
  taskTitle: string
  counterpartAccountId: string
  counterpartName: string | null
  counterpartAvatarUrl: string | null
  viewerRole: string
  applicationStatus: TaskApplicationStatus
  taskStatus: TaskStatus
}

export interface ChatMessageResponse {
  id: string
  channelId: string
  senderAccountId: string | null
  senderName: string | null
  senderAvatarUrl: string | null
  messageType: ChatMessageType
  body: string | null
  refPriceHistoryId: string | null
  priceProposalAmount: number | null
  proposedTime: string | null
  proposalStatus: ProposalStatus | null
  createdAt: string
  attachments: ChatAttachmentResponse[]
  replyToMessageId: string | null
  recalledAt: string | null
  recallableUntil: string | null
  reactions: ChatReactionResponse[]
  pinnedAt: string | null
  pinnedByAccountId: string | null
  pinnedByName: string | null
  refTaskEditId: string | null
  refExtraCostBatchId: string | null
  extraCostBatch: ExtraCostBatchCard | null
}

export type TaskEditField =
  | 'LOCATION_TYPE' | 'ARRIVAL_NOTES' | 'BUDGET_AMOUNT' | 'SUPPLIES_STATUS' | 'SUPPLIES_NOTE' | 'SCHEDULED_AT'

export interface TaskEditDiffResponse {
  id: string
  editedAt: string
  changes: { field: TaskEditField; oldValue: string | null; newValue: string | null }[]
}

export interface InboxPingEvent {
  applicationId: string
  // true = vua co SYSTEM message dinh huong rieng cho minh (khong di qua topic chung) - neu dang mo dung kenh nay thi tai lai tin nhan.
  refreshMessages?: boolean
}

export interface ChatAttachmentUploadUrlResponse {
  uploadUrl: string
  objectKey: string
  expiresAt: string
}

export interface ChatAttachmentInput {
  objectKey: string
  fileName: string
  mimeType: string
  fileSizeBytes: number
}

const base = (applicationId: string) => `/chat/applications/${applicationId}`

export function getInbox(tab: InboxTab) {
  return apiFetch<ChatInboxItemResponse[]>(`/chat/inbox?tab=${tab}`)
}

export function getMessages(applicationId: string) {
  return apiFetch<ChatMessageResponse[]>(`${base(applicationId)}/messages`)
}

export function markChannelRead(applicationId: string) {
  return apiFetch<void>(`${base(applicationId)}/read`, { method: 'POST' })
}

/** Ghi chu rieng cua nguoi dang dang nhap cho 1 hoi thoai (2026-11-09, dong bo web) - content rong, updatedAt null neu chua tung ghi. */
export interface ChatPrivateNoteResponse {
  content: string
  updatedAt: string | null
}

/** Doc ghi chu rieng cua minh cho 1 hoi thoai - doi phuong khong bao gio doc duoc. */
export function getPrivateNote(applicationId: string) {
  return apiFetch<ChatPrivateNoteResponse>(`${base(applicationId)}/private-note`)
}

/** Luu/ghi de ghi chu rieng (toi da 2000 ky tu) - chuoi rong nghia la xoa ghi chu. */
export function savePrivateNote(applicationId: string, content: string) {
  return apiFetch<ChatPrivateNoteResponse>(`${base(applicationId)}/private-note`, { method: 'PUT', body: { content } })
}

export function getTaskEditOfMessage(applicationId: string, messageId: string) {
  return apiFetch<TaskEditDiffResponse>(`${base(applicationId)}/messages/${messageId}/task-edit`)
}

export function getApplicationChatStatus(applicationId: string) {
  return apiFetch<ChatApplicationStatusResponse>(`${base(applicationId)}/status`)
}

export function sendTextMessage(applicationId: string, text: string, replyToMessageId?: string | null) {
  return apiFetch<ChatMessageResponse>(`${base(applicationId)}/messages`, {
    method: 'POST',
    body: { text, replyToMessageId: replyToMessageId ?? null },
  })
}

export function createAttachmentUploadUrl(applicationId: string, contentType: string, kind: ChatMessageType) {
  return apiFetch<ChatAttachmentUploadUrlResponse>(`${base(applicationId)}/attachment-upload-url`, {
    method: 'POST',
    body: { contentType, kind },
  })
}

export function sendAttachmentMessage(
  applicationId: string,
  messageType: ChatMessageType,
  attachments: ChatAttachmentInput[],
  opts: { caption?: string; replyToMessageId?: string | null } = {},
) {
  return apiFetch<ChatMessageResponse>(`${base(applicationId)}/attachment-messages`, {
    method: 'POST',
    body: {
      messageType,
      attachments,
      caption: opts.caption ?? null,
      replyToMessageId: opts.replyToMessageId ?? null,
    },
  })
}

export function recallMessage(applicationId: string, messageId: string) {
  return apiFetch<ChatMessageResponse>(`${base(applicationId)}/messages/${messageId}/recall`, { method: 'POST' })
}

export function reactToMessage(applicationId: string, messageId: string, emoji: string) {
  return apiFetch<ChatMessageResponse>(`${base(applicationId)}/messages/${messageId}/reactions`, {
    method: 'POST',
    body: { emoji },
  })
}

export function pinMessage(applicationId: string, messageId: string) {
  return apiFetch<ChatMessageResponse>(`${base(applicationId)}/messages/${messageId}/pin`, { method: 'POST' })
}

export function unpinMessage(applicationId: string, messageId: string) {
  return apiFetch<ChatMessageResponse>(`${base(applicationId)}/messages/${messageId}/pin`, { method: 'DELETE' })
}

export function createPriceProposal(applicationId: string, amount: number, note?: string) {
  return apiFetch<ChatMessageResponse>(`${base(applicationId)}/price-proposals`, {
    method: 'POST',
    body: { amount, note: note ?? null },
  })
}

export function acceptPriceProposal(applicationId: string, messageId: string) {
  return apiFetch<ChatMessageResponse>(`${base(applicationId)}/price-proposals/${messageId}/accept`, { method: 'POST' })
}

export function rejectPriceProposal(applicationId: string, messageId: string) {
  return apiFetch<ChatMessageResponse>(`${base(applicationId)}/price-proposals/${messageId}/reject`, { method: 'POST' })
}

export function withdrawPriceProposal(applicationId: string, messageId: string) {
  return apiFetch<ChatMessageResponse>(`${base(applicationId)}/price-proposals/${messageId}/withdraw`, { method: 'POST' })
}

/** De xuat doi gio dang cho tra loi cua application nay (null neu khong co) - nap lan dau cho the o man chi tiet viec da giao. */
export function getPendingRescheduleProposal(applicationId: string) {
  return apiFetch<ChatMessageResponse | null>(`${base(applicationId)}/reschedule-proposals/pending`)
}

export function createRescheduleProposal(applicationId: string, proposedTime: string, note?: string) {
  return apiFetch<ChatMessageResponse>(`${base(applicationId)}/reschedule-proposals`, {
    method: 'POST',
    body: { proposedTime, note: note ?? null },
  })
}

export function acceptRescheduleProposal(applicationId: string, messageId: string) {
  return apiFetch<ChatMessageResponse>(`${base(applicationId)}/reschedule-proposals/${messageId}/accept`, { method: 'POST' })
}

export function rejectRescheduleProposal(applicationId: string, messageId: string) {
  return apiFetch<ChatMessageResponse>(`${base(applicationId)}/reschedule-proposals/${messageId}/reject`, { method: 'POST' })
}

export function withdrawRescheduleProposal(applicationId: string, messageId: string) {
  return apiFetch<ChatMessageResponse>(`${base(applicationId)}/reschedule-proposals/${messageId}/withdraw`, { method: 'POST' })
}

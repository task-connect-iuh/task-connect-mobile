import { apiFetch } from './client'

// Port tu task-connect-fe/src/api/{tasks,chat}.ts (phan thuong luong gia). api/chat.ts cua mobile
// dung hinh dang khac (id so) nen khong tai su dung - cac ham duoi dung dung payload cua web/BE.
export type ProposalState = 'PROPOSED' | 'ACCEPTED' | 'REJECTED' | 'WITHDRAWN'

export interface PriceHistoryEntry {
  id: string
  changeType: 'INITIAL_AGREEMENT' | 'SCOPE_CHANGE'
  amount: number
  note: string | null
  createdByAccountId: string
  createdByName: string | null
  createdAt: string
  acceptedByAccountId: string | null
  acceptedByName: string | null
  acceptedAt: string | null
  status: ProposalState
}

export interface NegotiationMessage {
  id: string
  messageType: string
  refPriceHistoryId: string | null
}

export function getPriceHistory(applicationId: string) {
  return apiFetch<PriceHistoryEntry[]>(`/tasks/applications/${applicationId}/price-history`)
}

export function getNegotiationMessages(applicationId: string) {
  return apiFetch<NegotiationMessage[]>(`/chat/applications/${applicationId}/messages`)
}

export function createPriceProposal(applicationId: string, amount: number, note?: string) {
  return apiFetch<unknown>(`/chat/applications/${applicationId}/price-proposals`, { method: 'POST', body: { amount, note } })
}

export function acceptPriceProposal(applicationId: string, messageId: string) {
  return apiFetch<unknown>(`/chat/applications/${applicationId}/price-proposals/${messageId}/accept`, { method: 'POST' })
}

export function rejectPriceProposal(applicationId: string, messageId: string) {
  return apiFetch<unknown>(`/chat/applications/${applicationId}/price-proposals/${messageId}/reject`, { method: 'POST' })
}

export function withdrawPriceProposal(applicationId: string, messageId: string) {
  return apiFetch<unknown>(`/chat/applications/${applicationId}/price-proposals/${messageId}/withdraw`, { method: 'POST' })
}

/** Id tin nhan (chat) cua de xuat gia dang mo - accept/reject/withdraw can messageId, khac priceHistoryId. */
export async function findOpenProposalMessageId(applicationId: string): Promise<string | null> {
  const [history, messages] = await Promise.all([getPriceHistory(applicationId), getNegotiationMessages(applicationId)])
  const open = history.find((e) => e.status === 'PROPOSED')
  if (!open) return null
  return messages.find((m) => m.messageType === 'PRICE_PROPOSAL' && m.refPriceHistoryId === open.id)?.id ?? null
}

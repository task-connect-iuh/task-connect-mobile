import { apiFetch } from './client'
import type { TaskStatus } from './tasks'

// Khop TaskerInviteStatus/MyInviteResponse cua module Matching (BE) - port tu
// task-connect-fe/src/api/matching.ts, chi giu phan Tasker dung o tab "Cong viec".
export type TaskerInviteStatus = 'PENDING' | 'ACCEPTED' | 'DECLINED' | 'EXPIRED'

export interface MyInviteResponse {
  inviteId: string
  status: TaskerInviteStatus
  createdAt: string
  respondedAt: string | null
  taskId: string
  taskTitle: string
  taskAddressText: string
  taskLat: number
  taskLng: number
  taskBudgetAmount: number | null
  taskScheduledAt: string | null
  taskStatus: TaskStatus
  categoryId: string
  categoryName: string
  posterName: string | null
  taskImageUrls: string[]
}

/** Toan bo loi moi (moi trang thai) ma Tasker dang dang nhap da nhan duoc. */
export function getMyInvites() {
  return apiFetch<MyInviteResponse[]>('/tasks/invites/mine')
}

export function acceptInvite(taskId: string, inviteId: string) {
  return apiFetch<unknown>(`/tasks/${taskId}/invites/${inviteId}/accept`, { method: 'POST' })
}

export function declineInvite(taskId: string, inviteId: string) {
  return apiFetch<unknown>(`/tasks/${taskId}/invites/${inviteId}/decline`, { method: 'POST' })
}

/** Khop TaskerFitResponse.java - do khop cua MOT Tasker voi cong viec (tinh theo luat, khong dung AI); fitPercent null = chua du du lieu. */
export interface TaskerFit {
  taskerId: string
  fitPercent: number | null
  lowFit: boolean
  reasons: string[]
  concerns: string[]
  distanceKm: number | null
}

/** GET /tasks/{taskId}/taskers/fit?taskerIds=... - do khop cua nhieu Tasker voi viec cua Poster trong MOT lan goi (thanh "N% khop ky nang" tren the ung vien). */
export function getTaskerFits(taskId: string, taskerIds: string[]) {
  return apiFetch<TaskerFit[]>(`/tasks/${taskId}/taskers/fit?taskerIds=${taskerIds.join(',')}`)
}

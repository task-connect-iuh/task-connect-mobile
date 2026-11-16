import { apiFetch } from './client'
import type { SuppliesStatus } from './tasks'

/**
 * Khop vn.taskconnect.task.dto.response.PublicTaskItemResponse (che do khach, 2026-11-12) - cung API voi web
 * (task-connect-fe/src/api/publicTasks.ts). CO CHU Y khong co dia chi/toa do/Poster/anh: BE an vi tri va Poster voi khach.
 */
export interface PublicTaskItem {
  id: string
  categoryId: string
  categoryName: string
  title: string
  description: string
  suppliesStatus: SuppliesStatus
  budgetAmount: number | null
  scheduledAt: string | null
  createdAt: string
}

/** Danh sach viec dang mo cho khach chua dang nhap (toi da 30 viec moi nhat, BE gioi han) - khong can token. */
export function listPublicTasks() {
  return apiFetch<PublicTaskItem[]>('/public/tasks')
}

/** Chi tiet 1 viec dang mo cho khach; viec khong con mo hoac khong ton tai tra loi TSK-404-TASK_NOT_FOUND. */
export function getPublicTask(taskId: string) {
  return apiFetch<PublicTaskItem>(`/public/tasks/${taskId}`)
}

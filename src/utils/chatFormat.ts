// Port tu task-connect-fe/src/features/chat/chatFormat.ts + emoji.ts + attachmentUpload.ts (phan khong phu thuoc DOM).

/** "450.000 ₫" - NBSP giua so va don vi de khong bi tach dong. */
export function formatVnd(amount: number): string {
  return `${amount.toLocaleString('vi-VN')}\u00A0₫`
}

/** "09/08 · 10:20" - khong hien nam, dung NBSP quanh dau "·". */
export function formatChatTime(iso: string): string {
  const date = new Date(iso)
  const datePart = date.toLocaleDateString('vi-VN', { day: '2-digit', month: '2-digit' })
  const timePart = date.toLocaleTimeString('vi-VN', { hour: '2-digit', minute: '2-digit' })
  return `${datePart} · ${timePart}`
}

/** "10:20" - gio cua 1 tin nhan trong bong bong chat. */
export function formatClock(iso: string): string {
  return new Date(iso).toLocaleTimeString('vi-VN', { hour: '2-digit', minute: '2-digit' })
}

export function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(0)} KB`
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`
}

export const COMMON_EMOJIS: string[] = [
  '😀', '😁', '😂', '🤣', '😊', '🙂', '😉', '😍',
  '😘', '😜', '🤔', '😐', '😴', '😢', '😭', '😡',
  '👍', '👎', '👏', '🙏', '💪', '❤️', '🔥', '🎉',
  '✅', '❌', '⚠️', '💯', '🙌', '🤝', '👀', '🥳',
]

export const QUICK_REACTIONS: string[] = ['👍', '❤️', '😂', '😮', '😢', '🙏']

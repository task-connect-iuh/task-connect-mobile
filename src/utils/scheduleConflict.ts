import { confirmAlert } from '../stores/confirmStore'
import { getScheduleConflicts } from '../api/tasks'
import { formatDateTime } from './verificationFormat'

/**
 * Hanh dong dang duoc canh bao: 'apply' = ung tuyen (thang hoac tu don hoi them), 'reconfirm' = bam "Van nhan
 * viec" sau khi Poster doi gio (TIME_CHANGED_NEEDS_RECONFIRM). Chi doi chu hien thi, logic giong nhau.
 */
export type ScheduleGuardKind = 'apply' | 'reconfirm'

/** Chu hien thi theo tung hanh dong canh bao. */
const GUARD_COPY: Record<ScheduleGuardKind, { title: string; body: string; confirmLabel: string }> = {
  apply: {
    title: 'Việc này trùng giờ với việc bạn đã nhận',
    body: 'Bạn vẫn có thể ứng tuyển và trao đổi thêm với người đăng việc để điều chỉnh thời gian. Nếu đến lúc được chọn mà vẫn trùng giờ, hệ thống sẽ không giao được việc này cho bạn.',
    confirmLabel: 'Vẫn ứng tuyển',
  },
  reconfirm: {
    title: 'Việc này trùng giờ với việc bạn đã nhận',
    body: 'Bạn vẫn có thể giữ ứng tuyển và trao đổi thêm với người đăng việc để điều chỉnh thời gian. Nếu đến lúc được chọn mà vẫn trùng giờ, hệ thống sẽ không giao được việc này cho bạn.',
    confirmLabel: 'Vẫn nhận việc',
  },
}

/**
 * Canh bao MEM truoc khi Tasker ung tuyen (2026-11-05, quyet dinh nguoi dung): neu viec dang xem co
 * gio hen trung voi viec Tasker da nhan thi hien hop thoai "van tiep tuc?". Tra ve true neu duoc
 * phep tiep tuc (khong trung, hoac Tasker chon "Van ung tuyen"/"Van nhan viec", hoac goi API kiem tra
 * loi), false neu Tasker chon "Quay lai". Dung chung cho ung tuyen thang (applyToTask), ung tuyen sau
 * khi hoi them (applyFromInquiry) va "Van nhan viec" sau khi Poster doi gio (reconfirmApplication,
 * kind='reconfirm'); chan HANG nam o BE luc Poster "Chon nguoi nay" (TASKER_SCHEDULE_CONFLICT), khong
 * nam o day. Goi API loi thi cho di tiep luon - canh bao chi la tien ich, khong duoc lam hong luong ung tuyen.
 */
export async function confirmDespiteScheduleConflict(taskId: string, kind: ScheduleGuardKind = 'apply'): Promise<boolean> {
  let conflicts
  try {
    conflicts = await getScheduleConflicts(taskId)
  } catch {
    return true
  }
  if (conflicts.length === 0) return true

  const lines = conflicts.map((c) => `${c.taskTitle}: ${formatDateTime(c.scheduledAt)}`).join('\n')
  const copy = GUARD_COPY[kind]
  return new Promise<boolean>((resolve) => {
    confirmAlert(
      copy.title,
      `${lines}\n\n${copy.body}`,
      [
        { text: 'Quay lại', style: 'cancel', onPress: () => resolve(false) },
        { text: copy.confirmLabel, onPress: () => resolve(true) },
      ],
      { cancelable: true, onDismiss: () => resolve(false) },
    )
  })
}

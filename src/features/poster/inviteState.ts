import type { Feather } from '@expo/vector-icons'
import type { TaskApplicationStatus } from '../../api/tasks'

/**
 * Trang thai nut "Mời" cua 1 the goi y Tasker (man PosterSuggestedTaskersScreen.tsx, UC09 mo
 * rong) - 'invited' = da co loi moi cua chinh Poster dang treo (status INVITED); 'applied' =
 * nguoi nay da la ung vien cua viec nay theo duong khac (tu ung tuyen, dang hoi them, hoac da
 * tung tu choi/bi tu choi) nen backend chan moi them - 2 truong hop deu khoa nut nhung noi dung
 * khac nhau, de Poster khong tuong lam da moi mot nguoi thuc ra tu ung tuyen. Port tu
 * task-connect-fe/src/features/matching/inviteState.ts.
 */
export type InviteState = 'idle' | 'inviting' | 'invited' | 'applied'

// Cac trang thai don khien backend chan tao loi moi moi cho cung cap task+tasker - KHOP dung
// BLOCKING_APPLICATION_STATUSES cua TaskApplicationService.java (tru INVITED da xet rieng thanh
// 'invited'). Luu y INVITE_REVOKED/INVITE_EXPIRED/WITHDRAWN/REJECTED_AUTO KHONG co trong danh
// sach nay: moi lai duoc, nen nut phai mo lai cho nhung nguoi do.
export const BLOCKED_FOR_NEW_INVITE_STATUSES: TaskApplicationStatus[] = [
  'PENDING', 'INQUIRING', 'DECLINED', 'REJECTED', 'TIME_CHANGED_NEEDS_RECONFIRM',
]

/** Nhan nut "Mời" theo trang thai - full=true cho nut rong ("Mời làm việc này"), false cho nut hep ("Mời"). */
export function inviteButtonLabel(state: InviteState, full: boolean) {
  if (state === 'invited') return 'Đã mời'
  if (state === 'applied') return 'Đã là ứng viên'
  if (state === 'inviting') return 'Đang gửi…'
  return full ? 'Mời làm việc này' : 'Mời'
}

// Web dung icon Lucide 'send'/'check' - trung ten voi Feather nen giu nguyen, khong can doi.
export function inviteButtonIcon(state: InviteState): keyof typeof Feather.glyphMap {
  return state === 'invited' || state === 'applied' ? 'check' : 'send'
}

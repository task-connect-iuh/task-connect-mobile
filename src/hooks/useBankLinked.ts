import { useCallback, useState } from 'react'
import { useFocusEffect } from '@react-navigation/native'
import { getBankAccounts } from '../api/payment'

/**
 * Tasker da co tai khoan ngan hang VERIFIED chua - BE chan Gui ung tuyen, Ung tuyen tu don hoi them va Nhan loi moi
 * khi chua co (TaskApplicationService.apply/applyFromInquiry, TaskerInviteService.accept), nen app bao truoc de khoa
 * nut thay vi cho loi sau khi bam. bankMissing chi true khi BIET CHAC la chua co: dang tai hoac loi mang thi false
 * (khong chan, BE van la noi thuc thi that). Tai lai moi lan man hinh focus vi Tasker lien ket ben web roi quay lai app.
 */
export function useBankLinked(): { bankMissing: boolean } {
  const [verified, setVerified] = useState<boolean | null>(null)

  useFocusEffect(useCallback(() => {
    let cancelled = false
    getBankAccounts()
      .then((accounts) => { if (!cancelled) setVerified(accounts.some((a) => a.status === 'VERIFIED')) })
      .catch(() => { if (!cancelled) setVerified(null) })
    return () => { cancelled = true }
  }, []))

  return { bankMissing: verified === false }
}

/** Thong bao ngan khi bam nut bi khoa vi chua lien ket ngan hang (dung o noi nut khong the hien trang thai khoa). */
export const BANK_MISSING_TOAST = 'Bạn cần liên kết tài khoản ngân hàng ở mục Thu nhập trước khi ứng tuyển hoặc nhận lời mời.'

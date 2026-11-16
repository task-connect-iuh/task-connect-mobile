import { useNavigation } from '@react-navigation/native'
import type { NativeStackNavigationProp } from '@react-navigation/native-stack'
import { Alert } from './Alert'
import { Button } from './Button'

interface BankLinkNoticeProps {
  title?: string
  /**
   * Hien nut "Lien ket ngay" trong khung (mac dinh co). Tat khi man hinh da co nut lien ket rieng (vd thanh duoi cua
   * TaskerJobDetailScreen) de chi con 1 nut lien ket tren man - yeu cau nguoi dung 2026-11-02.
   */
  showAction?: boolean
}

/**
 * Khung canh bao "chua lien ket tai khoan ngan hang" dung chung cho cac cho Tasker sap ung tuyen/nhan loi moi - kem nut
 * mo man lien ket TaskerBankLink (2026-11-02). Chi dung trong TaskerStack. Khop BankLinkNotice.tsx cua web.
 */
export function BankLinkNotice({ title = 'Cần liên kết tài khoản ngân hàng để ứng tuyển', showAction = true }: BankLinkNoticeProps) {
  const navigation = useNavigation<NativeStackNavigationProp<any>>()
  return (
    <Alert
      tone="warning"
      title={title}
      footer={showAction ? <Button variant="secondary" onPress={() => navigation.navigate('TaskerBankLink')}>Liên kết ngay</Button> : undefined}
    >
      Tiền công sẽ tự chuyển về tài khoản này khi người đăng xác nhận hoàn tất. Bạn vẫn có thể nhắn hỏi thêm người đăng trước.
    </Alert>
  )
}

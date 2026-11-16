import { useNavigation } from '@react-navigation/native'
import type { NativeStackNavigationProp } from '@react-navigation/native-stack'
import { logout as logoutApi } from '../../../api/auth'
import { BottomSheet, SheetAction } from '../../../components/BottomSheet'
import type { TaskerStackParamList } from '../../../app/navigation/types'
import { useAuthStore } from '../../../stores/authStore'
import { toast } from '../../../stores/toastStore'

interface AccountMenuSheetProps {
  visible: boolean
  name: string
  onClose: () => void
}

/** Menu tai khoan mo tu avatar o Tong quan (doi ung AccountMenu.tsx cua web): Thong tin ca nhan, Tai khoan & bao mat, Dang xuat. */
export function AccountMenuSheet({ visible, name, onClose }: AccountMenuSheetProps) {
  // Ten route Settings co o ca 2 stack (Poster/Tasker) nen dung chung kieu cua TaskerStack, giong ProfileScreen.
  const navigation = useNavigation<NativeStackNavigationProp<TaskerStackParamList>>()
  const logout = useAuthStore((state) => state.logout)

  /** Dong sheet roi mo man Cai dat o tab tuong ung. */
  const openSettings = (tab: 'personal' | 'security') => {
    onClose()
    navigation.navigate('Settings', { tab })
  }

  /** Dang xuat may nay: xoa phien cuc bo truoc roi moi thu hoi refresh token (giong nut Dang xuat cu o tab Ho so). */
  const handleLogout = async () => {
    onClose()
    logout()
    toast.success('Đã đăng xuất.')
    await logoutApi()
  }

  return (
    <BottomSheet visible={visible} title={name} onClose={onClose}>
      <SheetAction icon="user" label="Thông tin cá nhân" onPress={() => openSettings('personal')} />
      <SheetAction icon="lock" label="Tài khoản & bảo mật" onPress={() => openSettings('security')} />
      <SheetAction icon="log-out" label="Đăng xuất" tone="danger" onPress={() => void handleLogout()} />
    </BottomSheet>
  )
}

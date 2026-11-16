import { AuthStack } from './navigation/AuthStack'
import { PosterStack } from './navigation/PosterStack'
import { TaskerStack } from './navigation/TaskerStack'
import { PhoneVerificationScreen } from '../features/auth/screens/PhoneVerificationScreen'
import { useAuthStore } from '../stores/authStore'

/** Chon stack/tab hien thi dua tren session + activeRole trong authStore - thay cho
 *  RoleGuard/GuestGuard kieu react-router cua web, vi React Navigation khong dung mo hinh
 *  "boc route bang guard component". */
export function RootNavigator() {
  const session = useAuthStore((state) => state.session)
  const activeRole = useAuthStore((state) => state.activeRole)
  const needsPhoneVerification = useAuthStore((state) => state.needsPhoneVerification)

  if (!session) return <AuthStack />
  if (needsPhoneVerification) return <PhoneVerificationScreen />
  if (activeRole === 'tasker') return <TaskerStack />
  return <PosterStack />
}

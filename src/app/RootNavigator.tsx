import { StyleSheet, Text, View } from 'react-native'
import { AuthStack } from './navigation/AuthStack'
import { PosterTabs } from './navigation/PosterTabs'
import { TaskerTabs } from './navigation/TaskerTabs'
import { useAuthStore } from '../stores/authStore'
import { colors, spacing, typography } from '../theme/tokens'

/**
 * Man hinh cho tai khoan chua xac minh so dien thoai (TokenResponse.needsPhoneVerification).
 * Web co man hinh xac minh thuc su qua Firebase Phone Auth (PhoneVerificationGatePage.tsx) -
 * mobile CHUA lam man hinh do (can tich hop Firebase SDK cho React Native, ngoai pham vi
 * "Auth + navigation" dot nay). Dat placeholder nay de KHONG am tham bo qua cong bat buoc
 * nay (vao thang Poster/Tasker tabs se sai business rule), khong phai de lam gia tinh nang.
 */
function PhoneVerificationPlaceholder() {
  return (
    <View style={styles.container}>
      <Text style={styles.title}>Cần xác minh số điện thoại</Text>
      <Text style={styles.subtitle}>
        Màn hình xác minh số điện thoại (Firebase Phone Auth) chưa được xây cho mobile.
      </Text>
    </View>
  )
}

/** Chon stack/tab hien thi dua tren session + activeRole trong authStore - thay cho
 *  RoleGuard/GuestGuard kieu react-router cua web, vi React Navigation khong dung mo hinh
 *  "boc route bang guard component". */
export function RootNavigator() {
  const session = useAuthStore((state) => state.session)
  const activeRole = useAuthStore((state) => state.activeRole)
  const needsPhoneVerification = useAuthStore((state) => state.needsPhoneVerification)

  if (!session) return <AuthStack />
  if (needsPhoneVerification) return <PhoneVerificationPlaceholder />
  if (activeRole === 'tasker') return <TaskerTabs />
  return <PosterTabs />
}

const styles = StyleSheet.create({
  container: { flex: 1, justifyContent: 'center', backgroundColor: colors.bgApp, padding: spacing.gutterMobile, gap: spacing.sp3 },
  title: { fontFamily: typography.fontBlack, fontSize: typography.h3.fontSize, color: colors.textTitle, textAlign: 'center' },
  subtitle: { fontFamily: typography.fontCore, fontSize: typography.body.fontSize, color: colors.textMuted, textAlign: 'center' },
})

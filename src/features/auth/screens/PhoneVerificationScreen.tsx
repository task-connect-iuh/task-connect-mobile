import { StyleSheet, Text } from 'react-native'
import { Pressable } from '../../../components/Pressable'
import { logout as logoutApi, updatePhone } from '../../../api/auth'
import { Card } from '../../../components/Card'
import { ScreenContainer } from '../../../components/ScreenContainer'
import { toast } from '../../../stores/toastStore'
import { useAuthStore } from '../../../stores/authStore'
import { colors, spacing, typography } from '../../../theme/tokens'
import { PhoneVerificationFlow } from '../PhoneVerificationFlow'

/**
 * Man hinh bat buoc sau lan dang nhap dau tien khi TokenResponse.needsPhoneVerification la
 * true (xem RootNavigator.tsx) - tuong duong PhoneVerificationGatePage.tsx cua web. Day la lan
 * dau xac minh (chua co so dien thoai cu nao ca) nen dung PhoneVerificationFlow khong co
 * lockPhone/oldIdToken - khac PhoneChangeDialog.tsx (man Ho so) phai xac minh lai so cu truoc
 * khi cho doi sang so moi.
 */
export function PhoneVerificationScreen() {
  async function handleVerified(phoneLocal: string, idToken: string) {
    await updatePhone(phoneLocal, idToken)
    useAuthStore.getState().clearPhoneVerificationGate()
    toast.success('Đã xác minh số điện thoại.')
  }

  async function handleBackToLogin() {
    useAuthStore.getState().logout()
    await logoutApi()
  }

  return (
    <ScreenContainer>
      <Text style={styles.title} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.7}>
        Xác minh số điện thoại
      </Text>
      <Text style={styles.subtitle}>Bạn cần xác minh số điện thoại để tiếp tục sử dụng TaskConnect.</Text>

      <Card tone="flat">
        <PhoneVerificationFlow onVerified={handleVerified} />
      </Card>

      {/* Phien da dang nhap nen "quay lai" = dang xuat: xoa session thi RootNavigator tu ve
          AuthStack (man Dang nhap). Cung thu tu voi nut Dang xuat o ProfileScreen. */}
      <Pressable onPress={handleBackToLogin} hitSlop={8}>
        <Text style={styles.link}>Quay lại đăng nhập</Text>
      </Pressable>
    </ScreenContainer>
  )
}

const styles = StyleSheet.create({
  title: {
    fontFamily: typography.fontBold,
    fontSize: typography.h2.fontSize, letterSpacing: typography.h2.letterSpacing,
    lineHeight: typography.h2.lineHeight,
    color: colors.textTitle,
    textAlign: 'center',
  },
  subtitle: {
    fontFamily: typography.fontCore,
    fontSize: typography.body.fontSize, lineHeight: typography.body.lineHeight,
    color: colors.textMuted,
    textAlign: 'center',
    marginBottom: spacing.sp4,
  },
  link: {
    fontFamily: typography.fontMedium,
    color: colors.textLink,
    textAlign: 'center',
    marginTop: spacing.sp4,
  },
})

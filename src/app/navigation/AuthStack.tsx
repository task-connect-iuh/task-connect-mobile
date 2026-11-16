import { useState } from 'react'
import { createNativeStackNavigator } from '@react-navigation/native-stack'
import type { NativeStackNavigationOptions } from '@react-navigation/native-stack'
import { hasSeenOnboarding } from '../../api/secureStorage'
import { ForgotPasswordScreen } from '../../features/auth/screens/ForgotPasswordScreen'
import { LoginScreen } from '../../features/auth/screens/LoginScreen'
import { RegisterScreen } from '../../features/auth/screens/RegisterScreen'
import { ResetPasswordScreen } from '../../features/auth/screens/ResetPasswordScreen'
import { VerifyEmailScreen } from '../../features/auth/screens/VerifyEmailScreen'
import { GuestJobDetailScreen } from '../../features/guest/GuestJobDetailScreen'
import { GuestJobsScreen } from '../../features/guest/GuestJobsScreen'
import { OnboardingScreen } from '../../features/onboarding/OnboardingScreen'
import { colors, typography } from '../../theme/tokens'
import type { AuthStackParamList } from './types'

const Stack = createNativeStackNavigator<AuthStackParamList>()

// Header he thong cho 2 man che do khach - cung kieu voi man Thong bao/Cai dat o PosterStack/TaskerStack.
const GUEST_HEADER: NativeStackNavigationOptions = {
  headerShown: true,
  headerStyle: { backgroundColor: colors.bgApp },
  headerShadowVisible: false,
  headerTintColor: colors.textTitle,
  headerTitleStyle: { fontFamily: typography.fontBold, fontSize: typography.h3.fontSize },
  headerBackButtonDisplayMode: 'minimal',
}

/**
 * Stack cho nguoi chua dang nhap - render khi authStore.session la null. Man dau: Gioi thieu vuot ngang neu thiet bi chua xem
 * (hasSeenOnboarding, doc dong bo 1 lan luc mount), khong thi thang Dang nhap. Kem 2 man che do khach (Viec dang mo, Chi tiet
 * viec) - 2026-11-12.
 */
export function AuthStack() {
  const [initialRoute] = useState<keyof AuthStackParamList>(() => (hasSeenOnboarding() ? 'Login' : 'Onboarding'))

  return (
    <Stack.Navigator initialRouteName={initialRoute} screenOptions={{ headerShown: false }}>
      <Stack.Screen name="Onboarding" component={OnboardingScreen} />
      <Stack.Screen name="Login" component={LoginScreen} />
      <Stack.Screen name="Register" component={RegisterScreen} />
      <Stack.Screen name="ForgotPassword" component={ForgotPasswordScreen} />
      <Stack.Screen name="ResetPassword" component={ResetPasswordScreen} />
      <Stack.Screen name="VerifyEmail" component={VerifyEmailScreen} />
      <Stack.Screen name="GuestJobs" component={GuestJobsScreen} options={{ ...GUEST_HEADER, title: 'Việc đang mở' }} />
      <Stack.Screen name="GuestJobDetail" component={GuestJobDetailScreen} options={{ ...GUEST_HEADER, title: 'Chi tiết việc' }} />
    </Stack.Navigator>
  )
}

import { createNativeStackNavigator } from '@react-navigation/native-stack'
import { ForgotPasswordScreen } from '../../features/auth/screens/ForgotPasswordScreen'
import { LoginScreen } from '../../features/auth/screens/LoginScreen'
import { RegisterScreen } from '../../features/auth/screens/RegisterScreen'
import { ResetPasswordScreen } from '../../features/auth/screens/ResetPasswordScreen'
import { VerifyEmailScreen } from '../../features/auth/screens/VerifyEmailScreen'
import type { AuthStackParamList } from './types'

const Stack = createNativeStackNavigator<AuthStackParamList>()

/** Stack cho nguoi chua dang nhap - render khi authStore.session la null. */
export function AuthStack() {
  return (
    <Stack.Navigator initialRouteName="Login" screenOptions={{ headerShown: false }}>
      <Stack.Screen name="Login" component={LoginScreen} />
      <Stack.Screen name="Register" component={RegisterScreen} />
      <Stack.Screen name="ForgotPassword" component={ForgotPasswordScreen} />
      <Stack.Screen name="ResetPassword" component={ResetPasswordScreen} />
      <Stack.Screen name="VerifyEmail" component={VerifyEmailScreen} />
    </Stack.Navigator>
  )
}

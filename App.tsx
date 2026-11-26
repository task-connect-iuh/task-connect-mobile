import {
  BeVietnamPro_400Regular,
  BeVietnamPro_500Medium,
  BeVietnamPro_600SemiBold,
  BeVietnamPro_700Bold,
  BeVietnamPro_800ExtraBold,
  useFonts,
} from '@expo-google-fonts/be-vietnam-pro'
import { NavigationContainer } from '@react-navigation/native'
import { useEffect, useRef, useState } from 'react'
import { ActivityIndicator, View } from 'react-native'
import { SafeAreaProvider } from 'react-native-safe-area-context'
import { RootNavigator } from './src/app/RootNavigator'
import { CallHost } from './src/features/call/CallHost'
import { ToastHost } from './src/components/ToastHost'
import { ConfirmDialogHost } from './src/components/ConfirmDialogHost'
import { refresh } from './src/api/auth'
import { ApiError, SESSION_EXPIRED_MESSAGE } from './src/api/client'
import { clearRefreshToken, getRefreshToken, setRefreshToken } from './src/api/secureStorage'
import { toast } from './src/stores/toastStore'
import { sessionFromTokenResponse, useAuthStore } from './src/stores/authStore'
import { colors } from './src/theme/tokens'

// Ma loi cua ErrorCode.INVALID_REFRESH_TOKEN (refresh token het han/da bi thu hoi) - xem ErrorCode.java.
const INVALID_REFRESH_TOKEN_CODE = 'AUTH-401-INVALID_REFRESH_TOKEN'

export default function App() {
  // Be Vietnam Pro la font bat buoc theo @ds/tokens/fonts.css - cho load xong moi render UI
  // that, tranh nhap nhay font he thong roi nhay sang Be Vietnam Pro giua chung.
  const [fontsLoaded] = useFonts({
    BeVietnamPro_400Regular,
    BeVietnamPro_500Medium,
    BeVietnamPro_600SemiBold,
    BeVietnamPro_700Bold,
    BeVietnamPro_800ExtraBold,
  })

  // Thu khoi phuc phien bang refresh token da luu (expo-secure-store) truoc khi render
  // navigator thuc - tranh nhap nhay man dang nhap trong luc cho ket qua. Khong co token
  // hop le (chua tung dang nhap, hoac token het han/bi thu hoi) la tinh huong BINH THUONG,
  // khong phai loi - chi don gian giu session null roi vao thang AuthStack. Xem OQ-14,
  // docs/OPEN-QUESTIONS.md.
  const [sessionRestoreDone, setSessionRestoreDone] = useState(false)
  const setSession = useAuthStore((state) => state.setSession)
  const startedRef = useRef(false)

  useEffect(() => {
    if (startedRef.current) return
    startedRef.current = true

    let cancelled = false
    ;(async () => {
      const storedToken = await getRefreshToken()
      if (!storedToken) return
      try {
        const tokens = await refresh(storedToken)
        // Backend luon xoay vong (rotate) refresh token o moi lan /auth/refresh - phai luu
        // lai token moi, khong thi lan mo app ke tiep se dung token da bi thu hoi.
        await setRefreshToken(tokens.refreshToken)
        if (!cancelled) {
          setSession(sessionFromTokenResponse(tokens), undefined, tokens.needsPhoneVerification)
        }
      } catch (error) {
        // Token het han/bi thu hoi - giu session null, nguoi dung thay man dang nhap binh thuong. Neu server noi ro token
        // khong con hop le (khac mat mang/loi may chu) thi bao ly do, khong de nguoi dung bi dua ve dang nhap im lang.
        if (error instanceof ApiError && error.code === INVALID_REFRESH_TOKEN_CODE) {
          toast.danger(SESSION_EXPIRED_MESSAGE)
          // Token da chet han - xoa de lan mo app sau khong thu lai va khong bao lai.
          await clearRefreshToken()
        }
      }
    })().finally(() => {
      if (!cancelled) setSessionRestoreDone(true)
    })
    return () => { cancelled = true }
  }, [setSession])

  if (!fontsLoaded || !sessionRestoreDone) {
    return (
      <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.bgApp }}>
        <ActivityIndicator color={colors.brand} />
      </View>
    )
  }

  return (
    <SafeAreaProvider>
      <NavigationContainer>
        <RootNavigator />
      </NavigationContainer>
      <ToastHost />
      <ConfirmDialogHost />
      <CallHost />
    </SafeAreaProvider>
  )
}

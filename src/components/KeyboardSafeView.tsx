import type { ReactNode } from 'react'
import { KeyboardAvoidingView, Platform } from 'react-native'
import type { StyleProp, ViewStyle } from 'react-native'

/** Bao noi dung co o nhap de ban phim khong che input: iOS 'padding', Android 'height' (cung quy uoc voi ScreenContainer).
 *  Dung cho ca man hinh (flex:1) va ben trong Modal - Modal Android la cua so rieng nen khong tu resize theo ban phim. */
export function KeyboardSafeView({ children, style }: { children: ReactNode, style?: StyleProp<ViewStyle> }) {
  return (
    <KeyboardAvoidingView style={[{ flex: 1 }, style]} behavior={Platform.OS === 'ios' ? 'padding' : 'height'}>
      {children}
    </KeyboardAvoidingView>
  )
}

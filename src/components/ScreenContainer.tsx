import type { ReactNode } from 'react'
import { KeyboardAvoidingView, Platform, ScrollView, StyleSheet } from 'react-native'
import { colors, spacing } from '../theme/tokens'

/** Khung man hinh dung chung cho cac man Auth - nen --bg-app (giay am, khong phai trang
 *  tinh), cuon duoc va tranh ban phim che input tren Android/iOS. */
export function ScreenContainer({ children }: { children: ReactNode }) {
  return (
    <KeyboardAvoidingView
      style={styles.flex}
      behavior={Platform.OS === 'ios' ? 'padding' : undefined}
    >
      <ScrollView
        contentContainerStyle={styles.content}
        keyboardShouldPersistTaps="handled"
      >
        {children}
      </ScrollView>
    </KeyboardAvoidingView>
  )
}

const styles = StyleSheet.create({
  flex: { flex: 1, backgroundColor: colors.bgApp },
  content: { flexGrow: 1, justifyContent: 'center', padding: spacing.gutterMobile, gap: spacing.sp4 },
})

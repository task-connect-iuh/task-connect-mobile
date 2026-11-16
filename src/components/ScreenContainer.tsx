import type { ReactNode } from 'react'
import { KeyboardAvoidingView, Platform, ScrollView, StyleSheet, View } from 'react-native'
import { SafeAreaView } from 'react-native-safe-area-context'
import { Logo } from './Logo'
import { colors, spacing } from '../theme/tokens'

/** Khung man hinh dung chung cho cac man Auth - nen --bg-app (giay am, khong phai trang
 *  tinh), cuon duoc va tranh ban phim che input tren Android/iOS. Logo he thong dat co dinh
 *  o goc tren-trai (ngoai vung ScrollView canh giua ben duoi), theo yeu cau nguoi dung
 *  2026-10-19 - tach khoi khoi noi dung chinh thay vi nam lan voi tieu de/form.
 *
 *  Ban phim che input (phat hien 2026-10-19, sua that su o goc re: behavior 'height' +
 *  android.softwareKeyboardLayoutMode: 'resize' trong app.json, thay vi 'undefined' truoc do
 *  chi dua vao mac dinh ngam cua Expo SDK). content giu lai justifyContent: 'center' - khi
 *  noi dung thap hon vung hien thi (form ngan nhu Dang nhap, hoac ban phim dong) se canh
 *  giua cho can doi thay vi dinh sat tren de trong khoang lon ben duoi; khi noi dung cao hon
 *  vung hien thi (form dai nhu Dang ky, hoac ban phim mo thu nho vung hien thi) flexGrow
 *  khong con khong gian thua de canh giua nua, tu dong cuon duoc tu dau nhu binh thuong -
 *  khong can doi sang flex-start nhu thu truoc. */
export function ScreenContainer({ children }: { children: ReactNode }) {
  return (
    <SafeAreaView style={styles.flex} edges={['top', 'left', 'right']}>
      <View style={styles.header}>
        <Logo width={160} />
      </View>
      <KeyboardAvoidingView
        style={styles.flex}
        behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
      >
        <ScrollView
          contentContainerStyle={styles.content}
          keyboardShouldPersistTaps="handled"
        >
          {children}
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  )
}

const styles = StyleSheet.create({
  flex: { flex: 1, backgroundColor: colors.bgApp },
  header: { alignItems: 'flex-start', paddingHorizontal: spacing.gutterMobile, paddingTop: spacing.sp2 },
  content: { flexGrow: 1, justifyContent: 'center', padding: spacing.gutterMobile, gap: spacing.sp4 },
})

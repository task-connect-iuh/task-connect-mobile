import { useState } from 'react'
import { Image, StyleSheet, Text, View } from 'react-native'
import { GoogleSignin, isSuccessResponse, statusCodes } from '@react-native-google-signin/google-signin'
import { confirmGoogleLink, decodeGoogleEmail, loginWithGoogle } from '../../api/auth'
import { ApiError } from '../../api/client'
import type { TokenResponse } from '../../api/auth'
import { Button } from '../../components/Button'
import { Card } from '../../components/Card'
import { colors, spacing, typography } from '../../theme/tokens'

// Mot lan duy nhat cho ca app - GoogleSignin.configure() khong can goi lai moi lan render.
// webClientId PHAI trung GOOGLE_CLIENT_ID backend (GoogleProperties.java) de ID token co dung
// audience - xem EXPO_PUBLIC_GOOGLE_WEB_CLIENT_ID trong .env.
GoogleSignin.configure({
  webClientId: process.env.EXPO_PUBLIC_GOOGLE_WEB_CLIENT_ID,
})

interface GoogleAuthButtonProps {
  /** Dang nhap Google thanh cong (truc tiep hoac sau khi xac nhan lien ket) - man cha tu set
   *  session va dieu huong, giong het nhanh thanh cong cua dang nhap bang mat khau. */
  onSuccess: (tokens: TokenResponse) => void
  /** Loi khong phai "can xac nhan lien ket" (token khong hop le, tai khoan bi khoa...) - man
   *  cha tu quyet dinh hien thi the nao, giong het cach xu ly loi dang nhap mat khau. */
  onError: (error: unknown) => void
  /** "Đăng nhập với Google" (mặc định, dùng ở LoginScreen) hoặc "Đăng ký với Google"
   *  (RegisterScreen) - Google không cho tự đổi chữ trên widget chính thức của họ, nên dùng
   *  nút tự vẽ (Button component) để có tiếng Việt tuỳ ý + bo góc theo token, đánh đổi mất
   *  logo "G" chính thức. */
  label?: string
}

/**
 * Nut "Tiep tuc voi Google" cho mobile, tuong duong GoogleAuthButton.tsx cua task-connect-fe -
 * tu quan ly ca buoc xac nhan lien ket tai khoan khi email trung mot tai khoan mat khau da co
 * san (xem AuthService.loginWithGoogle() o backend). Dung Native Sign-In
 * (@react-native-google-signin/google-signin), khong phai expo-auth-session - xem
 * docs/PROGRESS-MOBILE.md ngay 2026-10-19 ve ly do expo-auth-session khong kha thi trong Expo
 * Go, doi hoi dev build de chay duoc native module nay.
 *
 * Da thu GoogleSigninButton (widget chinh thuc cua Google) nhung bi khoa cung chu theo locale
 * thiet bi, khong doi duoc sang "Đăng nhập với Google"/"Đăng ký với Google" rieng tung man -
 * quay lai dung Button component tu ve (bo goc theo token, giong cac nut khac trong app) theo
 * yeu cau nguoi dung 2026-10-19.
 */
export function GoogleAuthButton({ onSuccess, onError, label = 'Đăng nhập với Google' }: GoogleAuthButtonProps) {
  const [pendingIdToken, setPendingIdToken] = useState<string | null>(null)
  const [pendingEmail, setPendingEmail] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)

  async function handlePress() {
    setBusy(true)
    try {
      await GoogleSignin.hasPlayServices({ showPlayServicesUpdateDialog: true })
      const response = await GoogleSignin.signIn()
      if (!isSuccessResponse(response)) return // nguoi dung tu huy, khong phai loi

      const idToken = response.data.idToken
      if (!idToken) {
        // Google da chon xong tai khoan nhung khong co idToken de goi backend - cung phai
        // signOut() nhu cancelLink()/logout(), khong thi nguoi dung ket "dinh" vao tai khoan
        // nay moi lan bam lai, khong thu lai duoc voi tai khoan khac de kiem tra.
        GoogleSignin.signOut().catch(() => {})
        onError(new Error('Không lấy được idToken từ Google - kiểm tra lại webClientId.'))
        return
      }

      try {
        const tokens = await loginWithGoogle(idToken)
        onSuccess(tokens)
      } catch (err) {
        if (err instanceof ApiError && err.code === 'AUTH-409-GOOGLE_LINK_CONFIRMATION_REQUIRED') {
          // Khong tu goi lai lan nua - cho nguoi dung bam "Liên kết tài khoản" ben duoi.
          setPendingIdToken(idToken)
          setPendingEmail(decodeGoogleEmail(idToken))
        } else {
          onError(err)
        }
      }
    } catch (err) {
      const code = (err as { code?: string })?.code
      if (code !== statusCodes.SIGN_IN_CANCELLED) {
        onError(err)
      }
    } finally {
      setBusy(false)
    }
  }

  async function handleConfirmLink() {
    if (!pendingIdToken) return
    setBusy(true)
    try {
      const tokens = await confirmGoogleLink(pendingIdToken)
      onSuccess(tokens)
    } catch (err) {
      onError(err)
    } finally {
      setBusy(false)
      setPendingIdToken(null)
      setPendingEmail(null)
    }
  }

  function cancelLink() {
    setPendingIdToken(null)
    setPendingEmail(null)
    // Google SDK van coi la "da dang nhap xong" tai khoan vua chon (chi app minh tu choi buoc
    // lien ket) - khong signOut() o day thi lan bam "Tiep tuc voi Google" tiep theo se tu
    // chon lai dung tai khoan nay, khong cho doi sang tai khoan Google khac (phat hien thuc
    // te 2026-10-19, cung goc voi ly do logout() trong api/auth.ts cung phai signOut()).
    GoogleSignin.signOut().catch(() => {})
  }

  if (pendingIdToken) {
    return (
      <Card>
        <View style={styles.confirmGap}>
          <Text style={styles.confirmTitle}>Email này đã có tài khoản</Text>
          <Text style={styles.confirmBody}>
            {pendingEmail ? pendingEmail : 'Email Google này'} đã có tài khoản trên TaskConnect.
            Bạn có muốn bật đăng nhập bằng Google cho tài khoản này không?
          </Text>
          <Button onPress={handleConfirmLink} loading={busy}>Liên kết tài khoản</Button>
          <Button onPress={cancelLink} variant="ghost" disabled={busy}>Hủy bỏ</Button>
        </View>
      </Card>
    )
  }

  return (
    <View style={styles.wrapper}>
      <View style={styles.dividerRow}>
        <View style={styles.dividerLine} />
        <Text style={styles.dividerText}>hoặc</Text>
        <View style={styles.dividerLine} />
      </View>
      <Button
        onPress={handlePress}
        variant="secondary"
        loading={busy}
        icon={(
          <Image
            // eslint-disable-next-line @typescript-eslint/no-require-imports
            source={require('../../../assets/images/google-logo.png')}
            style={styles.googleIcon}
          />
        )}
      >
        {label}
      </Button>
    </View>
  )
}

const styles = StyleSheet.create({
  wrapper: { gap: spacing.sp4 },
  dividerRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.sp4 },
  dividerLine: { flex: 1, height: 1, backgroundColor: colors.border },
  dividerText: { fontFamily: typography.fontCore, fontSize: typography.sm.fontSize, lineHeight: typography.sm.lineHeight, color: colors.textFaint },
  googleIcon: { width: 18, height: 18 },
  confirmGap: { gap: spacing.sp3 },
  confirmTitle: { fontFamily: typography.fontSemibold, fontSize: typography.body.fontSize, lineHeight: typography.body.lineHeight, color: colors.textTitle },
  confirmBody: { fontFamily: typography.fontCore, fontSize: typography.sm.fontSize, lineHeight: typography.sm.lineHeight, color: colors.textBody },
})

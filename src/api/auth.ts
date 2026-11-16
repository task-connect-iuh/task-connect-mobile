import { GoogleSignin } from '@react-native-google-signin/google-signin'
import { apiFetch } from './client'
import { clearRefreshToken, getRefreshToken } from './secureStorage'
import { stopLocationSharing } from '../utils/bookingLocation'

// Khop dung enum that cua backend, xem vn.taskconnect.auth.api.AccountRole/AccountStatus.
export type AccountRole = 'TASK_POSTER' | 'TASKER' | 'ADMIN'
export type AccountStatus = 'UNVERIFIED' | 'ACTIVE' | 'LOCKED' | 'SUSPENDED'

/** Khop TokenResponse that nhan duoc voi X-App: mobile - backend co nhanh rieng tra
 *  refreshToken ngay trong body cho app nay (MobileTokenResponse), khac han admin/client
 *  (van @JsonIgnore, chi qua cookie httpOnly) vi RN khong co cookie jar dung duoc qua lan
 *  tat/mo app. Xem OQ-14, docs/OPEN-QUESTIONS.md. */
export interface TokenResponse {
  accessToken: string
  refreshToken: string
  tokenType: string
  expiresInSeconds: number
  accountId: string
  status: AccountStatus
  roles: AccountRole[]
  needsPhoneVerification: boolean
}

export interface RegisterPayload {
  fullName: string
  email: string
  password: string
  confirmPassword: string
  roles: AccountRole[]
}

/** email: email HOAC so dien thoai dang dia phuong (0xxxxxxxxx) - backend tu nhan dien. */
export interface LoginPayload {
  email: string
  password: string
}

/** register() khong tra token - tai khoan moi tao la UNVERIFIED, phai xac minh OTP roi tu
 *  dang nhap qua login() (backend chan hoan toan login khi UNVERIFIED). */
export function register(payload: RegisterPayload) {
  return apiFetch<void>('/auth/register', { method: 'POST', body: payload })
}

/** Tra ve tu /auth/login khi tai khoan bat xac thuc hai lop qua email - chua co token (V109, giong web). */
export interface TwoFactorChallengeResponse {
  twoFactorRequired: true
  challengeToken: string
  maskedEmail: string
  expiresInSeconds: number
  resendCooldownSeconds: number
}

/** Phan biet ket qua login(): co token ngay, hay can buoc 2 nhap OTP email. */
export function isTwoFactorChallenge(result: TokenResponse | TwoFactorChallengeResponse): result is TwoFactorChallengeResponse {
  return (result as TwoFactorChallengeResponse).twoFactorRequired === true
}

export function login(payload: LoginPayload) {
  return apiFetch<TokenResponse | TwoFactorChallengeResponse>('/auth/login', { method: 'POST', body: payload })
}

/** Buoc 2 dang nhap: doi challengeToken + OTP 6 so gui qua email lay token that. */
export function verifyLoginOtp(challengeToken: string, otp: string) {
  return apiFetch<TokenResponse>('/auth/login/two-factor', { method: 'POST', body: { challengeToken, otp } })
}

/** Gui lai OTP dang nhap buoc 2 - backend tu bo qua neu chua het cooldown 60s. */
export function resendLoginOtp(challengeToken: string) {
  return apiFetch<TwoFactorChallengeResponse>('/auth/login/two-factor/resend', { method: 'POST', body: { challengeToken } })
}

/** Khop SecuritySettingsResponse.java - trang thai bao mat cua chinh minh. */
export interface SecuritySettingsResponse {
  email: string
  phone: string | null
  phoneVerified: boolean
  hasPassword: boolean
  googleLinked: boolean
  twoFactorEnabled: boolean
  loginAlertEnabled: boolean
  createdAt: string
}

export function getSecuritySettings() {
  return apiFetch<SecuritySettingsResponse>('/auth/me/security')
}

/** Bat/tat xac thuc hai lop qua email - bat buoc mat khau hien tai. */
export function updateTwoFactor(enabled: boolean, currentPassword: string) {
  return apiFetch<SecuritySettingsResponse>('/auth/me/two-factor', { method: 'PATCH', body: { enabled, currentPassword } })
}

/** Bat/tat email canh bao khi dang nhap tu thiet bi la - khong can mat khau. */
export function updateLoginAlert(enabled: boolean) {
  return apiFetch<SecuritySettingsResponse>('/auth/me/login-alert', { method: 'PATCH', body: { enabled } })
}

/** Khop AuthSessionResponse.java - 1 thiet bi dang dang nhap. */
export interface AuthSessionResponse {
  sessionId: string
  app: 'client' | 'admin' | 'mobile' | null
  deviceLabel: string
  deviceType: 'DESKTOP' | 'MOBILE' | 'UNKNOWN'
  ipAddress: string | null
  startedAt: string
  lastActiveAt: string
  current: boolean
}

export function listSessions() {
  return apiFetch<AuthSessionResponse[]>('/auth/sessions')
}

/** Dang xuat 1 thiet bi khac. */
export function revokeSession(sessionId: string) {
  return apiFetch<void>(`/auth/sessions/${sessionId}`, { method: 'DELETE' })
}

/** Dang xuat moi thiet bi khac, tra ve so thiet bi vua dang xuat. */
export function revokeOtherSessions() {
  return apiFetch<number>('/auth/sessions/revoke-others', { method: 'POST' })
}

/** Doi mat khau khi da dang nhap - backend thu hoi moi phien, app tu dang xuat sau khi thanh cong. */
export function changePassword(payload: { currentPassword: string, newPassword: string, confirmNewPassword: string }) {
  return apiFetch<void>('/auth/change-password', { method: 'POST', body: payload })
}

/** Dang nhap hoac dang ky bang Google (ID token lay qua @react-native-google-signin/google-signin
 *  voi webClientId - cung mot GOOGLE_CLIENT_ID backend dang verify, xem GoogleTokenVerifierService.java).
 *  Neu email trung mot tai khoan mat khau da co san va chua tung gan Google, backend tra loi
 *  AUTH-409-GOOGLE_LINK_CONFIRMATION_REQUIRED - goi confirmGoogleLink() sau khi nguoi dung xac
 *  nhan, khong tu goi lai loginWithGoogle(). */
export function loginWithGoogle(idToken: string) {
  return apiFetch<TokenResponse>('/auth/google', { method: 'POST', body: { idToken } })
}

/** Xac nhan gan tai khoan Google vao tai khoan mat khau da co san, chi goi sau khi nguoi dung
 *  dong y o man hoi lai (xem GoogleAuthButton.tsx). */
export function confirmGoogleLink(idToken: string) {
  return apiFetch<TokenResponse>('/auth/google/confirm-link', { method: 'POST', body: { idToken } })
}

/** Doc rieng claim "email" tu phan payload cua ID token JWT, chi de hien thi o man hoi lai
 *  lien ket Google - khong verify chu ky (backend da lam viec do), khong dung ket qua nay cho
 *  bat ky quyet dinh nghiep vu nao. Tra null neu token khong dung dinh dang JWT. */
export function decodeGoogleEmail(idToken: string): string | null {
  try {
    const payloadSegment = idToken.split('.')[1]
    const normalized = payloadSegment.replace(/-/g, '+').replace(/_/g, '/')
    const payload = JSON.parse(atob(normalized)) as { email?: string }
    return payload.email ?? null
  } catch {
    return null
  }
}

/** Xoay vong refresh token (goi tu App.tsx luc khoi dong, hoac tu apiFetch khi access
 *  token het han giua chung) - mobile khong co cookie jar dung duoc, phai tu gui lai token
 *  da luu trong expo-secure-store qua body. Xem OQ-14, docs/OPEN-QUESTIONS.md. */
export function refresh(refreshToken: string) {
  return apiFetch<TokenResponse>('/auth/refresh', { method: 'POST', body: { refreshToken } })
}

/** Gui refresh token da luu (qua body - mobile khong co cookie) de backend thu hoi dung
 *  phien, roi LUON xoa token cuc bo sau do bat ke ket qua goi mang, vi dang xuat phai
 *  thanh cong tren thiet bi nay cho du mat mang hay token da het han san. */
export async function logout() {
  const storedToken = await getRefreshToken()
  try {
    await apiFetch<void>('/auth/logout', { method: 'POST', body: { refreshToken: storedToken } })
  } catch {
    // Khong the thu hoi phia server (mat mang, token da het han san...) - van xoa cuc bo ben duoi.
  }
  await clearRefreshToken()
  // Dang xuat giua luc dang di chuyen (MOVING) thi tat ngay chia se vi tri nen - khong de foreground service
  // tiep tuc doc GPS cho 1 phien da ket thuc.
  await stopLocationSharing().catch(() => { /* chua tung chia se - bo qua */ })
  try {
    // Native Google Sign-In SDK tu nho tai khoan da chon o lan dang nhap truoc - khong goi
    // signOut() o day thi lan "Tiep tuc voi Google" tiep theo se tu dang nhap lai dung tai
    // khoan cu, khong hien lai man chon tai khoan (phat hien thuc te 2026-10-19).
    await GoogleSignin.signOut()
  } catch {
    // Khong tung dang nhap qua Google (hoac da signed-out san) - vo hai, bo qua.
  }
}

export function verifyEmail(payload: { email: string, otp: string }) {
  return apiFetch<void>('/auth/verify-email', { method: 'POST', body: payload })
}

export function resendVerification(payload: { email: string }) {
  return apiFetch<{ retryAfterSeconds: number }>('/auth/resend-verification', { method: 'POST', body: payload })
}

export function forgotPassword(payload: { email: string }) {
  return apiFetch<{ retryAfterSeconds: number }>('/auth/forgot-password', { method: 'POST', body: payload })
}

export function resetPassword(payload: { email: string, otp: string, newPassword: string, confirmNewPassword: string }) {
  return apiFetch<void>('/auth/reset-password', { method: 'POST', body: payload })
}

/** Khop /auth/me/phone cua backend - ghi so dien thoai moi sau khi Firebase Phone Auth xac
 *  minh xong (xem PhoneVerificationScreen.tsx). oldFirebaseIdToken chi can khi doi so dang co
 *  san (chua co man hinh do tren mobile), khong can cho luong xac minh lan dau. */
export function updatePhone(phone: string, newFirebaseIdToken: string, oldFirebaseIdToken?: string) {
  return apiFetch<void>('/auth/me/phone', { method: 'PATCH', body: { phone, newFirebaseIdToken, oldFirebaseIdToken } })
}

/** Kiem tra so dien thoai da duoc tai khoan khac dung chua - goi TRUOC khi gui OTP Firebase,
 *  bao loi AUTH-409-PHONE_EXISTS ngay o buoc nhap so thay vi doi den buoc xac minh OTP. */
export function checkPhoneAvailable(phone: string) {
  return apiFetch<void>('/auth/me/phone/check', { method: 'POST', body: { phone } })
}

// Doi email - luong 4 buoc giong web (task-connect-fe/src/api/auth.ts): gui OTP toi email hien tai -> xac minh
// -> nhap email moi (gui OTP rieng toi email do) -> xac minh -> doi that su. Xem EmailChangeModal.tsx.

/** Buoc 1: gui OTP toi email hien tai cua chinh minh. */
export function requestEmailChange() {
  return apiFetch<void>('/auth/me/email-change/request', { method: 'POST' })
}

/** Buoc 2: xac minh OTP da gui toi email hien tai. */
export function verifyOldEmailForChange(otp: string) {
  return apiFetch<void>('/auth/me/email-change/verify-old', { method: 'POST', body: { otp } })
}

/** Buoc 3: nhap email moi, gui OTP rieng toi dia chi do - loi AUTH-409-EMAIL_EXISTS neu da co ai dung email nay. */
export function requestNewEmailForChange(newEmail: string) {
  return apiFetch<void>('/auth/me/email-change/new-email', { method: 'POST', body: { newEmail } })
}

/** Buoc 4 (cuoi): xac minh OTP email moi - thanh cong thi doi email that su, khong thu hoi phien. */
export function confirmEmailChange(otp: string) {
  return apiFetch<void>('/auth/me/email-change/confirm', { method: 'POST', body: { otp } })
}

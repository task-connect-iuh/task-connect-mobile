import { apiFetch } from './client'

// Khop dung enum that cua backend, xem vn.taskconnect.auth.api.AccountRole/AccountStatus.
export type AccountRole = 'TASK_POSTER' | 'TASKER' | 'ADMIN'
export type AccountStatus = 'UNVERIFIED' | 'ACTIVE' | 'LOCKED' | 'SUSPENDED'

/** Khop TokenResponse that - refreshToken khong nam trong body (JsonIgnore, chi qua cookie
 *  httpOnly ma mobile khong dung duoc, xem OQ-14). */
export interface TokenResponse {
  accessToken: string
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

export function login(payload: LoginPayload) {
  return apiFetch<TokenResponse>('/auth/login', { method: 'POST', body: payload })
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

/** Khong co refresh token tren mobile (OQ-14) nen khong co silent logout thu hoi phien - chi
 *  xoa session local, bo qua loi nen khong chan nguoi dung roi app vi mot request logout le. */
export async function logout() {
  try {
    await apiFetch<void>('/auth/logout', { method: 'POST' })
  } catch {
    // Khong co gi de thu hoi phia server (khong gui kem cookie refresh token) - vo hai.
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

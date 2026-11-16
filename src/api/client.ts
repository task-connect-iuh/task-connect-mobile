import { GoogleSignin } from '@react-native-google-signin/google-signin'
import Constants from 'expo-constants'
import { Platform } from 'react-native'
import { sessionFromTokenResponse, useAuthStore } from '../stores/authStore'
import { toast } from '../stores/toastStore'
import { getRefreshToken, setRefreshToken } from './secureStorage'
import type { TokenResponse } from './auth'

// Base URL backend Spring Boot, xem task-connect-be/README.md. Doi qua .env (EXPO_PUBLIC_*
// duoc Expo nap thang vao process.env, khong can babel plugin rieng).
const BASE_URL = process.env.EXPO_PUBLIC_API_BASE_URL ?? 'http://localhost:8080/api/v1'

// Phan biet voi task-connect-fe/task-connect-admin o AuthController.java (APP_HEADER) - backend
// co nhanh rieng cho "mobile": van nhan cookie refresh_token_mobile (vo hai, RN khong dung
// duoc) nhung tra THEM refreshToken ngay trong body, vi RN khong co cookie jar ben vung qua
// lan tat/mo app nhu browser - xem OQ-14, docs/OPEN-QUESTIONS.md.
// X-Device-Name (V109): ten thiet bi hien o Cai dat -> Tai khoan & bao mat -> "Thiet bi dang dang nhap". Chi giu ky
// tu ASCII in duoc vi header HTTP khong nhan ky tu ngoai Latin-1 (ten may tieng Viet se lam fetch loi).
function deviceNameHeader(): string {
  const os = Platform.OS === 'ios' ? 'iOS' : Platform.OS === 'android' ? 'Android' : Platform.OS
  const raw = (Constants.deviceName ?? '').replace(/[^\x20-\x7E]/g, '').trim().slice(0, 80)
  return raw ? `${raw} (${os})` : `TaskConnect app (${os})`
}
const APP_HEADER = { 'X-App': 'mobile', 'X-Device-Name': deviceNameHeader() }

// Ma loi co dinh cua JwtAuthenticationEntryPoint khi access token het han/thieu/sai - rieng
// biet voi AUTH-401-INVALID_CREDENTIALS (sai mat khau) hay AUTH-401-INVALID_REFRESH_TOKEN
// (refresh token het han), dung de nhan dien dung tinh huong "can xoay vong access token"
// (giong task-connect-fe/src/api/client.ts), tranh goi refresh nham khi 401 vi ly do khac.
const ACCESS_TOKEN_EXPIRED_CODE = 'COMMON-401-UNAUTHENTICATED'
const REFRESH_PATH = '/auth/refresh'

// Thong bao khi phien bi ket thuc ngoai y muon nguoi dung (dung chung voi App.tsx luc khoi dong lai app).
export const SESSION_EXPIRED_MESSAGE = 'Phiên đăng nhập đã hết hạn hoặc đã bị đăng xuất từ thiết bị khác. Hãy đăng nhập lại.'

// Gop cac 401 xay ra cung luc (vd nhieu request song song ngay sau khi mo app) thanh 1 lan
// goi /auth/refresh duy nhat - giong task-connect-fe/src/api/client.ts. Goi fetch truc tiep
// (khong qua apiFetch/api/auth.ts) de tranh import vong giua client.ts va auth.ts.
let refreshPromise: Promise<boolean> | null = null

async function refreshSession(): Promise<boolean> {
  if (!refreshPromise) {
    refreshPromise = (async () => {
      const storedToken = await getRefreshToken()
      if (!storedToken) return false
      try {
        const response = await fetch(BASE_URL + REFRESH_PATH, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', ...APP_HEADER },
          body: JSON.stringify({ refreshToken: storedToken }),
        })
        const payload: ApiEnvelope<TokenResponse> | null = await response.json().catch(() => null)
        if (!response.ok || payload?.success === false || !payload?.data) {
          return false
        }
        const tokens = payload.data
        await setRefreshToken(tokens.refreshToken)
        const currentRole = useAuthStore.getState().activeRole
        useAuthStore.getState().setSession(
          sessionFromTokenResponse(tokens), currentRole ?? undefined, tokens.needsPhoneVerification,
        )
        return true
      } catch {
        return false
      }
    })().finally(() => {
      refreshPromise = null
    })
  }
  return refreshPromise
}

interface ApiEnvelope<T> {
  success: boolean
  data?: T
  message?: string
  errorCode?: string
  code?: string
  timestamp?: string
}

/**
 * Loi API chuan hoa tu ApiResponse cua backend (common/response/ApiResponse.java,
 * xem 16-api-contract.md): { success:false, message, data, errorCode, timestamp }.
 */
export class ApiError extends Error {
  code?: string
  details?: unknown

  constructor(message: string, code?: string, details?: unknown) {
    super(message)
    this.name = 'ApiError'
    this.code = code
    this.details = details
  }
}

interface ApiFetchOptions extends Omit<RequestInit, 'body'> {
  method?: string
  body?: unknown
}

/**
 * Goi mot endpoint REST, tu dinh JWT, tra ve truong "data" da mo ApiResponse.
 *
 * Neu access token het han giua chung (loi ACCESS_TOKEN_EXPIRED_CODE), tu xoay vong qua
 * refresh token (luu trong expo-secure-store) roi thu lai request 1 lan - giong
 * task-connect-fe/api/client.ts. _retried chi danh cho lan goi lai noi bo, khong dung tu
 * ben ngoai.
 */
export async function apiFetch<T = unknown>(
  path: string,
  { method = 'GET', body, headers, ...rest }: ApiFetchOptions = {},
  _retried = false,
): Promise<T> {
  const accessToken = useAuthStore.getState().session?.accessToken

  const response = await fetch(BASE_URL + path, {
    method,
    headers: {
      'Content-Type': 'application/json',
      ...APP_HEADER,
      ...(accessToken ? { Authorization: `Bearer ${accessToken}` } : {}),
      ...headers,
    },
    body: body !== undefined ? JSON.stringify(body) : undefined,
    ...rest,
  })

  const payload: ApiEnvelope<T> | null = response.status === 204
    ? null
    : await response.json().catch(() => null)

  // Chi thu refresh khi dang co session (tuc la vua co access token nhung bi tu choi) va
  // dung la loi "access token het han" (khong nham voi sai mat khau/refresh token het han).
  if (response.status === 401 && !_retried && payload?.errorCode === ACCESS_TOKEN_EXPIRED_CODE
      && useAuthStore.getState().session) {
    const refreshed = await refreshSession()
    if (refreshed) {
      return apiFetch<T>(path, { method, body, headers, ...rest }, true)
    }
  }

  if (response.status === 401 && useAuthStore.getState().session) {
    useAuthStore.getState().expireSession()
    // Bao cho nguoi dung biet vi sao bi dua ve man dang nhap (het han, hoac bi dang xuat tu thiet bi khac) - giong banner
    // "Phien dang nhap da het han" cua web. Chi khi dung la token bi tu choi, khong nham voi 401 khac (sai mat khau...).
    if (payload?.errorCode === ACCESS_TOKEN_EXPIRED_CODE) {
      toast.danger(SESSION_EXPIRED_MESSAGE)
    }
    // Dong bo voi logout()/cancelLink() trong luong Google (xem api/auth.ts) - phien tu het
    // han cung phai coi la "da ket thuc phien dang nhap", khong de Google SDK tu dinh vao
    // tai khoan cu lan sau, theo yeu cau nguoi dung 2026-10-19 (luon hien lai man chon tai
    // khoan, kha ca khi khong phai nguoi dung chu dong dang xuat).
    GoogleSignin.signOut().catch(() => {})
  }

  if (!response.ok || payload?.success === false) {
    throw new ApiError(
      payload?.message || `Yeu cau that bai (HTTP ${response.status}).`,
      payload?.errorCode || payload?.code,
      payload?.data,
    )
  }

  return payload?.data as T
}

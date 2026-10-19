import { useAuthStore } from '../stores/authStore'

// Base URL backend Spring Boot, xem task-connect-be/README.md. Doi qua .env (EXPO_PUBLIC_*
// duoc Expo nap thang vao process.env, khong can babel plugin rieng).
const BASE_URL = process.env.EXPO_PUBLIC_API_BASE_URL ?? 'http://localhost:8080/api/v1'

// Phan biet voi task-connect-fe/task-connect-admin o AuthController.java (APP_HEADER) - backend
// hien chi nhan dien "admin"/"client", gia tri la se tu roi ve "client". Refresh token van
// phat qua cookie httpOnly tren ten "refresh_token_client" nhu web, nhung mobile khong co cookie
// jar de dung duoc - xem OQ-14, docs/OPEN-QUESTIONS.md. Chua doi gia tri nay thanh "mobile" vi
// backend chua co nhanh xu ly rieng, doi "mobile" luc nay se chi lam mat luon cookie "client".
const APP_HEADER = { 'X-App': 'client' }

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
 * Khac task-connect-fe/api/client.ts: KHONG tu xoay vong access token het han qua refresh
 * token (khong co co che nhan refresh token tren mobile hien tai, xem OQ-14) - 401 het han
 * chi dang xuat ngay, nguoi dung phai dang nhap lai.
 */
export async function apiFetch<T = unknown>(path: string, { method = 'GET', body, headers, ...rest }: ApiFetchOptions = {}): Promise<T> {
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

  if (response.status === 401 && useAuthStore.getState().session) {
    useAuthStore.getState().expireSession()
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

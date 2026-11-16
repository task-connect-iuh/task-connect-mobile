import * as SecureStore from 'expo-secure-store'

// Key rieng, khong chung namespace voi bat ky du lieu khac - chi chua DUY NHAT refresh
// token. SecureStore dung Keychain (iOS) / Keystore (Android), khong phai AsyncStorage -
// bat buoc cho du lieu nhay cam nhu refresh token (xem OQ-14, docs/OPEN-QUESTIONS.md).
const REFRESH_TOKEN_KEY = 'tc_refresh_token'

/** Doc refresh token da luu, hoac null neu chua tung dang nhap / da bi xoa. */
export function getRefreshToken(): Promise<string | null> {
  return SecureStore.getItemAsync(REFRESH_TOKEN_KEY)
}

/** Luu/ghi de refresh token moi - goi ngay sau moi lan nhan TokenResponse (login, Google,
 *  refresh) vi backend luon xoay vong (rotate) token o moi lan cap. */
export function setRefreshToken(token: string): Promise<void> {
  return SecureStore.setItemAsync(REFRESH_TOKEN_KEY, token)
}

/** Xoa refresh token - goi khi logout() hoac khi refresh boot-time phat hien token da
 *  het han/bi thu hoi (khong con gi de giu lai cuc bo). */
export function clearRefreshToken(): Promise<void> {
  return SecureStore.deleteItemAsync(REFRESH_TOKEN_KEY)
}

// Vai tro dang xem (Poster/Tasker) cua tung tai khoan - chi la tuy chon giao dien, khong nhay
// cam, nhung dung SecureStore cho tien vi da co san (khong them native module/AsyncStorage,
// khong phai build lai APK). Dung ban dong bo (getItem/setItem) vi authStore.setSession la
// ham dong bo. Khoa theo accountId, KHONG bi xoa luc logout() - de dang nhap lai van vao dung
// vai tro cu. SecureStore chi cho phep ky tu chu/so/"."/"-"/"_" trong khoa, accountId la UUID nen hop le.
const ACTIVE_ROLE_KEY_PREFIX = 'tc_active_role.'

/** Doc vai tro da nho cua tai khoan (chua kiem tra co con hop le hay khong), hoac null. */
export function getStoredActiveRole(accountId: string): string | null {
  try {
    return SecureStore.getItem(ACTIVE_ROLE_KEY_PREFIX + accountId)
  } catch {
    return null
  }
}

/** Nho vai tro dang xem cua tai khoan - loi ghi khong duoc phep lam hong luong dang nhap. */
export function setStoredActiveRole(accountId: string, role: string): void {
  try {
    SecureStore.setItem(ACTIVE_ROLE_KEY_PREFIX + accountId, role)
  } catch {
    // Bo qua - day chi la tuy chon UI.
  }
}

// Da xem man gioi thieu vuot ngang (OnboardingScreen, 2026-11-12) hay chua - chi la co giao dien, khong nhay cam, dung
// SecureStore cung ly do voi vai tro dang xem o tren (co san, khong them native module/AsyncStorage, khong build lai APK).
// Theo THIET BI, khong theo tai khoan, va KHONG xoa khi logout - chi hien 1 lan dau mo app.
const ONBOARDING_SEEN_KEY = 'tc_onboarding_seen'

/** True neu thiet bi nay da xem (hoac bo qua) man gioi thieu. Loi doc coi nhu da xem - khong chan nguoi dung o man gioi thieu. */
export function hasSeenOnboarding(): boolean {
  try {
    return SecureStore.getItem(ONBOARDING_SEEN_KEY) === '1'
  } catch {
    return true
  }
}

/** Danh dau da xem man gioi thieu - loi ghi bo qua (lan mo sau hien lai cung khong sao). */
export function markOnboardingSeen(): void {
  try {
    SecureStore.setItem(ONBOARDING_SEEN_KEY, '1')
  } catch {
    // Bo qua - day chi la tuy chon UI.
  }
}

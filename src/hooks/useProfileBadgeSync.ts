import { useCallback, useEffect } from 'react'
import { AppState } from 'react-native'
import { getMyProfile, getMySkills } from '../api/users'
import { useAuthStore } from '../stores/authStore'
import { useNotificationStore } from '../stores/notificationStore'
import { useProfileBadgeStore } from '../stores/profileBadgeStore'

// Push lam doi trang thai KYC/chung chi - tai lai de badge cap nhat ma khong can mo lai app.
const PROFILE_BADGE_PUSH_TYPES = new Set(['KYC_APPROVED', 'KYC_REJECTED', 'CERTIFICATION_APPROVED', 'CERTIFICATION_REJECTED'])

/**
 * Giu badge "!" o tab Ho so cua Tasker dung (2026-11-04) - port effect badge Ho so trong
 * AppShell.tsx (web). Doc kycStatus tu GET /users/me (nguon duy nhat tra NOT_SUBMITTED) va danh
 * sach ky nang; tai lai khi dang nhap, khi co push KYC/chung chi duoc duyet hoac tu choi, va khi app quay lai tu
 * nen. Dang xuat thi xoa. Mount 1 lan o TaskerTabs.
 */
export function useProfileBadgeSync() {
  const loggedIn = useAuthStore((state) => !!state.session)
  const lastPush = useNotificationStore((state) => state.lastPush)

  const refresh = useCallback(() => {
    const store = useProfileBadgeStore.getState()
    getMyProfile().then((profile) => store.setKycStatus(profile.kycStatus)).catch(() => {})
    getMySkills().then((skills) => store.setSkills(skills)).catch(() => {})
  }, [])

  useEffect(() => {
    if (loggedIn) {
      refresh()
    } else {
      useProfileBadgeStore.getState().setKycStatus(null)
      useProfileBadgeStore.getState().setSkills(null)
    }
  }, [loggedIn, refresh])

  useEffect(() => {
    if (loggedIn && lastPush && PROFILE_BADGE_PUSH_TYPES.has(lastPush.type)) refresh()
  }, [loggedIn, lastPush, refresh])

  // App quay lai tu nen (vd vua nop KYC/chung chi tren web) - doc lai de badge khong giu trang thai cu.
  useEffect(() => {
    if (!loggedIn) return undefined
    const sub = AppState.addEventListener('change', (state) => { if (state === 'active') refresh() })
    return () => sub.remove()
  }, [loggedIn, refresh])
}

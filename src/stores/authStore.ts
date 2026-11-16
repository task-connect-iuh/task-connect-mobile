import { create } from 'zustand'
import type { AccountRole, AccountStatus, TokenResponse } from '../api/auth'
import { getStoredActiveRole, setStoredActiveRole } from '../api/secureStorage'

// 3 vai tro theo dung tu vung nghiep vu, xem 01-domain-glossary.md.
export type Role = 'poster' | 'tasker' | 'admin'

export interface Session {
  accessToken: string
  account: {
    id: string
    status: AccountStatus
    roles: Role[]
  }
}

interface AuthState {
  session: Session | null
  activeRole: Role | null
  needsPhoneVerification: boolean
  setSession: (session: Session | null, activeRole?: Role, needsPhoneVerification?: boolean) => void
  setActiveRole: (activeRole: Role) => void
  clearPhoneVerificationGate: () => void
  logout: () => void
  expireSession: () => void
}

const ROLE_MAP: Record<AccountRole, Role> = {
  TASK_POSTER: 'poster',
  TASKER: 'tasker',
  ADMIN: 'admin',
}

/** Doc vai tro da nho cua tai khoan, chi tra ve neu tai khoan van con giu vai tro do. */
function readPersistedActiveRole(session: Session): Role | null {
  const stored = getStoredActiveRole(session.account.id)
  return stored === 'poster' || stored === 'tasker' || stored === 'admin'
    ? (session.account.roles.includes(stored) ? stored : null)
    : null
}

/** Chuyen TokenResponse tu backend thanh Session dung trong store. */
export function sessionFromTokenResponse(tokens: TokenResponse): Session {
  return {
    accessToken: tokens.accessToken,
    account: {
      id: tokens.accountId,
      status: tokens.status,
      roles: tokens.roles.map((role) => ROLE_MAP[role]),
    },
  }
}

// Phien dang nhap va vai tro dang hoat dong. Chi song trong bo nho (khong AsyncStorage) -
// co chu dich, giong task-connect-fe: accessToken song ngan nen khong can luu ben vung.
// Refresh token (song lau) duoc luu rieng trong expo-secure-store (api/secureStorage.ts),
// KHONG nam trong store nay. App.tsx tu doc token do va goi refresh() luc khoi dong de
// dung lai Session truoc khi render navigator thuc - xem OQ-14, docs/OPEN-QUESTIONS.md.
export const useAuthStore = create<AuthState>((set) => ({
  session: null,
  activeRole: null,
  needsPhoneVerification: false,

  setSession: (session, activeRole, needsPhoneVerification) => {
    // Thu tu uu tien (giong web): (1) activeRole truyen vao (refresh giua phien giu vai tro
    // dang co), (2) vai tro da nho cua tai khoan nay (qua lan mo lai app, dang xuat/dang nhap
    // lai), (3) mac dinh Poster - chi roi ve roles[0] khi tai khoan khong co Poster.
    const resolvedRole = activeRole
      ?? (session ? readPersistedActiveRole(session) : null)
      ?? (session?.account.roles.includes('poster') ? 'poster' : session?.account.roles[0])
      ?? null
    if (session && resolvedRole) setStoredActiveRole(session.account.id, resolvedRole)
    set({ session, activeRole: resolvedRole, needsPhoneVerification: !!needsPhoneVerification })
  },

  setActiveRole: (activeRole) => {
    const accountId = useAuthStore.getState().session?.account.id
    if (accountId) setStoredActiveRole(accountId, activeRole)
    set({ activeRole })
  },
  clearPhoneVerificationGate: () => set({ needsPhoneVerification: false }),

  logout: () => set({ session: null, activeRole: null, needsPhoneVerification: false }),
  expireSession: () => set({ session: null, activeRole: null, needsPhoneVerification: false }),
}))

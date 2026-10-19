import { create } from 'zustand'
import type { AccountRole, AccountStatus, TokenResponse } from '../api/auth'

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
// khac web, mobile hien KHONG khoi phuc phien qua lan tat/mo lai app vi refresh token cua
// backend chi phat qua cookie httpOnly (xem OQ-14, docs/OPEN-QUESTIONS.md). Nguoi dung phai
// dang nhap lai moi lan mo app cho den khi OQ-14 duoc chot.
export const useAuthStore = create<AuthState>((set) => ({
  session: null,
  activeRole: null,
  needsPhoneVerification: false,

  setSession: (session, activeRole, needsPhoneVerification) => {
    // Mac dinh vao vai tro Poster sau dang nhap (giong quy uoc web) - tai khoan tu dang ky
    // luon co ca 2 vai tro, chon vai tro dang hoat dong that su la viec cua man hinh khac.
    const resolvedRole = activeRole
      ?? (session?.account.roles.includes('poster') ? 'poster' : session?.account.roles[0])
      ?? null
    set({ session, activeRole: resolvedRole, needsPhoneVerification: !!needsPhoneVerification })
  },

  setActiveRole: (activeRole) => set({ activeRole }),
  clearPhoneVerificationGate: () => set({ needsPhoneVerification: false }),

  logout: () => set({ session: null, activeRole: null, needsPhoneVerification: false }),
  expireSession: () => set({ session: null, activeRole: null, needsPhoneVerification: false }),
}))

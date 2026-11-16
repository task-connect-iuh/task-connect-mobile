import { create } from 'zustand'

// Doi ung useToastStore.ts cua web (task-connect-fe) - cung 3 tone, cung API pushToast(tone, message).
export type ToastTone = 'success' | 'danger' | 'money'

export interface ToastItem {
  id: number
  tone: ToastTone
  message: string
}

interface ToastState {
  toasts: ToastItem[]
  /** So ToastHost "nhung" (mount ben trong RN Modal) dang mo - > 0 thi host goc tam an de khong hien trung 2 lan. */
  embeddedHosts: number
  pushToast: (tone: ToastTone, message: string) => void
  dismissToast: (id: number) => void
  setEmbeddedHosts: (delta: number) => void
}

// Thoi gian toast tu bien mat - lua chon UX, khop TOAST_DURATION_MS cua web, khong phai nguong nghiep vu.
const TOAST_DURATION_MS = 4000

// Toi da bao nhieu toast cung luc tren man hinh nho - toast cu nhat bi day ra khi vuot (web co the xep thoai mai
// vi man hinh rong, mobile gioi han de khong che noi dung).
const MAX_VISIBLE_TOASTS = 3

let nextToastId = 0

// Store toan cuc (thong bao thoang qua) - dat ngoai component de toast song sot qua navigation.navigate()/popTo()
// (man phat toast unmount ngay sau khi dieu huong), ToastHost mount rieng o App.tsx nen khong bi unmount theo.
// Goi ngoai React duoc: useToastStore.getState().pushToast('success', '...').
export const useToastStore = create<ToastState>((set, get) => ({
  toasts: [],
  embeddedHosts: 0,

  setEmbeddedHosts: (delta) => set((state) => ({ embeddedHosts: Math.max(0, state.embeddedHosts + delta) })),

  pushToast: (tone, message) => {
    const id = nextToastId++
    set((state) => ({ toasts: [...state.toasts, { id, tone, message }].slice(-MAX_VISIBLE_TOASTS) }))
    setTimeout(() => get().dismissToast(id), TOAST_DURATION_MS)
  },

  dismissToast: (id) => set((state) => ({ toasts: state.toasts.filter((toast) => toast.id !== id) })),
}))

/** Viet tat goi toast ngoai component (khoi lap lai useToastStore.getState().pushToast o moi cho goi). */
export const toast = {
  success: (message: string) => useToastStore.getState().pushToast('success', message),
  danger: (message: string) => useToastStore.getState().pushToast('danger', message),
  money: (message: string) => useToastStore.getState().pushToast('money', message),
}

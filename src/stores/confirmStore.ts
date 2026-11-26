import { create } from 'zustand'

// Thay RNAlert.alert() (hop thoai mac dinh he dieu hanh, khong giong giao dien TaskConnect) bang
// 1 dialog tuy bien dung chung - nguoi dung bao 2026-11-26 thay giao dien mac dinh nhin "qua he
// thong khac, khong giong app". Giu nguyen HINH DANG tham so cua Alert.alert (title, message,
// buttons, options) de thay the tai moi noi goi chi can doi ten ham, khong phai viet lai logic.

export type ConfirmButtonStyle = 'default' | 'cancel' | 'destructive'

export interface ConfirmButton {
  text: string
  style?: ConfirmButtonStyle
  onPress?: () => void
}

export interface ConfirmOptions {
  cancelable?: boolean
  onDismiss?: () => void
}

interface ConfirmDialogState {
  title: string
  message?: string
  buttons: ConfirmButton[]
  cancelable: boolean
  onDismiss?: () => void
}

interface ConfirmState {
  dialog: ConfirmDialogState | null
  show: (dialog: ConfirmDialogState) => void
  hide: () => void
}

// Store toan cuc giong useToastStore - ConfirmDialogHost mount 1 lan o App.tsx, goi duoc ngoai
// component qua confirmAlert() ben duoi.
export const useConfirmStore = create<ConfirmState>((set) => ({
  dialog: null,
  show: (dialog) => set({ dialog }),
  hide: () => set({ dialog: null }),
}))

/** Thay the truc tiep cho RNAlert.alert(title, message, buttons, options) - xem ConfirmDialogHost.tsx. */
export function confirmAlert(
  title: string,
  message?: string,
  buttons: ConfirmButton[] = [{ text: 'OK' }],
  options?: ConfirmOptions,
) {
  useConfirmStore.getState().show({
    title,
    message,
    buttons,
    cancelable: options?.cancelable ?? true,
    onDismiss: options?.onDismiss,
  })
}

import { Modal, StyleSheet, Text, View } from 'react-native'
import { Pressable } from './Pressable'
import { useConfirmStore } from '../stores/confirmStore'
import type { ConfirmButton } from '../stores/confirmStore'
import { Button } from './Button'
import { borderWidth, colors, radius, spacing, typography } from '../theme/tokens'

// 'cancel' -> ghost (giong nut "De sau"/"Dong" cua ConfirmSheet trong ChatSheets.tsx), 'destructive'
// -> danger. Con lai: dialog 2 lua chon (1 cancel + 1 hanh dong) thi hanh dong la primary; dialog
// nhieu lua chon ngang hang (vd chon phuong thuc thanh toan) thi CHI lua chon CUOI cung (thuong la
// phuong an duoc khuyen nghi) la primary, may lua chon con lai la secondary - khop quy uoc
// PaymentMethodSheet() da co san trong ChatSheets.tsx (FEE_ONLY=secondary, FULL_ESCROW=primary).
function variantFor(button: ConfirmButton, isLastNonCancel: boolean): 'primary' | 'danger' | 'ghost' | 'secondary' {
  if (button.style === 'cancel') return 'ghost'
  if (button.style === 'destructive') return 'danger'
  return isLastNonCancel ? 'primary' : 'secondary'
}

/**
 * Dialog xac nhan dung chung toan app - mount 1 lan o App.tsx (ngang ToastHost), goi qua
 * confirmAlert() (stores/confirmStore.ts) thay cho RNAlert.alert() mac dinh he dieu hanh. Nguoi
 * dung bao 2026-11-26: cac hop thoai xac nhan (chon Tasker, xac nhan hoan tat, huy lich hen...)
 * nhin khac han giao dien TaskConnect vi la Alert goc cua Android/iOS.
 */
export function ConfirmDialogHost() {
  const dialog = useConfirmStore((state) => state.dialog)
  const hide = useConfirmStore.getState().hide

  if (!dialog) return null

  // Hanh dong chinh len tren, nut 'cancel' xep cuoi cung - khop thu tu Button trong ConfirmSheet
  // (ChatSheets.tsx): confirm truoc, "Huy"/"De sau" sau, bat ke thu tu mang buttons truyen vao.
  const ordered = [...dialog.buttons].map((b, i) => ({ b, i })).sort((x, y) => {
    const xCancel = x.b.style === 'cancel' ? 1 : 0
    const yCancel = y.b.style === 'cancel' ? 1 : 0
    return xCancel - yCancel || x.i - y.i
  })
  const lastNonCancelIndex = dialog.buttons.reduce((last, b, i) => (b.style !== 'cancel' ? i : last), -1)

  const dismiss = () => {
    if (!dialog.cancelable) return
    hide()
    dialog.onDismiss?.()
  }

  const press = (button: ConfirmButton) => {
    hide()
    button.onPress?.()
  }

  return (
    <Modal visible transparent animationType="fade" onRequestClose={dismiss}>
      <Pressable noFeedback style={styles.backdrop} onPress={dismiss}>
        <Pressable noFeedback style={styles.card} onPress={(e) => e.stopPropagation()}>
          <Text style={styles.title}>{dialog.title}</Text>
          {dialog.message ? <Text style={styles.message}>{dialog.message}</Text> : null}
          <View style={styles.actions}>
            {ordered.map(({ b: button, i: index }) => (
              <Button key={`${button.text}-${index}`} variant={variantFor(button, index === lastNonCancelIndex)} onPress={() => press(button)}>
                {button.text}
              </Button>
            ))}
          </View>
        </Pressable>
      </Pressable>
    </Modal>
  )
}

const styles = StyleSheet.create({
  backdrop: {
    flex: 1,
    backgroundColor: 'rgba(20,32,28,0.45)',
    alignItems: 'center',
    justifyContent: 'center',
    padding: spacing.gutterMobile,
  },
  card: {
    width: '100%',
    maxWidth: 420,
    backgroundColor: colors.surfaceCard,
    borderRadius: radius.lg,
    borderWidth: borderWidth.base,
    borderColor: colors.border,
    padding: spacing.sp5,
    gap: spacing.sp4,
  },
  title: {
    fontFamily: typography.fontBold,
    fontSize: typography.h3.fontSize,
    lineHeight: typography.h3.lineHeight,
    letterSpacing: typography.h3.letterSpacing,
    color: colors.textTitle,
  },
  message: {
    fontFamily: typography.fontCore,
    fontSize: typography.body.fontSize,
    lineHeight: typography.body.lineHeight,
    color: colors.textBody,
  },
  actions: { gap: spacing.sp3 },
})

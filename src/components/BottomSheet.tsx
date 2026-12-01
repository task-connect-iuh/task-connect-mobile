import type { ReactNode } from 'react'
import { Modal, ScrollView, StyleSheet, Text, View } from 'react-native'
import { Pressable } from './Pressable'
import { Feather } from '@expo/vector-icons'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import { borderWidth, colors, radius, spacing, typography } from '../theme/tokens'
import { KeyboardSafeView } from './KeyboardSafeView'
import { ToastHost } from './ToastHost'

interface BottomSheetProps {
  visible: boolean
  title?: string
  onClose: () => void
  children: ReactNode
}

/** Tam duoi man hinh (modal) dung chung cho cac thao tac phu cua chat - cham ra ngoai hoac bam X de dong. */
export function BottomSheet({ visible, title, onClose, children }: BottomSheetProps) {
  const insets = useSafeAreaInsets()
  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={onClose}>
      <KeyboardSafeView style={styles.root}>
        <Pressable noFeedback style={styles.backdrop} onPress={onClose} />
        <View style={[styles.sheet, { paddingBottom: insets.bottom + spacing.sp4 }]}>
          <View style={styles.header}>
            <Text style={styles.title} numberOfLines={1}>{title ?? ''}</Text>
            <Pressable onPress={onClose} hitSlop={12} accessibilityLabel="Đóng">
              <Feather name="x" size={22} color={colors.textMuted} />
            </Pressable>
          </View>
          <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={styles.body}>
            {children}
          </ScrollView>
        </View>
        <ToastHost embedded />
      </KeyboardSafeView>
    </Modal>
  )
}

interface SheetActionProps {
  icon: keyof typeof Feather.glyphMap
  label: string
  tone?: 'danger'
  onPress: () => void
  disabled?: boolean
}

/** 1 dong hanh dong trong BottomSheet. */
export function SheetAction({ icon, label, tone, onPress, disabled }: SheetActionProps) {
  const color = tone === 'danger' ? colors.danger : colors.textBody
  return (
    <Pressable
      onPress={onPress}
      disabled={disabled}
      style={({ pressed }) => [styles.action, pressed && styles.actionPressed, disabled && { opacity: 0.5 }]}
    >
      <Feather name={icon} size={20} color={color} />
      <Text style={[styles.actionLabel, { color }]}>{label}</Text>
    </Pressable>
  )
}

const styles = StyleSheet.create({
  root: { flex: 1, justifyContent: 'flex-end' },
  backdrop: { ...StyleSheet.absoluteFill, backgroundColor: 'rgba(20,32,28,0.45)' },
  sheet: {
    backgroundColor: colors.surfaceCard,
    borderTopLeftRadius: radius.xl,
    borderTopRightRadius: radius.xl,
    borderWidth: borderWidth.base,
    borderBottomWidth: 0,
    borderColor: colors.border,
    maxHeight: '85%',
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: spacing.sp4,
    paddingVertical: spacing.sp3,
    borderBottomWidth: borderWidth.hair,
    borderBottomColor: colors.borderSubtle,
  },
  title: { flex: 1, fontFamily: typography.fontBold, fontSize: typography.h3.fontSize, lineHeight: typography.h3.lineHeight, letterSpacing: typography.h3.letterSpacing, color: colors.textTitle },
  body: { padding: spacing.sp4, gap: spacing.sp3 },
  action: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sp3,
    minHeight: spacing.tapMin,
    paddingHorizontal: spacing.sp3,
    borderRadius: radius.md,
  },
  actionPressed: { backgroundColor: colors.bgSunken },
  actionLabel: { fontFamily: typography.fontMedium, fontSize: typography.body.fontSize, lineHeight: typography.body.lineHeight },
})

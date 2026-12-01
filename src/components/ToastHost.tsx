import { useEffect, useRef } from 'react'
import { Animated, Easing, StyleSheet, Text, View } from 'react-native'
import { Pressable } from './Pressable'
import { Feather } from '@expo/vector-icons'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import { useToastStore } from '../stores/toastStore'
import type { ToastItem, ToastTone } from '../stores/toastStore'
import { borderWidth, colors, radius, spacing, typography } from '../theme/tokens'

type IconName = keyof typeof Feather.glyphMap

// Khop Toast.jsx cua @ds: nen inverse (teal dam) + vien teal-700, icon mau theo tone (success teal-200,
// danger clay-100, money = --money). Icon theo tone cung map voi DS (check-check / octagon-alert / hand-coins).
const TONE_STYLE: Record<ToastTone, { icon: IconName, fg: string }> = {
  success: { icon: 'check-circle', fg: colors.teal200 },
  danger: { icon: 'alert-octagon', fg: colors.clay100 },
  money: { icon: 'dollar-sign', fg: colors.money },
}

// Thoi luong hieu ung vao (ms) - tuong ung --dur cua DS (chuyen dong chi de bao thay doi trang thai).
const ENTER_MS = 200

/** Mot toast: truot xuong + hien dan khi mount, bam de dong ngay (khop onClick dismiss cua web). */
function ToastCard({ item, onDismiss }: { item: ToastItem, onDismiss: (id: number) => void }) {
  const progress = useRef(new Animated.Value(0)).current
  const tone = TONE_STYLE[item.tone]

  useEffect(() => {
    Animated.timing(progress, { toValue: 1, duration: ENTER_MS, easing: Easing.out(Easing.cubic), useNativeDriver: true }).start()
  }, [progress])

  return (
    <Animated.View
      style={{
        opacity: progress,
        transform: [{ translateY: progress.interpolate({ inputRange: [0, 1], outputRange: [-12, 0] }) }],
      }}
    >
      <Pressable
        accessibilityRole="alert"
        accessibilityLabel={item.message}
        onPress={() => onDismiss(item.id)}
        style={styles.card}
      >
        <Feather name={tone.icon} size={18} color={tone.fg} />
        <Text style={styles.text}>{item.message}</Text>
      </Pressable>
    </Animated.View>
  )
}

/**
 * Khoi toast toan cuc, co dinh o phia tren man hinh (duoi status bar) - doi ung ToastContainer.tsx cua web.
 * Mount MOT LAN o App.tsx (trong SafeAreaProvider, ngang hang NavigationContainer) de toast khong unmount theo
 * man hinh goc. pointerEvents="box-none": vung trong khong chan cham vao man hinh phia sau.
 * RN Modal ve tren cung he thong nen host goc bi che khi co Modal/BottomSheet dang mo: moi Modal mount them
 * <ToastHost embedded /> BEN TRONG noi dung Modal. Host nhung dang ky vao store, host goc tam an trong luc do
 * (tranh hien trung 2 toast sau lop nen mo cua Modal).
 */
export function ToastHost({ embedded = false }: { embedded?: boolean }) {
  const toasts = useToastStore((state) => state.toasts)
  const dismissToast = useToastStore((state) => state.dismissToast)
  const embeddedHosts = useToastStore((state) => state.embeddedHosts)
  const insets = useSafeAreaInsets()

  useEffect(() => {
    if (!embedded) return undefined
    useToastStore.getState().setEmbeddedHosts(1)
    return () => useToastStore.getState().setEmbeddedHosts(-1)
  }, [embedded])

  if (toasts.length === 0 || (!embedded && embeddedHosts > 0)) return null

  return (
    <View pointerEvents="box-none" style={[styles.host, { top: insets.top + spacing.sp3 }]}>
      {toasts.map((item) => <ToastCard key={item.id} item={item} onDismiss={dismissToast} />)}
    </View>
  )
}

const styles = StyleSheet.create({
  host: { position: 'absolute', left: spacing.gutterMobile, right: spacing.gutterMobile, gap: spacing.sp3, zIndex: 100, elevation: 100 },
  card: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sp3,
    paddingVertical: spacing.sp3,
    paddingHorizontal: spacing.sp4,
    backgroundColor: colors.surfaceInverse,
    borderWidth: borderWidth.base,
    borderColor: colors.teal700,
    borderRadius: radius.md,
  },
  text: { flex: 1, fontFamily: typography.fontSemibold, fontSize: typography.sm.fontSize, lineHeight: typography.sm.lineHeight, color: colors.textOnBrand },
})

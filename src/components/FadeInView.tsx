import { useEffect, useRef, useState } from 'react'
import type { ReactNode } from 'react'
import { AccessibilityInfo, Animated, Easing } from 'react-native'
import type { StyleProp, ViewStyle } from 'react-native'
import { motion } from '../theme/tokens'

// Hieu ung xuat hien lan dau cho section/the tren mobile - ban sao cua scroll-reveal ben web
// (useAutoReveal.ts / RevealSection.tsx): opacity 0 -> 1 kem translateY(12px -> 0), --dur-slow,
// --ease-out, chay DUNG MOT LAN khi mount, khong lap. Tat hoan toan khi nguoi dung bat "Giam chuyen
// dong" cua he dieu hanh (hien ngay o trang thai cuoi, khong giu phan tu vo hinh).

const EASE_OUT = Easing.bezier(motion.easeOut[0], motion.easeOut[1], motion.easeOut[2], motion.easeOut[3])

/** Trang thai "Giam chuyen dong" cua he dieu hanh, cap nhat khi nguoi dung doi trong Cai dat. */
export function useReducedMotion() {
  const [reduced, setReduced] = useState(false)
  useEffect(() => {
    let alive = true
    AccessibilityInfo.isReduceMotionEnabled().then((value) => { if (alive) setReduced(value) }).catch(() => {})
    const sub = AccessibilityInfo.addEventListener('reduceMotionChanged', setReduced)
    return () => { alive = false; sub.remove() }
  }, [])
  return reduced
}

interface FadeInViewProps {
  children: ReactNode
  style?: StyleProp<ViewStyle>
  /** Tre truoc khi chay (ms) - dung de stagger cac section lien nhau, DS gioi han 80ms moi buoc. */
  delay?: number
  /** false = hien ngay, khong animate (vd noi dung dang cho so lieu, tin nhan chat). */
  enabled?: boolean
}

/** View xuat hien mem mot lan khi mount; giu nguyen style/layout cua con nhu mot View thuong. */
export function FadeInView({ children, style, delay = 0, enabled = true }: FadeInViewProps) {
  const reduced = useReducedMotion()
  // Khoi tao 1 lan theo `enabled` luc mount - doi enabled ve sau khong chay lai hieu ung.
  const progress = useRef(new Animated.Value(enabled ? 0 : 1)).current

  useEffect(() => {
    if (!enabled) return
    const animation = Animated.timing(progress, {
      toValue: 1,
      duration: motion.durSlow,
      delay,
      easing: EASE_OUT,
      useNativeDriver: true,
    })
    animation.start()
    return () => animation.stop()
    // Chi chay khi mount - hieu ung xuat hien khong lap lai khi re-render.
  }, [])

  useEffect(() => {
    // Bat "Giam chuyen dong" (ke ca khi biet muon sau lan doc dau) -> nhay thang ve trang thai cuoi.
    if (reduced) progress.setValue(1)
  }, [reduced, progress])

  const translateY = progress.interpolate({ inputRange: [0, 1], outputRange: [motion.revealOffset, 0] })

  return (
    <Animated.View style={[style, { opacity: progress, transform: [{ translateY }] }]}>
      {children}
    </Animated.View>
  )
}

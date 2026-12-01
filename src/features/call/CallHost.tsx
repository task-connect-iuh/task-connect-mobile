import { useEffect, useRef, useState } from 'react'
import { AccessibilityInfo, Animated, Easing, Modal, StatusBar, StyleSheet, Text, View } from 'react-native'
import { Pressable } from '../../components/Pressable'
import { Feather } from '@expo/vector-icons'
import { SafeAreaView } from 'react-native-safe-area-context'
import { useWebSocket } from '../../hooks/useWebSocket'
import { useAuthStore } from '../../stores/authStore'
import type { CallPushMessage } from '../../api/call'
import { colors, spacing, typography } from '../../theme/tokens'
import { acceptCall, handleCallPush, hangUp, rejectCall, toggleMute, useCallStore, type CallPhase } from './callManager'

// Kich thuoc anh dai dien o giua man goi va so vong song lan ra quanh no (px / so vong).
const AVATAR_SIZE = 128
const RING_COUNT = 3
// Chu ky 1 vong song (ms) - cuoc goi den lan nhanh hon cho cam giac "dang do chuong", dang goi di cham hon.
const RING_PERIOD_INCOMING_MS = 1800
const RING_PERIOD_OUTGOING_MS = 2600

/** "02:05" tu so giay. */
function formatDuration(totalSeconds: number) {
  const pad = (n: number) => String(n).padStart(2, '0')
  return `${pad(Math.floor(totalSeconds / 60))}:${pad(totalSeconds % 60)}`
}

/** 2 chu cai dau cua 2 tu cuoi trong ten (giong Avatar cua DS). */
function initialsOf(name: string) {
  const words = name.trim().split(/\s+/).filter(Boolean)
  return words.slice(-2).map((word) => word[0]?.toUpperCase() ?? '').join('') || '?'
}

/** Dong ho cuoc goi: cap nhat moi giay tu moc bat dau noi may. */
function CallTimer({ answeredAt }: { answeredAt: number }) {
  const [now, setNow] = useState(answeredAt)
  useEffect(() => {
    const id = setInterval(() => setNow(Date.now()), 1000)
    return () => clearInterval(id)
  }, [])
  return <Text style={[styles.status, styles.timer]}>{formatDuration(Math.max(0, Math.floor((now - answeredAt) / 1000)))}</Text>
}

/** Chu trang thai kem dau "..." chay (Dang goi / Dang ket noi), de nguoi dung thay app van dang lam viec. */
function AnimatedStatus({ text }: { text: string }) {
  const [dots, setDots] = useState(0)
  useEffect(() => {
    const id = setInterval(() => setDots((value) => (value + 1) % 4), 450)
    return () => clearInterval(id)
  }, [])
  return <Text style={styles.status}>{text}{'.'.repeat(dots)}<Text style={styles.invisible}>{'.'.repeat(3 - dots)}</Text></Text>
}

/**
 * Cac vong song lan ra quanh anh dai dien khi dang do chuong / dang goi di / dang ket noi. Lap lai CHI trong luc cho that
 * (giong ngoai le LatticeLoader cua web: gan voi vong doi 1 trang thai cho, khong phai trang tri) - noi may xong la dung.
 */
function PulseRings({ periodMs }: { periodMs: number }) {
  const values = useRef(Array.from({ length: RING_COUNT }, () => new Animated.Value(0))).current
  useEffect(() => {
    const loops = values.map((value, index) => Animated.loop(Animated.sequence([
      Animated.delay((periodMs / RING_COUNT) * index),
      Animated.timing(value, { toValue: 1, duration: periodMs, easing: Easing.out(Easing.quad), useNativeDriver: true }),
      Animated.timing(value, { toValue: 0, duration: 0, useNativeDriver: true }),
    ])))
    loops.forEach((loop) => loop.start())
    return () => loops.forEach((loop) => loop.stop())
  }, [values, periodMs])
  return (
    <>
      {values.map((value, index) => (
        <Animated.View
          key={index}
          pointerEvents="none"
          style={[styles.ring, {
            opacity: value.interpolate({ inputRange: [0, 1], outputRange: [0.55, 0] }),
            transform: [{ scale: value.interpolate({ inputRange: [0, 1], outputRange: [1, 2.1] }) }],
          }]}
        />
      ))}
    </>
  )
}

/** Nguoi dung co bat "giam chuyen dong" trong cai dat he thong khong - bat thi khong chay vong song (20-design-system.md). */
function useReduceMotion() {
  const [reduce, setReduce] = useState(false)
  useEffect(() => {
    let alive = true
    void AccessibilityInfo.isReduceMotionEnabled().then((value) => { if (alive) setReduce(value) })
    const sub = AccessibilityInfo.addEventListener('reduceMotionChanged', setReduce)
    return () => {
      alive = false
      sub.remove()
    }
  }, [])
  return reduce
}

/** Nut tron cua man goi: icon trong vong tron mau + nhan nho ben duoi. */
function RoundAction({ icon, label, onPress, tone }: {
  icon: keyof typeof Feather.glyphMap, label: string, onPress: () => void, tone: 'accept' | 'decline' | 'neutral' | 'active',
}) {
  return (
    <View style={styles.actionItem}>
      <Pressable
        onPress={onPress}
        accessibilityRole="button"
        accessibilityLabel={label}
        style={({ pressed }) => [
          styles.roundButton,
          tone === 'accept' && styles.roundAccept,
          tone === 'decline' && styles.roundDecline,
          tone === 'neutral' && styles.roundNeutral,
          tone === 'active' && styles.roundActive,
          pressed && styles.roundPressed,
        ]}
      >
        <Feather name={icon} size={28} color={tone === 'active' ? colors.teal900 : colors.textOnBrand} />
      </Pressable>
      <Text style={styles.actionLabel}>{label}</Text>
    </View>
  )
}

/** Dong trang thai duoi ten: chu co dau chay khi dang cho, dong ho khi dang noi. */
function StatusLine({ phase, answeredAt, ringing }: { phase: CallPhase, answeredAt: number | null, ringing: boolean }) {
  if (phase === 'incoming') return <AnimatedStatus text="Đang gọi cho bạn" />
  // Chi bao "Dang do chuong" khi may nguoi nhan da xac nhan RINGING, truoc do la "Dang ket noi".
  if (phase === 'outgoing') return <AnimatedStatus text={ringing ? 'Đang đổ chuông' : 'Đang kết nối'} />
  if (phase === 'connecting') return <AnimatedStatus text="Đang kết nối" />
  return answeredAt != null ? <CallTimer answeredAt={answeredAt} /> : <Text style={styles.status}>Đang nói chuyện</Text>
}

/**
 * Mount 1 lan o goc ung dung (App.tsx) de nhan tin bao hieu cuoc goi qua ket noi STOMP dung chung (2026-11-16) va ve man hinh
 * cuoc goi toan man hinh (Modal) cho ca cuoc goi den lan di. Chi do chuong khi app dang mo (quyet dinh nguoi dung): app dong
 * hoac bi he dieu hanh ngat WebSocket thi nguoi goi nhan "chua lien lac duoc". Giao dien (2026-11-16, yeu cau nguoi dung lam
 * dep): nen teal dam, vong song lan quanh anh dai dien CHI khi dang cho, hien vao bang spring 1 lan, nut tron kieu man goi
 * dien thoai. Bat "giam chuyen dong" thi khong co vong song va khong co hieu ung hien vao.
 */
export function CallHost() {
  const { subscribe } = useWebSocket()
  const loggedIn = useAuthStore((state) => !!state.session)
  const phase = useCallStore((state) => state.phase)
  const peerName = useCallStore((state) => state.peerName)
  const muted = useCallStore((state) => state.muted)
  const answeredAt = useCallStore((state) => state.answeredAt)
  const ringing = useCallStore((state) => state.ringing)
  const appear = useRef(new Animated.Value(0)).current
  const reduceMotion = useReduceMotion()

  useEffect(() => subscribe('/user/queue/call', (message) => {
    try {
      handleCallPush(JSON.parse(message.body) as CallPushMessage)
    } catch (error) {
      console.error('[CallHost] Khong doc duoc tin bao hieu cuoc goi:', error)
    }
  }), [subscribe])

  // Dang xuat giua cuoc goi thi ket thuc cuoc goi (khong con quyen gui tin bao hieu).
  useEffect(() => {
    if (!loggedIn && useCallStore.getState().phase !== 'idle') hangUp()
  }, [loggedIn])

  // Hieu ung hien vao: anh dai dien + ten phong to nhe va hien dan moi lan mo man goi.
  const visible = phase !== 'idle'
  useEffect(() => {
    if (!visible) {
      appear.setValue(0)
      return
    }
    if (reduceMotion) {
      appear.setValue(1)
      return
    }
    Animated.spring(appear, { toValue: 1, friction: 7, tension: 60, useNativeDriver: true }).start()
  }, [visible, appear, reduceMotion])

  if (!visible) return null

  const waiting = phase !== 'active'
  return (
    <Modal visible animationType="fade" statusBarTranslucent onRequestClose={phase === 'incoming' ? rejectCall : hangUp}>
      <StatusBar barStyle="light-content" />
      <View style={styles.screen}>
        <View style={styles.glowTop} pointerEvents="none" />
        <View style={styles.glowBottom} pointerEvents="none" />
        <SafeAreaView style={styles.safe}>
          <View style={styles.header}>
            <Feather name="shield" size={14} color={colors.teal200} />
            <Text style={styles.headerText}>Cuộc gọi qua TaskConnect</Text>
          </View>

          <Animated.View style={[styles.center, {
            opacity: appear,
            transform: [{ scale: appear.interpolate({ inputRange: [0, 1], outputRange: [0.92, 1] }) }],
          }]}>
            <View style={styles.avatarWrap}>
              {waiting && !reduceMotion ? <PulseRings periodMs={phase === 'incoming' ? RING_PERIOD_INCOMING_MS : RING_PERIOD_OUTGOING_MS} /> : null}
              <View style={[styles.avatar, !waiting && styles.avatarActive]}>
                <Text style={styles.avatarText}>{initialsOf(peerName)}</Text>
              </View>
            </View>
            <Text style={styles.name} numberOfLines={1}>{peerName}</Text>
            <StatusLine phase={phase} answeredAt={answeredAt} ringing={ringing} />
            {phase === 'active' ? (
              <View style={styles.connectedPill}>
                <View style={styles.connectedDot} />
                <Text style={styles.connectedText}>{muted ? 'Micro của bạn đang tắt' : 'Đã kết nối'}</Text>
              </View>
            ) : null}
          </Animated.View>

          <View style={styles.actions}>
            {phase === 'incoming' ? (
              <>
                <RoundAction icon="phone-off" label="Từ chối" tone="decline" onPress={rejectCall} />
                <RoundAction icon="phone" label="Nghe" tone="accept" onPress={() => void acceptCall()} />
              </>
            ) : (
              <>
                {phase !== 'outgoing' ? (
                  <RoundAction icon={muted ? 'mic-off' : 'mic'} label={muted ? 'Bật mic' : 'Tắt mic'}
                    tone={muted ? 'active' : 'neutral'} onPress={toggleMute} />
                ) : null}
                <RoundAction icon="phone-off" label={phase === 'outgoing' ? 'Hủy' : 'Kết thúc'} tone="decline" onPress={hangUp} />
              </>
            )}
          </View>
        </SafeAreaView>
      </View>
    </Modal>
  )
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.teal900, overflow: 'hidden' },
  // Hai quang sang mo tron o goc tren/duoi de nen khong phang - chi dung mau teal cua DS.
  glowTop: {
    position: 'absolute', top: -160, left: -120, width: 420, height: 420, borderRadius: 210,
    backgroundColor: colors.teal700, opacity: 0.55,
  },
  glowBottom: {
    position: 'absolute', bottom: -200, right: -140, width: 460, height: 460, borderRadius: 230,
    backgroundColor: colors.teal800, opacity: 0.9,
  },
  safe: { flex: 1, paddingHorizontal: spacing.sp6, justifyContent: 'space-between' },
  header: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: spacing.sp2, paddingTop: spacing.sp6 },
  headerText: { color: colors.teal200, fontFamily: typography.fontMedium, fontSize: typography.sm.fontSize, lineHeight: typography.sm.lineHeight },
  center: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: spacing.sp3 },
  avatarWrap: { width: AVATAR_SIZE, height: AVATAR_SIZE, alignItems: 'center', justifyContent: 'center', marginBottom: spacing.sp6 },
  ring: {
    position: 'absolute', width: AVATAR_SIZE, height: AVATAR_SIZE, borderRadius: AVATAR_SIZE / 2,
    borderWidth: 2, borderColor: colors.teal300, backgroundColor: 'rgba(127,189,179,0.12)',
  },
  avatar: {
    width: AVATAR_SIZE, height: AVATAR_SIZE, borderRadius: AVATAR_SIZE / 2, alignItems: 'center', justifyContent: 'center',
    backgroundColor: colors.teal100, borderWidth: 4, borderColor: colors.teal400,
  },
  avatarActive: { borderColor: colors.teal200 },
  avatarText: { color: colors.teal800, fontFamily: typography.fontBlack, fontSize: 46, lineHeight: 56 },
  name: {
    color: colors.textOnBrand, fontFamily: typography.fontBold, fontSize: typography.h1.fontSize,
    lineHeight: typography.h1.lineHeight, letterSpacing: typography.h1.letterSpacing, maxWidth: '100%',
  },
  status: { color: colors.teal200, fontFamily: typography.fontMedium, fontSize: typography.bodyLg.fontSize, lineHeight: typography.bodyLg.lineHeight },
  timer: { color: colors.textOnBrand, fontVariant: ['tabular-nums'], fontSize: typography.h3.fontSize, lineHeight: typography.h3.lineHeight },
  invisible: { color: 'transparent' },
  connectedPill: {
    flexDirection: 'row', alignItems: 'center', gap: spacing.sp2, marginTop: spacing.sp2,
    paddingHorizontal: spacing.sp3, paddingVertical: spacing.sp1, borderRadius: 999, backgroundColor: 'rgba(240,247,245,0.12)',
  },
  connectedDot: { width: 8, height: 8, borderRadius: 4, backgroundColor: colors.teal300 },
  connectedText: { color: colors.teal100, fontFamily: typography.fontMedium, fontSize: typography.sm.fontSize, lineHeight: typography.sm.lineHeight },
  actions: { flexDirection: 'row', justifyContent: 'space-evenly', alignItems: 'flex-start', paddingBottom: spacing.sp10 },
  actionItem: { alignItems: 'center', gap: spacing.sp2, minWidth: 96 },
  roundButton: { width: 76, height: 76, borderRadius: 38, alignItems: 'center', justifyContent: 'center' },
  roundAccept: { backgroundColor: colors.teal400, borderWidth: 3, borderColor: colors.teal200 },
  roundDecline: { backgroundColor: colors.danger },
  roundNeutral: { backgroundColor: 'rgba(240,247,245,0.16)', borderWidth: 1, borderColor: 'rgba(240,247,245,0.35)' },
  roundActive: { backgroundColor: colors.teal50 },
  roundPressed: { transform: [{ scale: 0.94 }] },
  actionLabel: { color: colors.textOnBrand, fontFamily: typography.fontSemibold, fontSize: typography.sm.fontSize, lineHeight: typography.sm.lineHeight },
})

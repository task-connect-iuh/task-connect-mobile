import { useEffect, useRef, useState } from 'react'
import { StyleSheet, Text, View } from 'react-native'
import { Pressable } from '../../../components/Pressable'
import { Feather } from '@expo/vector-icons'
import {
  RecordingPresets, requestRecordingPermissionsAsync, setAudioModeAsync, useAudioPlayer, useAudioPlayerStatus,
  useAudioRecorder, useAudioRecorderState,
} from 'expo-audio'
import type { PickedFile } from '../../../utils/chatAttachment'
import { borderWidth, colors, radius, spacing, typography } from '../../../theme/tokens'

const mmss = (seconds: number) => {
  const s = Math.max(0, Math.floor(seconds))
  return `${String(Math.floor(s / 60)).padStart(2, '0')}:${String(s % 60).padStart(2, '0')}`
}

/** Thanh ghi am thay cho composer (port VoiceRecorderButton web): tu ghi ngay khi mo, Huy / Gui, tu gui khi cham gioi han thoi luong. */
export function VoiceRecorderBar({ maxDurationSeconds, onSend, onCancel, onError }: {
  maxDurationSeconds: number
  onSend: (file: PickedFile) => void
  onCancel: () => void
  onError: (message: string) => void
}) {
  const recorder = useAudioRecorder(RecordingPresets.HIGH_QUALITY)
  const state = useAudioRecorderState(recorder, 250)
  const [ready, setReady] = useState(false)
  const finished = useRef(false)

  useEffect(() => {
    let cancelled = false
    ;(async () => {
      try {
        const perm = await requestRecordingPermissionsAsync()
        if (!perm.granted) { onError('Cần cấp quyền micro để ghi âm.'); onCancel(); return }
        await setAudioModeAsync({ allowsRecording: true, playsInSilentMode: true })
        await recorder.prepareToRecordAsync()
        if (cancelled) return
        recorder.record()
        setReady(true)
      } catch {
        onError('Không bắt đầu ghi âm được.')
        onCancel()
      }
    })()
    return () => {
      cancelled = true
      if (!finished.current) recorder.stop().catch(() => {})
      setAudioModeAsync({ allowsRecording: false }).catch(() => {})
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  const seconds = state.durationMillis / 1000

  const finish = async (send: boolean) => {
    if (finished.current) return
    finished.current = true
    try {
      await recorder.stop()
      const uri = recorder.uri
      if (!send || !uri) { onCancel(); return }
      const blob = await (await fetch(uri)).blob()
      onSend({ uri, fileName: `voice-${Date.now()}.m4a`, mimeType: 'audio/mp4', fileSizeBytes: blob.size })
    } catch {
      onError('Không lưu được bản ghi âm.')
      onCancel()
    }
  }

  useEffect(() => {
    if (ready && seconds >= maxDurationSeconds) finish(true)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [seconds, ready])

  return (
    <View style={styles.bar}>
      <Pressable onPress={() => finish(false)} hitSlop={8} style={styles.btn} accessibilityLabel="Huỷ ghi âm">
        <Feather name="trash-2" size={20} color={colors.danger} />
      </Pressable>
      <View style={styles.dot} />
      <Text style={styles.time}>{mmss(seconds)} / {mmss(maxDurationSeconds)}</Text>
      <View style={{ flex: 1 }} />
      <Pressable onPress={() => finish(true)} disabled={!ready} style={[styles.send, !ready && { opacity: 0.5 }]} accessibilityLabel="Gửi ghi âm">
        <Feather name="send" size={18} color={colors.white} />
      </Pressable>
    </View>
  )
}

/** Phat tin nhan thoai ngay trong bong bong (thay cho mo link ngoai). */
export function VoicePlayer({ url, color }: { url: string, color?: string }) {
  const player = useAudioPlayer({ uri: url })
  const status = useAudioPlayerStatus(player)
  const fg = color ?? colors.textBody
  const toggle = () => {
    if (status.playing) { player.pause(); return }
    if (status.duration > 0 && status.currentTime >= status.duration - 0.1) player.seekTo(0)
    player.play()
  }
  const progress = status.duration > 0 ? Math.min(1, status.currentTime / status.duration) : 0
  return (
    <View style={styles.player}>
      <Pressable onPress={toggle} hitSlop={8} accessibilityLabel={status.playing ? 'Tạm dừng' : 'Phát'}>
        <Feather name={status.playing ? 'pause-circle' : 'play-circle'} size={28} color={colors.brand} />
      </Pressable>
      <View style={styles.track}><View style={[styles.fill, { width: `${progress * 100}%` }]} /></View>
      <Text style={[styles.time, { color: fg }]}>{mmss(status.playing || status.currentTime > 0 ? status.currentTime : status.duration)}</Text>
    </View>
  )
}

const styles = StyleSheet.create({
  bar: {
    flexDirection: 'row', alignItems: 'center', gap: spacing.sp3, padding: spacing.sp3, backgroundColor: colors.surfaceCard,
    borderTopWidth: borderWidth.hair, borderTopColor: colors.border,
  },
  btn: { width: spacing.tapMin, height: spacing.tapMin, alignItems: 'center', justifyContent: 'center' },
  dot: { width: 10, height: 10, borderRadius: radius.pill, backgroundColor: colors.danger },
  time: { fontFamily: typography.fontMedium, fontSize: typography.sm.fontSize, lineHeight: typography.sm.lineHeight, color: colors.textBody },
  send: {
    width: spacing.tapMin, height: spacing.tapMin, alignItems: 'center', justifyContent: 'center',
    borderRadius: radius.pill, backgroundColor: colors.brand,
  },
  player: { flexDirection: 'row', alignItems: 'center', gap: spacing.sp2, minWidth: 220 },
  track: { flex: 1, height: 4, borderRadius: radius.pill, backgroundColor: colors.bgSunken, overflow: 'hidden' },
  fill: { height: 4, backgroundColor: colors.brand },
})

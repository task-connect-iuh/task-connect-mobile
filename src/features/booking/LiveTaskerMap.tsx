import { useEffect, useMemo, useRef, useState } from 'react'
import { StyleSheet, Text, View } from 'react-native'
import { WebView, type WebViewMessageEvent } from 'react-native-webview'
import { Feather } from '@expo/vector-icons'
import { getRouteApi, type RouteResultApi } from '../../api/map'
import { useBookingLocationSocket, type BookingLocationPing } from '../../hooks/useBookingSockets'
import { buildRouteMapHtml } from './routeMapHtml'
import { borderWidth, colors, radius, spacing, typography } from '../../theme/tokens'

// Khoang cach toi thieu giua 2 lan goi lai Route API - Tasker gui vi tri ~10s/lan, tranh goi chong cheo.
const MIN_ROUTE_INTERVAL_MS = 8_000

/** "23 phút" - cung cach lam tron voi LiveTaskerMap.tsx cua web. */
function formatDuration(seconds: number) {
  return `${Math.max(1, Math.round(seconds / 60))} phút`
}

interface LiveTaskerMapProps {
  applicationId: string
  destination: { lat: number, lng: number }
}

/**
 * Ban do live cho Poster trong luc booking MOVING: cham Tasker di chuyen theo vi tri nhan qua WebSocket va thoi
 * gian con lai (goi lai Route API cua backend moi lan co vi tri moi, khong tu tinh ETA). Port LiveTaskerMap.tsx
 * cua web, doi vietmap-gl-js sang MapLibre trong WebView (giong VietmapPicker) vi tile vector VietMap chi SDK
 * native doc duoc.
 */
export function LiveTaskerMap({ applicationId, destination }: LiveTaskerMapProps) {
  const webRef = useRef<WebView>(null)
  const [ready, setReady] = useState(false)
  const [mapError, setMapError] = useState(false)
  const [position, setPosition] = useState<{ lat: number, lng: number } | null>(null)
  const [route, setRoute] = useState<RouteResultApi | null>(null)
  const lastRouteAt = useRef(0)
  // HTML chi dung 1 lan theo diem den - doi vi tri/tuyen duong qua injectJavaScript, khong nap lai trang.
  const html = useMemo(() => buildRouteMapHtml(destination.lat, destination.lng), [destination.lat, destination.lng])

  useBookingLocationSocket({
    applicationId,
    onLocation: (ping: BookingLocationPing) => {
      setPosition({ lat: ping.lat, lng: ping.lng })
      const now = Date.now()
      if (now - lastRouteAt.current < MIN_ROUTE_INTERVAL_MS) return
      lastRouteAt.current = now
      getRouteApi(ping.lat, ping.lng, destination.lat, destination.lng).then(setRoute).catch(() => { /* giu ETA cu neu loi tam thoi */ })
    },
  })

  // Day vi tri / tuyen duong moi nhat vao ban do sau khi trang da tai xong (ping den truoc 'loaded' khong bi mat).
  useEffect(() => {
    if (!ready || !position) return
    webRef.current?.injectJavaScript(`window.setDot&&window.setDot(${position.lat},${position.lng});true;`)
  }, [ready, position])

  useEffect(() => {
    if (!ready || !route || route.path.length === 0) return
    const coords = JSON.stringify(route.path.map((p) => [p.lng, p.lat]))
    webRef.current?.injectJavaScript(`window.setRoute&&window.setRoute(${coords});true;`)
  }, [ready, route])

  const onMessage = (event: WebViewMessageEvent) => {
    try {
      const data = JSON.parse(event.nativeEvent.data) as { type: string }
      if (data.type === 'loaded') setReady(true)
      else if (data.type === 'error' && !ready) setMapError(true)
    } catch {
      // Tin nhan khong hop le tu WebView - bo qua.
    }
  }

  return (
    <View style={styles.wrap}>
      <View style={styles.mapBox}>
        {mapError ? (
          <View style={styles.fallback}>
            <Feather name="map" size={22} color={colors.textMuted} />
            <Text style={styles.muted}>Không tải được bản đồ, thời gian còn lại vẫn cập nhật bên dưới.</Text>
          </View>
        ) : (
          <WebView
            ref={webRef}
            source={{ html }}
            onMessage={onMessage}
            onError={() => setMapError(true)}
            originWhitelist={['*']}
            javaScriptEnabled
            domStorageEnabled
            mixedContentMode="always"
            style={styles.web}
          />
        )}
      </View>
      <View style={styles.etaRow}>
        <Feather name="navigation" size={15} color={colors.textMuted} />
        {position && route ? (
          <Text style={styles.muted}>Còn khoảng <Text style={styles.strong}>{formatDuration(route.durationSeconds)}</Text></Text>
        ) : (
          <Text style={styles.muted}>Đang chờ vị trí từ tasker…</Text>
        )}
      </View>
    </View>
  )
}

const styles = StyleSheet.create({
  wrap: { gap: spacing.sp2 },
  mapBox: { height: 220, borderRadius: radius.lg, overflow: 'hidden', borderWidth: borderWidth.hair, borderColor: colors.border, backgroundColor: colors.bgSunken },
  web: { flex: 1, backgroundColor: colors.bgSunken },
  fallback: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: spacing.sp2, padding: spacing.sp4 },
  etaRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.sp2 },
  muted: { fontFamily: typography.fontCore, fontSize: typography.sm.fontSize, lineHeight: typography.sm.lineHeight, color: colors.textMuted, textAlign: 'center' },
  strong: { fontFamily: typography.fontSemibold, color: colors.textBody },
})

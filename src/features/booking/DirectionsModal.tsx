import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { ActivityIndicator, Linking, Modal, StyleSheet, Text, View } from 'react-native'
import { Pressable } from '../../components/Pressable'
import { SafeAreaView } from 'react-native-safe-area-context'
import { WebView, type WebViewMessageEvent } from 'react-native-webview'
import { Feather } from '@expo/vector-icons'
import * as Location from 'expo-location'
import { ApiError } from '../../api/client'
import { getRouteApi, type RouteResultApi } from '../../api/map'
import { Alert } from '../../components/Alert'
import { Button } from '../../components/Button'
import { Chip } from '../../components/Chip'
import { distanceMeters } from '../../utils/bookingLocation'
import { borderWidth, colors, spacing, typography } from '../../theme/tokens'
import { buildRouteMapHtml } from './routeMapHtml'

type Vehicle = 'motorcycle' | 'car'
interface LatLng { lat: number, lng: number }

// Chi goi lai Route API khi da di xa hon nguong nay so voi diem tinh tuyen gan nhat - GPS bao vi tri lien tuc, goi moi
// lan se ton quota VietMap vo ich. Tuyen hien tai van dung cho doan da di, chi can tinh lai khi lech dang ke.
const REROUTE_MIN_METERS = 150
// MapLibre tai tu CDN trong WebView, mang yeu mat vai giay - qua thoi gian nay van chua 'loaded' thi bao ban do loi.
const MAP_LOAD_TIMEOUT_MS = 12_000
// Cho vi tri dau tien toi da chung nay (ms) truoc khi bao khong lay duoc vi tri.
const NO_FIX_TIMEOUT_MS = 20_000
// Ma loi khi VietMap Route API khong kha dung sau khi backend da retry (khop ROUTE_PROVIDER_DOWN_CODE cua web).
const ROUTE_PROVIDER_DOWN_CODE = 'MAP-502-PROVIDER_ERROR'

/** "850 m" / "5,2 km" - dau phay theo dinh dang so Viet Nam. */
function formatRouteDistance(meters: number) {
  if (meters < 1000) return `${Math.round(meters)} m`
  return `${(meters / 1000).toFixed(1).replace('.', ',')} km`
}

/** "23 phút" - lam tron toi phut, it nhat 1 phut (giong web). */
function formatDuration(seconds: number) {
  return `${Math.max(1, Math.round(seconds / 60))} phút`
}

interface DirectionsModalProps {
  destination: LatLng & { addressText: string }
  onClose: () => void
  /** Nut hanh dong chinh cua Tasker theo trang thai (Bat dau di chuyen / Toi da den noi) - doi ngay tai cho, khong dong man. */
  // waitForRoute: khoa nut trong luc dang tim tuyen lan dau (giong web). Khoa "mem": tim loi hoac khong co vi tri thi mo
  // lai, Tasker khong bi ket khi Route API loi hay tu choi quyen vi tri.
  // blockedReason: khoa cung nut va hien ly do (vd con de xuat doi gio dang cho duyet, 2026-11-16 - BE cung chan 409).
  primaryAction?: {
    label: string, icon: keyof typeof Feather.glyphMap, busy: boolean, onPress: () => void, waitForRoute?: boolean,
    blockedReason?: string,
  }
  /** Loi cua nut hanh dong chinh - hien tai day vi thong bao cua man chi tiet nam sau Modal nay. */
  actionError?: string | null
}

/**
 * Man chi duong trong app (port DirectionsModal.tsx cua web): ve tuyen tu vi tri hien tai toi noi lam qua Route API
 * cua backend, chon Xe may / O to, quang duong + thoi gian du kien. Them so voi web: cham vi tri chay theo GPS va tu
 * tinh lai tuyen khi di xa hon REROUTE_MIN_METERS. Route API khong co chi dan tung nga re nen luon co nut phu mo Google
 * Maps. Theo doi GPS chi chay khi man nay mo, doc lap voi viec chia se vi tri cho Poster (utils/bookingLocation.ts).
 */
export function DirectionsModal({ destination, onClose, primaryAction, actionError }: DirectionsModalProps) {
  const webRef = useRef<WebView>(null)
  const [mapReady, setMapReady] = useState(false)
  const [mapError, setMapError] = useState(false)
  const [position, setPosition] = useState<LatLng | null>(null)
  const [locationError, setLocationError] = useState(false)
  const [vehicle, setVehicle] = useState<Vehicle>('motorcycle')
  const [route, setRoute] = useState<RouteResultApi | null>(null)
  const [routeLoading, setRouteLoading] = useState(true)
  const [routeError, setRouteError] = useState('')
  // Tang moi lan GPS duoc thu lai, de effect xin quyen + theo doi chay lai.
  const [locationAttempt, setLocationAttempt] = useState(0)

  const vehicleRef = useRef<Vehicle>(vehicle)
  const lastRoutedFrom = useRef<LatLng | null>(null)
  // Chi nhan ket qua cua lan goi moi nhat - doi phuong tien nhanh khong de tuyen cu ve sau de len tuyen moi.
  const routeRequestId = useRef(0)
  // Chi canh khung ban do khi tuyen moi tu thao tac nguoi dung/lan dau, khong giat ban do moi lan tu tinh lai tren duong.
  const fitNextRoute = useRef(true)

  const html = useMemo(() => buildRouteMapHtml(destination.lat, destination.lng, colors.info), [destination.lat, destination.lng])

  /** Goi Route API tu 1 diem; loi khi da co tuyen thi giu tuyen cu, chi bao loi khi chua co gi de hien. */
  const fetchRoute = useCallback((from: LatLng, nextVehicle: Vehicle) => {
    const requestId = ++routeRequestId.current
    lastRoutedFrom.current = from
    setRouteLoading(true)
    setRouteError('')
    getRouteApi(from.lat, from.lng, destination.lat, destination.lng, nextVehicle)
      .then((result) => { if (requestId === routeRequestId.current) setRoute(result) })
      .catch((error) => {
        if (requestId !== routeRequestId.current) return
        const down = error instanceof ApiError && error.code === ROUTE_PROVIDER_DOWN_CODE
        setRouteError(down ? 'Dịch vụ chỉ đường đang tạm gián đoạn.' : error instanceof ApiError ? error.message : 'Không tìm được tuyến đường, thử lại sau.')
      })
      .finally(() => { if (requestId === routeRequestId.current) setRouteLoading(false) })
  }, [destination.lat, destination.lng])

  // Xin quyen roi theo doi vi tri trong luc man mo; moi vi tri moi di chuyen cham, di du xa thi tinh lai tuyen.
  useEffect(() => {
    let cancelled = false
    let watch: Location.LocationSubscription | null = null
    let gotFix = false
    setLocationError(false)
    setRouteLoading(true)
    // watchPositionAsync khong bao loi khi may chua bat duoc GPS (vd trong nha) - khong co moc nay thi man quay "Dang tim
    // duong" va khoa nut "Bat dau di chuyen" vo han. Vi tri ve muon van duoc nhan (onPosition xoa loi).
    const noFixTimer = setTimeout(() => {
      if (!gotFix) { setLocationError(true); setRouteLoading(false) }
    }, NO_FIX_TIMEOUT_MS)

    const onPosition = (loc: Location.LocationObject) => {
      const next = { lat: loc.coords.latitude, lng: loc.coords.longitude }
      gotFix = true
      setLocationError(false)
      setPosition(next)
      const from = lastRoutedFrom.current
      if (!from || distanceMeters(from.lat, from.lng, next.lat, next.lng) >= REROUTE_MIN_METERS) {
        fetchRoute(next, vehicleRef.current)
      }
    }

    void (async () => {
      try {
        const perm = await Location.requestForegroundPermissionsAsync()
        if (cancelled) return
        if (perm.status !== 'granted') throw new Error('denied')
        // Vi tri gan nhat de co tuyen ngay, khong doi GPS bat tin hieu (trong nha co the rat lau); sai lech thi
        // watch ben duoi tu tinh lai khi vi tri that cach xa hon REROUTE_MIN_METERS.
        const last = await Location.getLastKnownPositionAsync().catch(() => null)
        if (cancelled) return
        if (last) onPosition(last)
        const sub = await Location.watchPositionAsync(
          { accuracy: Location.Accuracy.High, timeInterval: 5_000, distanceInterval: 10 },
          onPosition,
        )
        if (cancelled) sub.remove()
        else watch = sub
      } catch {
        if (!cancelled) { setLocationError(true); setRouteLoading(false) }
      }
    })()

    return () => {
      cancelled = true
      clearTimeout(noFixTimer)
      watch?.remove()
    }
  }, [fetchRoute, locationAttempt])

  const changeVehicle = (next: Vehicle) => {
    if (next === vehicle) return
    setVehicle(next)
    vehicleRef.current = next
    fitNextRoute.current = true
    if (position) fetchRoute(position, next)
  }

  // Khong co su kien nao tu WebView khi CDN khong toi duoc - can moc thoi gian de khong quay vo han.
  useEffect(() => {
    if (mapReady) return undefined
    const timer = setTimeout(() => setMapError(true), MAP_LOAD_TIMEOUT_MS)
    return () => clearTimeout(timer)
  }, [mapReady])

  useEffect(() => {
    if (!mapReady || !position) return
    webRef.current?.injectJavaScript(`window.setDot&&window.setDot(${position.lat},${position.lng});true;`)
  }, [mapReady, position])

  useEffect(() => {
    if (!mapReady || !route || route.path.length === 0) return
    const coords = JSON.stringify(route.path.map((p) => [p.lng, p.lat]))
    const fit = fitNextRoute.current
    fitNextRoute.current = false
    webRef.current?.injectJavaScript(`window.setRoute&&window.setRoute(${coords},${fit});true;`)
  }, [mapReady, route])

  const onMessage = (event: WebViewMessageEvent) => {
    try {
      const data = JSON.parse(event.nativeEvent.data) as { type: string }
      if (data.type === 'loaded') { setMapReady(true); setMapError(false) }
      else if (data.type === 'error' && !mapReady) setMapError(true)
    } catch {
      // Tin nhan khong hop le tu WebView - bo qua.
    }
  }

  /** Mo Google Maps dan duong tung nga re (Route API khong co chi dan nay), lui ve geo: neu khong mo duoc. */
  const openGoogleMaps = () => {
    const { lat, lng } = destination
    const mode = vehicle === 'car' ? 'driving' : 'two-wheeler'
    Linking.openURL(`https://www.google.com/maps/dir/?api=1&destination=${lat},${lng}&travelmode=${mode}&dir_action=navigate`)
      .catch(() => Linking.openURL(`geo:${lat},${lng}?q=${lat},${lng}`))
      .catch(() => setRouteError('Không mở được ứng dụng bản đồ.'))
  }

  const retryRoute = () => {
    if (position) fetchRoute(position, vehicle)
    else setLocationAttempt((n) => n + 1)
  }

  return (
    <Modal visible animationType="slide" onRequestClose={onClose} statusBarTranslucent>
      <SafeAreaView style={styles.root} edges={['top', 'bottom']}>
        <View style={styles.topBar}>
          <Pressable onPress={onClose} hitSlop={8} style={({ pressed }) => [styles.closeBtn, pressed && styles.pressed]} accessibilityLabel="Đóng">
            <Feather name="x" size={22} color={colors.textTitle} />
          </Pressable>
          <View style={styles.flex1}>
            <Text style={styles.title}>Chỉ đường</Text>
            <Text style={styles.address} numberOfLines={1}>{destination.addressText}</Text>
          </View>
        </View>

        <View style={styles.mapBox}>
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
          {mapError ? (
            <View style={styles.mapOverlay}>
              <Alert tone="warning" title="Bản đồ hiện không khả dụng">
                Khoảng cách và thời gian bên dưới vẫn chính xác, chỉ phần bản đồ tạm gián đoạn.
              </Alert>
            </View>
          ) : null}
        </View>

        <View style={styles.panel}>
          <View style={styles.vehicleRow}>
            <Chip selected={vehicle === 'motorcycle'} onPress={() => changeVehicle('motorcycle')}>Xe máy</Chip>
            <Chip selected={vehicle === 'car'} onPress={() => changeVehicle('car')}>Ô tô</Chip>
          </View>

          {locationError ? (
            <Alert
              tone="warning"
              title="Không lấy được vị trí hiện tại"
              footer={(
                <View style={styles.row}>
                  <View style={styles.flex1}><Button variant="secondary" onPress={() => { void Linking.openSettings() }}>Mở Cài đặt</Button></View>
                  <View style={styles.flex1}><Button variant="secondary" onPress={retryRoute}>Thử lại</Button></View>
                </View>
              )}
            >
              Hãy cho phép TaskConnect truy cập vị trí và bật GPS để tính đường đi.
            </Alert>
          ) : routeError && !route ? (
            <Alert
              tone="danger"
              title="Không tính được đường đi"
              footer={<Button variant="secondary" onPress={retryRoute}>Thử lại</Button>}
            >
              {routeError}
            </Alert>
          ) : route ? (
            <View style={styles.summary}>
              <Text style={styles.duration}>{formatDuration(route.durationSeconds)}</Text>
              <Text style={styles.distance}>{formatRouteDistance(route.distanceMeters)}</Text>
              {routeLoading ? <ActivityIndicator size="small" color={colors.brand} /> : null}
            </View>
          ) : (
            <View style={styles.summary}>
              <ActivityIndicator size="small" color={colors.brand} />
              <Text style={styles.distance}>Đang tìm đường…</Text>
            </View>
          )}

          {/* Da co tuyen ma lan tinh lai / mo ban do loi: giu tuyen cu, chi bao 1 dong nho. */}
          {routeError && route ? <Text style={styles.inlineError}>{routeError}</Text> : null}
          {actionError ? <Alert tone="danger" title="Không thực hiện được">{actionError}</Alert> : null}
          {primaryAction?.blockedReason ? <Alert tone="warning" title="Chưa thể thực hiện">{primaryAction.blockedReason}</Alert> : null}

          <View style={styles.row}>
            <View style={styles.flex1}>
              <Button variant="secondary" onPress={openGoogleMaps} icon={<Feather name="external-link" size={16} color={colors.brand} />}>
                Google Maps
              </Button>
            </View>
            {primaryAction ? (
              <View style={styles.flex1}>
                <Button
                  onPress={primaryAction.onPress}
                  loading={primaryAction.busy}
                  disabled={primaryAction.busy || !!primaryAction.blockedReason || (!!primaryAction.waitForRoute && routeLoading && !route)}
                  icon={<Feather name={primaryAction.icon} size={16} color={colors.textOnBrand} />}
                >
                  {primaryAction.label}
                </Button>
              </View>
            ) : null}
          </View>
        </View>
      </SafeAreaView>
    </Modal>
  )
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: colors.surfaceCard },
  flex1: { flex: 1 },
  topBar: {
    flexDirection: 'row', alignItems: 'center', gap: spacing.sp1, paddingHorizontal: spacing.sp2, paddingVertical: spacing.sp1,
    borderBottomWidth: borderWidth.hair, borderBottomColor: colors.borderSubtle,
  },
  closeBtn: { width: spacing.tapMin, height: spacing.tapMin, alignItems: 'center', justifyContent: 'center' },
  pressed: { transform: [{ translateY: 1 }] },
  title: { fontFamily: typography.fontBold, fontSize: typography.bodyLg.fontSize, lineHeight: typography.bodyLg.lineHeight, color: colors.textTitle },
  address: { fontFamily: typography.fontCore, fontSize: typography.sm.fontSize, lineHeight: typography.sm.lineHeight, color: colors.textMuted },
  mapBox: { flex: 1, backgroundColor: colors.bgSunken },
  web: { flex: 1, backgroundColor: colors.bgSunken },
  mapOverlay: { ...StyleSheet.absoluteFill, justifyContent: 'center', padding: spacing.sp4, backgroundColor: colors.bgSunken },
  panel: { gap: spacing.sp3, padding: spacing.gutterMobile, borderTopWidth: borderWidth.hair, borderTopColor: colors.borderSubtle },
  vehicleRow: { flexDirection: 'row', gap: spacing.sp2 },
  summary: { flexDirection: 'row', alignItems: 'baseline', gap: spacing.sp2, minHeight: typography.h2.lineHeight },
  duration: { fontFamily: typography.fontBlack, fontSize: typography.h2.fontSize, lineHeight: typography.h2.lineHeight, letterSpacing: typography.h2.letterSpacing, color: colors.textTitle, fontVariant: ['tabular-nums'] },
  distance: { fontFamily: typography.fontCore, fontSize: typography.body.fontSize, lineHeight: typography.body.lineHeight, color: colors.textMuted, fontVariant: ['tabular-nums'] },
  inlineError: { fontFamily: typography.fontCore, fontSize: typography.sm.fontSize, lineHeight: typography.sm.lineHeight, color: colors.danger },
  row: { flexDirection: 'row', gap: spacing.sp3 },
})

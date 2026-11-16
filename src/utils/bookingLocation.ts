import * as Location from 'expo-location'
import * as TaskManager from 'expo-task-manager'
import { updateBookingTaskerLocation } from '../api/booking'

// Chia se vi tri Tasker trong luc booking MOVING, KE CA khi app chay nen / tat man hinh (quyet dinh nguoi dung
// 2026-10-28, khac web chi gui khi trang dang mo). Android chay qua foreground service (co thong bao thuong
// truc). Neu nguoi dung khong cap quyen "luon cho phep" thi lui ve chi gui khi app dang mo. Day la tien ich
// nen: loi quyen/GPS/API khong chan luong lam viec, Poster van thay cac moc chinh qua Chat.

const TASK_NAME = 'taskconnect-booking-location'
// Khoang cach toi thieu giua 2 lan goi API - GPS co the bao nhieu lan/giay, Poster chi can marker di chuyen muot.
const MIN_REPORT_INTERVAL_MS = 10_000

let activeApplicationId: string | null = null
let lastSentAt = 0
let foregroundWatch: Location.LocationSubscription | null = null

/** Gui 1 vi tri len backend neu da qua MIN_REPORT_INTERVAL_MS tu lan gui truoc; loi mang bo qua. */
function report(position: Location.LocationObject) {
  const applicationId = activeApplicationId
  if (!applicationId) return
  const now = Date.now()
  if (now - lastSentAt < MIN_REPORT_INTERVAL_MS) return
  lastSentAt = now
  updateBookingTaskerLocation(applicationId, position.coords.latitude, position.coords.longitude)
    .catch(() => { /* bo qua loi gui vi tri - khong chan luong lam viec chinh */ })
}

// Task nen phai dinh nghia o cap module (chay ngay khi file duoc nap), khong duoc dinh nghia trong component.
TaskManager.defineTask(TASK_NAME, async ({ data, error }) => {
  if (error || !data) return
  const { locations } = data as { locations: Location.LocationObject[] }
  const latest = locations[locations.length - 1]
  if (latest) report(latest)
})

export type LocationSharingMode = 'background' | 'foreground' | 'denied'

/**
 * Bat dau chia se vi tri cho application nay (idempotent - goi lai khi dang chia se cung application thi
 * khong tao them). Tra ve che do thuc te: 'background' (co quyen luon cho phep), 'foreground' (chi khi app
 * mo), 'denied' (khong co quyen vi tri nao).
 */
export function startLocationSharing(applicationId: string): Promise<LocationSharingMode> {
  // Dang khoi dong cho dung application nay (vd effect chay 2 lan lien tiep) - dung chung 1 lan, khong tao 2 watcher.
  if (starting && starting.applicationId === applicationId) return starting.promise
  const promise = doStart(applicationId).finally(() => { if (starting?.promise === promise) starting = null })
  starting = { applicationId, promise }
  return promise
}

let starting: { applicationId: string, promise: Promise<LocationSharingMode> } | null = null

/** Phan viec that cua startLocationSharing: xin quyen, bat task nen hoac lui ve theo doi khi app mo. */
async function doStart(applicationId: string): Promise<LocationSharingMode> {
  if (activeApplicationId && activeApplicationId !== applicationId) await stopLocationSharing()
  activeApplicationId = applicationId

  const fg = await Location.requestForegroundPermissionsAsync().catch(() => null)
  if (!fg || fg.status !== 'granted') {
    activeApplicationId = null
    return 'denied'
  }

  const bg = await Location.requestBackgroundPermissionsAsync().catch(() => null)
  if (bg?.status === 'granted') {
    const started = await Location.hasStartedLocationUpdatesAsync(TASK_NAME).catch(() => false)
    if (!started) {
      await Location.startLocationUpdatesAsync(TASK_NAME, {
        accuracy: Location.Accuracy.High,
        timeInterval: MIN_REPORT_INTERVAL_MS,
        distanceInterval: 20,
        pausesUpdatesAutomatically: false,
        showsBackgroundLocationIndicator: true,
        foregroundService: {
          notificationTitle: 'TaskConnect đang chia sẻ vị trí',
          notificationBody: 'Người đăng việc đang theo dõi bạn trên đường tới nơi làm.',
          notificationColor: '#0F766E',
        },
      })
    }
    return 'background'
  }

  if (!foregroundWatch) {
    foregroundWatch = await Location.watchPositionAsync(
      { accuracy: Location.Accuracy.High, timeInterval: MIN_REPORT_INTERVAL_MS, distanceInterval: 20 },
      report,
    )
  }
  return 'foreground'
}

/** Dung chia se vi tri (ca task nen lan theo doi khi app mo). applicationId truyen vao thi chi dung neu dang chia se dung application do. */
export async function stopLocationSharing(applicationId?: string) {
  if (applicationId && activeApplicationId !== applicationId) return
  activeApplicationId = null
  lastSentAt = 0
  foregroundWatch?.remove()
  foregroundWatch = null
  const started = await Location.hasStartedLocationUpdatesAsync(TASK_NAME).catch(() => false)
  if (started) await Location.stopLocationUpdatesAsync(TASK_NAME).catch(() => { /* da dung san */ })
}

/** Khoang cach (met) giua 2 toa do theo cong thuc haversine. */
export function distanceMeters(lat1: number, lng1: number, lat2: number, lng2: number) {
  const R = 6_371_000 // ban kinh Trai Dat (m)
  const toRad = (d: number) => (d * Math.PI) / 180
  const dLat = toRad(lat2 - lat1)
  const dLng = toRad(lng2 - lng1)
  const a = Math.sin(dLat / 2) ** 2 + Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLng / 2) ** 2
  return 2 * R * Math.asin(Math.sqrt(a))
}

/** Vi tri hien tai 1 lan (dung cho canh bao "da den noi") - null neu khong co quyen hoac GPS loi. */
export async function getCurrentPositionOrNull() {
  try {
    const perm = await Location.getForegroundPermissionsAsync()
    if (perm.status !== 'granted') return null
    const pos = await Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.High })
    return { lat: pos.coords.latitude, lng: pos.coords.longitude }
  } catch {
    return null
  }
}

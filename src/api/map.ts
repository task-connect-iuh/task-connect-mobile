import { apiFetch } from './client'

// Khop MapController.java (backend proxy VietMap) - goi qua backend, khong goi thang
// maps.vietmap.vn, tranh lo VIETMAP_API_KEY. Port tu task-connect-fe/src/api/map.ts (chi giu
// reverse-geocode, autocomplete, place - mobile chua co chi duong).
export interface GeocodeResult {
  addressText: string
  operatingArea: string
  supported: boolean
  lat: number | null
  lng: number | null
}

/** Toa do -> dia chi gan nhat + khu vuc hoat dong. */
export function reverseGeocodeApi(lat: number, lng: number) {
  return apiFetch<GeocodeResult>(`/map/reverse-geocode?lat=${lat}&lng=${lng}`)
}

export interface AddressSuggestionApi {
  refId: string
  label: string
  addressText: string
  operatingArea: string
  /** Chi khac null khi backend fallback sang Photon (VietMap het quota) - da co toa do san,
   *  khac VietMap phai goi rieng resolvePlaceApi(). */
  lat: number | null
  lng: number | null
}

/** Goi y dia chi tu chuoi go tim - KHONG kem toa do, xem resolvePlaceApi(). */
export function autocompleteApi(text: string, signal?: AbortSignal) {
  return apiFetch<AddressSuggestionApi[]>(`/map/autocomplete?text=${encodeURIComponent(text)}`, { signal })
}

export interface PlaceDetailApi {
  addressText: string
  operatingArea: string
  lat: number
  lng: number
}

/** Phan giai 1 goi y (refId) thanh dia chi day du + toa do - goi khi nguoi dung chon 1 dong. */
export function resolvePlaceApi(refId: string) {
  return apiFetch<PlaceDetailApi>(`/map/place?refId=${encodeURIComponent(refId)}`)
}

export interface ResolvedAddress {
  addressText: string
  operatingArea: string
  lat: number
  lng: number
}

export interface LatLngApi {
  lat: number
  lng: number
}

export interface RouteResultApi {
  distanceMeters: number
  durationSeconds: number
  path: LatLngApi[]
}

/** Chi duong giua 2 diem qua backend (proxy VietMap) - mac dinh xe may, phuong tien pho bien nhat cua Tasker. */
export function getRouteApi(fromLat: number, fromLng: number, toLat: number, toLng: number, vehicle: 'car' | 'motorcycle' = 'motorcycle') {
  return apiFetch<RouteResultApi>(
    `/map/route?fromLat=${fromLat}&fromLng=${fromLng}&toLat=${toLat}&toLng=${toLng}&vehicle=${vehicle}`,
  )
}

/** Phan giai 1 goi y thanh dia chi + toa do that - bo qua buoc goi Place khi goi y da co toa do san. */
export async function resolveSuggestion(suggestion: AddressSuggestionApi): Promise<ResolvedAddress> {
  if (suggestion.lat != null && suggestion.lng != null) {
    return { addressText: suggestion.addressText, operatingArea: suggestion.operatingArea, lat: suggestion.lat, lng: suggestion.lng }
  }
  const place = await resolvePlaceApi(suggestion.refId)
  return {
    addressText: place.addressText || suggestion.addressText,
    operatingArea: place.operatingArea || suggestion.operatingArea,
    lat: place.lat,
    lng: place.lng,
  }
}

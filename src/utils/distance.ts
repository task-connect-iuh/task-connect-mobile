/**
 * Format khoang cach (km) thanh chuoi hien thi cho nguoi dung.
 * < 1 km: hien thi "X m"
 * >= 1 km: hien thi "X,X km" (1 chu so thap phan, dau phay theo 22-vietnamese-copy.md)
 */
export function formatDistance(km: number): string {
  if (km < 1) {
    const meters = Math.round(km * 1000)
    return `${meters} m`
  }
  return `${km.toFixed(1).replace('.', ',')} km`
}

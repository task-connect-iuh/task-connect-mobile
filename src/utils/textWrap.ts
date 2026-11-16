// Tien ich chong xuong dong xau cho chu tieng Viet tren man hep: giu so tien dinh voi don vi "đ" va cac cum ngan
// (vd "300.000 đ" khong bi tach thanh "300.000" / "đ" o 2 dong).

/** Dau cach khong ngat dong - dung giua so va don vi tien. */
export const NBSP = '\u00A0'

/** Doi dau cach giua chu so va "đ"/"₫" thanh NBSP trong chuoi bat ky (vd noi dung tin he thong, thong bao do server gui). */
export function keepMoneyTogether(text: string): string {
  return text.replace(/(\d)\s+(đ|₫)/g, `$1${NBSP}$2`)
}

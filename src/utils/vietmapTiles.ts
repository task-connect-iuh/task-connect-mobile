// Tilemap key VietMap cho ban do raster trong WebView (VietmapPicker, LiveTaskerMap). Key nay buoc phai cong
// khai de MapLibre tai duoc tile (giong VITE_VIETMAP_TILEMAP_KEY ben web), khac apikey dung cho
// geocode/route - cai do luon goi qua backend proxy (/map/...), khong nam trong app.
// Lay key tai https://maps.vietmap.vn/
export const VIETMAP_TILEMAP_KEY = '1d3218bd2c624ab09419e4bdb8789a029daa7cfd28817b44'

/** URL tile raster @2x cua VietMap cho MapLibre (dang mau {z}/{x}/{y}). */
export const VIETMAP_RASTER_TILE_URL = `https://maps.vietmap.vn/api/tm/{z}/{x}/{y}@2x.png?apikey=${VIETMAP_TILEMAP_KEY}`

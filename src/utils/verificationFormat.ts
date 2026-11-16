// Ham dinh dang/kiem tra dung chung cho 2 man xac thuc cua Tasker (KycScreen, TaskerSkillsScreen,
// TaskerSkillFormScreen) - port tu cac ham cuc bo cua KycPage.tsx/TaskerSkillsPage.tsx va
// utils/formatName.ts (web), gom 1 cho vi mobile dung lai o nhieu man.

/**
 * Chuan hoa ho ten kieu "Title Case" (viet hoa chu cai dau moi tu, phan con lai viet thuong),
 * gom nhieu khoang trang lien tiep thanh mot - vd "NGUYỄN THỊ MAI" -> "Nguyễn Thị Mai".
 */
export function toTitleCase(value: string): string {
  return value
    .trim()
    .replace(/\s+/g, ' ')
    .split(' ')
    .map((word) => word.charAt(0).toLocaleUpperCase('vi') + word.slice(1).toLocaleLowerCase('vi'))
    .join(' ')
}

/** Ghep Date thanh chuoi "yyyy-mm-dd" theo gio dia phuong (khong dung toISOString vi quy ve UTC, co the lech 1 ngay). */
function toIsoDate(d: Date): string {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
}

/** Ngay hom nay dang "yyyy-mm-dd" - so sanh truc tiep bang so sanh chuoi voi ngay nguoi dung nhap. */
export function todayDateString(): string {
  return toIsoDate(new Date())
}

/** Ngay hom qua dang "yyyy-mm-dd" - ngay lon nhat chon duoc cho truong phai o trong qua khu nhu ngay sinh. */
export function yesterdayDateString(): string {
  const d = new Date()
  d.setDate(d.getDate() - 1)
  return toIsoDate(d)
}

/** Ngay "yyyy-mm-dd" (hoac ISO datetime) -> "dd/mm/yyyy" de hien thi, khop formatDate cua web. */
export function formatDate(iso: string): string {
  return new Date(iso.length === 10 ? `${iso}T00:00:00` : iso).toLocaleDateString('vi-VN')
}

/** Ngay gio day du theo locale vi-VN - dung cho "Nop luc ..." o ho so da gui. */
export function formatDateTime(iso: string): string {
  return new Date(iso).toLocaleString('vi-VN')
}

/** Che giua so CCCD/CMND, chi lo 6 so dau va 2 so cuoi - vd "079203004512" -> "079203••••12". */
export function maskIdNumber(value: string): string {
  if (value.length <= 8) return value
  return `${value.slice(0, 6)}${'•'.repeat(value.length - 8)}${value.slice(-2)}`
}

/** Suy ra content-type cua file vua chon (expo-image-picker/expo-document-picker), fallback theo duoi file khi thieu mimeType. */
export function guessFileContentType(uri: string, mimeType?: string | null): string | null {
  if (mimeType) return mimeType === 'image/jpg' ? 'image/jpeg' : mimeType
  const ext = uri.split('?')[0].split('.').pop()?.toLowerCase()
  if (ext === 'jpg' || ext === 'jpeg') return 'image/jpeg'
  if (ext === 'png') return 'image/png'
  if (ext === 'webp') return 'image/webp'
  if (ext === 'pdf') return 'application/pdf'
  return null
}

import { Badge } from './Badge'

/**
 * Nhan "Viec can gap" (2026-11-15, V115) - mau vang theo yeu cau nguoi dung: dung tong "warning" co san cua Badge (warningTint
 * / warning, ho amber), KHONG dung mau danh rieng cho tien. Van chi la nhan trung tinh, KHONG dem nguoc. Dong bo voi
 * UrgentBadge o web; dung o the viec cua Poster, feed, carousel va the viec cua Tasker.
 */
export function UrgentBadge() {
  return <Badge tone="warning" icon="zap">Việc cần gấp</Badge>
}

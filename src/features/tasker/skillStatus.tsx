import { Feather } from '@expo/vector-icons'
import type { CertificationStatus, TaskerSkillResponse } from '../../api/users'
import { Badge } from '../../components/Badge'

// Nhan/tone/icon trang thai ky nang + chung chi dung chung cho TaskerSkillsScreen va
// TaskerSkillDetailScreen - khop skillStatusBadge/CERTIFICATION_STATUS_* cua TaskerSkillsPage.tsx
// (web), icon Lucide doi sang Feather gan nghia nhat.

// Icon theo ma nhom dich vu (user_service_categories.code, seed V4) - chi de trang tri.
export const CATEGORY_ICON: Record<string, keyof typeof Feather.glyphMap> = {
  DIEN_DAN_DUNG: 'zap',
  DIEN_LANH: 'wind',
  DIEN_CONG_NGHIEP_NHO: 'settings',
  CAP_THOAT_NUOC: 'droplet',
  THIET_BI_NUOC: 'tool',
}

export const CERTIFICATION_STATUS_TONE: Record<CertificationStatus, 'warning' | 'success' | 'danger' | 'neutral'> = {
  PENDING_REVIEW: 'warning',
  APPROVED: 'success',
  REJECTED: 'danger',
  EXPIRED: 'neutral',
  CANCELLED: 'neutral',
}

export const CERTIFICATION_STATUS_LABEL: Record<CertificationStatus, string> = {
  PENDING_REVIEW: 'Chờ duyệt',
  APPROVED: 'Đã duyệt',
  REJECTED: 'Bị từ chối',
  EXPIRED: 'Hết hạn',
  CANCELLED: 'Đã huỷ',
}

export const CERTIFICATION_STATUS_ICON: Record<CertificationStatus, keyof typeof Feather.glyphMap> = {
  PENDING_REVIEW: 'clock',
  APPROVED: 'check-circle',
  REJECTED: 'x-circle',
  EXPIRED: 'calendar',
  CANCELLED: 'x',
}

/** Badge trang thai ho so ky nang cua 1 nhom dich vu - "Chua khai bao" khi chua tung nop. */
export function SkillStatusBadge({ skill }: { skill: TaskerSkillResponse | undefined }) {
  if (!skill) return <Badge tone="neutral">Chưa khai báo</Badge>
  if (skill.verificationStatus === 'VERIFIED') return <Badge tone="success" icon="check-circle">Đã xác minh</Badge>
  if (skill.verificationStatus === 'REJECTED') return <Badge tone="danger" icon="x-circle">Bị từ chối</Badge>
  if (skill.verificationStatus === 'CANCELLED') return <Badge tone="neutral" icon="x">Đã huỷ</Badge>
  return <Badge tone="warning" icon="clock">Chờ duyệt</Badge>
}

/** Khoang gia da khai ra chuoi hien thi, vd "150.000₫ – 500.000₫"; null neu khong khai gia. */
export function formatPriceRange(skill: TaskerSkillResponse): string | null {
  if (skill.priceMin == null && skill.priceMax == null) return null
  const min = skill.priceMin != null ? `${skill.priceMin.toLocaleString('vi-VN')}₫` : '—'
  const max = skill.priceMax != null ? `${skill.priceMax.toLocaleString('vi-VN')}₫` : '—'
  return `${min} – ${max}`
}

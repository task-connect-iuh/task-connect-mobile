import { useState, type ReactNode } from 'react'
import { Image, Linking, Modal, ScrollView, StyleSheet, Text, useWindowDimensions, View } from 'react-native'
import { Pressable } from '../../../components/Pressable'
import { SafeAreaView } from 'react-native-safe-area-context'
import { Feather } from '@expo/vector-icons'
import type { SuppliesStatus, TaskStatus } from '../../../api/tasks'
import { Badge } from '../../../components/Badge'
import { CATEGORY_ICON_BY_NAME, TASK_STATUS_LABEL, TASK_STATUS_TONE } from '../../poster/taskStatus'
import { LOCATION_TYPE_LABELS } from '../../../utils/locationType'
import { formatVnd } from '../../../utils/chatFormat'
import { borderWidth, colors, radius, spacing, typography } from '../../../theme/tokens'
import { ImageViewer } from './ChatBits'

// Khop SUPPLIES_STATUS_LABELS cua web (task-connect-fe/src/utils/suppliesStatus.ts).
const SUPPLIES_LABEL: Record<SuppliesStatus, string> = {
  FULL: 'Tôi đã có sẵn vật tư',
  PARTIAL: 'Có một phần, cần mang thêm',
  UNKNOWN: 'Chưa rõ, cần Tasker tư vấn',
}
const WEEKDAYS = ['Chủ nhật', 'Thứ 2', 'Thứ 3', 'Thứ 4', 'Thứ 5', 'Thứ 6', 'Thứ 7']

/** Du lieu cong viec cho the xem nhanh - lap tu PosterTaskResponse (Poster) hoac MyApplicationResponse (Tasker). */
export interface TaskQuickViewData {
  title: string
  description: string
  categoryName: string
  imageUrls: string[]
  addressText: string
  lat: number | null
  lng: number | null
  locationType: string | null
  arrivalNotes: string | null
  suppliesStatus: SuppliesStatus
  suppliesNote: string | null
  scheduledAt: string | null
  budgetAmount: number | null
  // Gia da chot (Poster: finalAmount, Tasker: agreedPriceAmount) - null thi hien ngan sach ban dau.
  finalAmount: number | null
  // Luc dang viec - chi Poster co (MyApplicationResponse cua Tasker khong kem).
  createdAt: string | null
  status: TaskStatus | null
}

/** "Thứ 7, 09:00" va "31/10/2026" tach 2 dong cho o thoi gian. */
function splitSchedule(iso: string | null) {
  if (!iso) return { main: 'Chưa xác định', sub: 'Thoả thuận qua tin nhắn' }
  const d = new Date(iso)
  const p = (n: number) => String(n).padStart(2, '0')
  return { main: `${WEEKDAYS[d.getDay()]}, ${p(d.getHours())}:${p(d.getMinutes())}`, sub: `${p(d.getDate())}/${p(d.getMonth() + 1)}/${d.getFullYear()}` }
}

/** "09:00 · 28/10/2026" cho dong "Đăng lúc". */
function formatDateTime(iso: string) {
  const d = new Date(iso)
  const p = (n: number) => String(n).padStart(2, '0')
  return `${p(d.getHours())}:${p(d.getMinutes())} · ${p(d.getDate())}/${p(d.getMonth() + 1)}/${d.getFullYear()}`
}

/** 1 dong thong tin co icon tron ben trai (dia diem, vat tu...). */
function InfoLine({ icon, label, value }: { icon: keyof typeof Feather.glyphMap, label: string, value: string }) {
  return (
    <View style={styles.infoLine}>
      <View style={styles.infoIcon}><Feather name={icon} size={16} color={colors.brandStrong} /></View>
      <View style={styles.flex1}>
        <Text style={styles.infoLabel}>{label}</Text>
        <Text style={styles.infoValue}>{value}</Text>
      </View>
    </View>
  )
}

/** Khoi noi dung co tieu de muc. */
function Section({ title, children }: { title: string, children: ReactNode }) {
  return (
    <View style={styles.section}>
      <Text style={styles.sectionTitle}>{title}</Text>
      {children}
    </View>
  )
}

/**
 * "Xem nhanh cong viec" trong khung chat - sheet gan toan man hinh hien DAY DU chi tiet cong viec (thay cho
 * TaskInfoModal chi co mo ta + 3 dong): anh (vuot ngang, bam de phong to), nhom dich vu, trang thai, thoi gian,
 * ngan sach / gia da chot, mo ta, dia diem (loai dia diem, luu y khi toi, mo ban do), vat tu, luc dang.
 */
export function TaskQuickView({ visible, task, onClose }: { visible: boolean, task: TaskQuickViewData, onClose: () => void }) {
  const { width } = useWindowDimensions()
  const [page, setPage] = useState(0)
  const [viewerIndex, setViewerIndex] = useState<number | null>(null)
  const hasImages = task.imageUrls.length > 0
  const schedule = splitSchedule(task.scheduledAt)
  const amount = task.finalAmount ?? task.budgetAmount
  const categoryIcon = (CATEGORY_ICON_BY_NAME[task.categoryName] ?? 'tool') as keyof typeof Feather.glyphMap
  const locationLabel = task.locationType ? (LOCATION_TYPE_LABELS as Record<string, string>)[task.locationType] ?? task.locationType : null

  const openMap = () => {
    if (task.lat == null || task.lng == null) return
    Linking.openURL(`https://www.google.com/maps/search/?api=1&query=${task.lat},${task.lng}`)
      .catch(() => Linking.openURL(`geo:${task.lat},${task.lng}?q=${task.lat},${task.lng}`))
      .catch(() => { /* may khong co ung dung ban do - bo qua */ })
  }

  return (
    <Modal visible={visible} animationType="slide" onRequestClose={onClose} statusBarTranslucent>
      <SafeAreaView style={styles.root} edges={['top', 'bottom']}>
        <View style={styles.topBar}>
          <Pressable onPress={onClose} hitSlop={12} style={({ pressed }) => [styles.iconBtn, pressed && styles.pressed]} accessibilityLabel="Đóng">
            <Feather name="x" size={22} color={colors.textTitle} />
          </Pressable>
          <Text style={styles.topTitle}>Chi tiết công việc</Text>
          <View style={styles.iconBtn} />
        </View>

        <ScrollView contentContainerStyle={styles.scroll} showsVerticalScrollIndicator={false}>
          {hasImages ? (
            <View>
              <ScrollView
                horizontal pagingEnabled showsHorizontalScrollIndicator={false}
                onMomentumScrollEnd={(e) => setPage(Math.round(e.nativeEvent.contentOffset.x / width))}
              >
                {task.imageUrls.map((url, i) => (
                  <Pressable key={url} onPress={() => setViewerIndex(i)}>
                    <Image source={{ uri: url }} style={[styles.image, { width }]} resizeMode="cover" />
                  </Pressable>
                ))}
              </ScrollView>
              {task.imageUrls.length > 1 ? (
                <View style={styles.pageCounter}>
                  <Text style={styles.pageCounterText}>{`${page + 1}/${task.imageUrls.length}`}</Text>
                </View>
              ) : null}
            </View>
          ) : null}

          <View style={styles.body}>
            <View style={styles.chipRow}>
              <View style={styles.categoryChip}>
                <Feather name={categoryIcon} size={14} color={colors.brandStrong} />
                <Text style={styles.categoryText}>{task.categoryName}</Text>
              </View>
              {task.status ? <Badge tone={TASK_STATUS_TONE[task.status]}>{TASK_STATUS_LABEL[task.status]}</Badge> : null}
            </View>

            <Text style={styles.title}>{task.title}</Text>

            <View style={styles.factRow}>
              <View style={styles.fact}>
                <View style={styles.factHead}>
                  <Feather name="clock" size={14} color={colors.textMuted} />
                  <Text style={styles.factLabel}>Thời gian</Text>
                </View>
                <Text style={styles.factValue} numberOfLines={1}>{schedule.main}</Text>
                <Text style={styles.factSub}>{schedule.sub}</Text>
              </View>
              <View style={[styles.fact, styles.factMoney]}>
                <View style={styles.factHead}>
                  <Feather name="credit-card" size={14} color={colors.moneyStrong} />
                  <Text style={[styles.factLabel, { color: colors.moneyStrong }]}>{task.finalAmount != null ? 'Giá đã chốt' : 'Ngân sách'}</Text>
                </View>
                <Text style={[styles.factValue, styles.moneyValue]} numberOfLines={1}>{amount != null ? formatVnd(amount) : 'Thoả thuận'}</Text>
                <Text style={styles.factSub}>
                  {task.finalAmount != null && task.budgetAmount != null && task.finalAmount !== task.budgetAmount
                    ? `Ban đầu ${formatVnd(task.budgetAmount)}`
                    : task.finalAmount != null ? 'Đúng ngân sách ban đầu' : 'Mức người đăng đặt'}
                </Text>
              </View>
            </View>

            <Section title="Mô tả công việc">
              <Text style={styles.description}>{task.description || 'Người đăng chưa mô tả thêm.'}</Text>
            </Section>

            <Section title="Địa điểm">
              <InfoLine icon="map-pin" label="Địa chỉ" value={task.addressText} />
              {locationLabel ? <InfoLine icon="home" label="Loại địa điểm" value={locationLabel} /> : null}
              {task.arrivalNotes ? <InfoLine icon="info" label="Lưu ý khi tới nơi" value={task.arrivalNotes} /> : null}
              {task.lat != null && task.lng != null ? (
                <Pressable onPress={openMap} style={({ pressed }) => [styles.mapBtn, pressed && styles.pressed]}>
                  <Feather name="map" size={16} color={colors.brand} />
                  <Text style={styles.mapBtnText}>Mở bản đồ</Text>
                </Pressable>
              ) : null}
            </Section>

            <Section title="Vật tư">
              <InfoLine icon="package" label="Tình trạng" value={SUPPLIES_LABEL[task.suppliesStatus] ?? task.suppliesStatus} />
              {task.suppliesNote ? <InfoLine icon="file-text" label="Mô tả thêm" value={task.suppliesNote} /> : null}
            </Section>

            {task.createdAt ? <Text style={styles.footnote}>{`Đăng lúc ${formatDateTime(task.createdAt)}`}</Text> : null}
          </View>
        </ScrollView>

        {viewerIndex !== null ? (
          <ImageViewer
            images={task.imageUrls.map((url, i) => ({ url, fileName: `Ảnh ${i + 1}` }))}
            startIndex={viewerIndex}
            onClose={() => setViewerIndex(null)}
          />
        ) : null}
      </SafeAreaView>
    </Modal>
  )
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: colors.bgApp },
  flex1: { flex: 1 },
  topBar: {
    flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: spacing.sp2,
    paddingVertical: spacing.sp1, borderBottomWidth: borderWidth.hair, borderBottomColor: colors.borderSubtle, backgroundColor: colors.bgApp,
  },
  iconBtn: { width: spacing.tapMin, height: spacing.tapMin, alignItems: 'center', justifyContent: 'center' },
  topTitle: { fontFamily: typography.fontBold, fontSize: typography.bodyLg.fontSize, lineHeight: typography.bodyLg.lineHeight, color: colors.textTitle },
  pressed: { transform: [{ translateY: 1 }] },
  scroll: { paddingBottom: spacing.sp8 },
  image: { height: 240, backgroundColor: colors.bgSunken },
  pageCounter: {
    position: 'absolute', right: spacing.sp3, bottom: spacing.sp3, paddingHorizontal: spacing.sp3, paddingVertical: 2,
    borderRadius: radius.pill, backgroundColor: 'rgba(20,32,28,0.6)',
  },
  pageCounterText: { fontFamily: typography.fontSemibold, fontSize: typography.xs.fontSize, lineHeight: typography.xs.lineHeight, color: colors.white, fontVariant: ['tabular-nums'] },
  body: { padding: spacing.gutterMobile, gap: spacing.sp4 },
  chipRow: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: spacing.sp2 },
  categoryChip: {
    flexDirection: 'row', alignItems: 'center', gap: spacing.sp1, paddingHorizontal: spacing.sp3, paddingVertical: spacing.sp1,
    borderRadius: radius.pill, backgroundColor: colors.brandTint,
  },
  categoryText: { fontFamily: typography.fontSemibold, fontSize: typography.sm.fontSize, lineHeight: typography.sm.lineHeight, color: colors.brandStrong },
  title: { fontFamily: typography.fontBold, fontSize: typography.h2.fontSize, lineHeight: typography.h2.lineHeight, letterSpacing: typography.h2.letterSpacing, color: colors.textTitle },
  factRow: { flexDirection: 'row', gap: spacing.sp3 },
  fact: {
    flex: 1, gap: 2, padding: spacing.sp3, borderRadius: radius.lg, backgroundColor: colors.surfaceCard,
    borderWidth: borderWidth.hair, borderColor: colors.borderSubtle,
  },
  factMoney: { backgroundColor: colors.moneyTint, borderColor: colors.moneyTintStrong },
  factHead: { flexDirection: 'row', alignItems: 'center', gap: spacing.sp1, marginBottom: spacing.sp1 },
  factLabel: { fontFamily: typography.fontMedium, fontSize: typography.xs.fontSize, lineHeight: typography.xs.lineHeight, color: colors.textMuted },
  factValue: { fontFamily: typography.fontBold, fontSize: typography.body.fontSize, lineHeight: typography.body.lineHeight, color: colors.textTitle },
  moneyValue: { fontFamily: typography.fontBlack, color: colors.moneyStrong, fontVariant: ['tabular-nums'] },
  factSub: { fontFamily: typography.fontCore, fontSize: typography.xs.fontSize, lineHeight: typography.xs.lineHeight, color: colors.textMuted },
  section: {
    gap: spacing.sp3, padding: spacing.sp4, borderRadius: radius.lg, backgroundColor: colors.surfaceCard,
    borderWidth: borderWidth.hair, borderColor: colors.borderSubtle,
  },
  sectionTitle: { fontFamily: typography.fontBold, fontSize: typography.body.fontSize, lineHeight: typography.body.lineHeight, color: colors.textTitle },
  description: { fontFamily: typography.fontCore, fontSize: typography.body.fontSize, lineHeight: typography.body.lineHeight, color: colors.textBody },
  infoLine: { flexDirection: 'row', alignItems: 'flex-start', gap: spacing.sp3 },
  infoIcon: { width: 32, height: 32, borderRadius: radius.pill, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.brandTint },
  infoLabel: { fontFamily: typography.fontMedium, fontSize: typography.xs.fontSize, lineHeight: typography.xs.lineHeight, color: colors.textMuted },
  infoValue: { fontFamily: typography.fontCore, fontSize: typography.body.fontSize, lineHeight: typography.body.lineHeight, color: colors.textBody },
  mapBtn: {
    flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: spacing.sp2, minHeight: spacing.tapMin,
    borderRadius: radius.pill, borderWidth: borderWidth.hair, borderColor: colors.borderBrand,
  },
  mapBtnText: { fontFamily: typography.fontSemibold, fontSize: typography.body.fontSize, lineHeight: typography.body.lineHeight, color: colors.brand },
  footnote: { fontFamily: typography.fontCore, fontSize: typography.sm.fontSize, lineHeight: typography.sm.lineHeight, color: colors.textMuted, textAlign: 'center' },
})

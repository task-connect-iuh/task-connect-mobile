import { useMemo, useState } from 'react'
import { StyleSheet, Text, View } from 'react-native'
import { Pressable } from '../../../components/Pressable'
import { Feather } from '@expo/vector-icons'
import type { AvailabilitySlotResponse } from '../../../api/users'
import { Alert } from '../../../components/Alert'
import { BottomSheet } from '../../../components/BottomSheet'
import { Button } from '../../../components/Button'
import { TimeSelect } from '../../../components/TimeSelect'
import { colors, radius, spacing, typography } from '../../../theme/tokens'
import { DAY_LABELS, DAY_SHORT_LABELS } from '../../../utils/dayOfWeek'

// Lich tuan cua Tasker (che do "Tu chon khung gio") ve kieu dong thoi gian. Cac ngay co CUNG bo khung gio duoc gop vao 1 dong
// (vd "Thu 2 – Thu 6" cung 08:00–12:00), chi ngay co lich moi hien; chua co lich thi 1 khoi rong gon. Them/sua trong
// BottomSheet: chon nhieu ngay bang vong tron, chon nhanh buoi hoac tu chon gio, xem truoc tren truc. Sua 1 khung gio cua
// dong gop = sua cho ca nhom ngay (bo bot ngay = xoa khung gio ngay do, them ngay = tao moi). Logic goi API + kiem tra trung gio
// van nam o ProfileScreen (truyen vao qua onAdd/onUpdate/onDelete).

const DAYS = [1, 2, 3, 4, 5, 6, 7]
const AXIS_TICKS = [0, 6, 12, 18, 24]

// Moc chon nhanh - chi la tien ich dien san gio bat dau/ket thuc, Tasker van sua tu do o "Tu chon".
const PRESETS: { label: string, icon: keyof typeof Feather.glyphMap, start: string, end: string }[] = [
  { label: 'Sáng', icon: 'sunrise', start: '08:00', end: '12:00' },
  { label: 'Chiều', icon: 'sun', start: '13:00', end: '17:00' },
  { label: 'Tối', icon: 'moon', start: '18:00', end: '21:00' },
  { label: 'Cả ngày', icon: 'clock', start: '08:00', end: '17:00' },
]

/** "08:30" -> 8.5 (gio thap phan) de dat vi tri thanh tren truc. */
function toHours(hhmm: string): number {
  const [h, m] = hhmm.slice(0, 5).split(':').map(Number)
  return h + m / 60
}

/** Do dai khung gio dang "4 giờ" / "2 giờ 30 phút". */
function durationLabel(start: string, end: string): string {
  const minutes = Math.round((toHours(end) - toHours(start)) * 60)
  if (minutes <= 0) return ''
  const h = Math.floor(minutes / 60)
  const m = minutes % 60
  return [h > 0 ? `${h} giờ` : '', m > 0 ? `${m} phút` : ''].filter(Boolean).join(' ')
}

/** Nhan nhom ngay: 3+ ngay lien tiep -> "Thứ 2 – Thứ 6", con lai liet ke "Thứ 2, Thứ 4". */
function daysLabel(days: number[]): string {
  const sorted = [...days].sort((a, b) => a - b)
  const consecutive = sorted.every((d, i) => i === 0 || d === sorted[i - 1] + 1)
  if (sorted.length >= 3 && consecutive) return `${DAY_LABELS[sorted[0]]} – ${DAY_LABELS[sorted[sorted.length - 1]]}`
  return sorted.map((d) => DAY_LABELS[d]).join(', ')
}

/** "08:00" tu "08:00:00". */
const hm = (t: string) => t.slice(0, 5)

interface WeeklyScheduleProps {
  slots: AvailabilitySlotResponse[]
  loading: boolean
  busy: boolean
  error: string
  /** Them cung 1 khung gio cho nhieu ngay - tra true khi them xong (dong tam), false khi loi (giu tam, hien error). */
  onAdd: (days: number[], start: string, end: string) => Promise<boolean>
  onUpdate: (slotId: string, day: number, start: string, end: string) => Promise<boolean>
  onDelete: (slotId: string) => Promise<boolean>
  /** Xoa thong bao loi cu khi mo tam moi. */
  onClearError: () => void
}

/** 1 khung gio cua 1 dong gop: cung gio bat dau/ket thuc tren nhieu ngay, kem id slot tung ngay. */
interface RangeInGroup {
  start: string
  end: string
  slotIdByDay: Map<number, string>
}

/** 1 dong hien thi: nhom ngay co cung bo khung gio. */
interface DayGroup {
  key: string
  days: number[]
  ranges: RangeInGroup[]
}

type SheetState =
  | { mode: 'add', days: Set<number>, start: string, end: string }
  | { mode: 'edit', original: RangeInGroup, days: Set<number>, start: string, end: string }

/** Thanh tren truc 0-24h dat theo phan tram (left/width) cho 1 khung gio. */
function bar(start: string, end: string) {
  const s = Math.max(0, Math.min(24, toHours(start)))
  const e = Math.max(s, Math.min(24, toHours(end)))
  return { left: `${(s / 24) * 100}%` as const, width: `${Math.max(((e - s) / 24) * 100, 2)}%` as const }
}

/** Gop cac ngay co cung bo khung gio (cung danh sach start-end) thanh 1 dong, sap theo ngay dau nhom. */
function groupByPattern(slots: AvailabilitySlotResponse[]): DayGroup[] {
  const byDay = new Map<number, AvailabilitySlotResponse[]>()
  for (const s of slots) byDay.set(s.dayOfWeek, [...(byDay.get(s.dayOfWeek) ?? []), s])
  const groups = new Map<string, DayGroup>()
  for (const day of DAYS) {
    const list = (byDay.get(day) ?? []).sort((a, b) => a.startTime.localeCompare(b.startTime))
    if (list.length === 0) continue
    const key = list.map((s) => `${hm(s.startTime)}-${hm(s.endTime)}`).join('|')
    const group: DayGroup = groups.get(key) ?? { key, days: [], ranges: list.map((s) => ({ start: hm(s.startTime), end: hm(s.endTime), slotIdByDay: new Map<number, string>() })) }
    group.days.push(day)
    list.forEach((s, i) => group.ranges[i].slotIdByDay.set(day, s.id))
    groups.set(key, group)
  }
  return [...groups.values()].sort((a, b) => a.days[0] - b.days[0])
}

/** Lich tuan dang dong thoi gian (gop ngay cung khung gio) + tam them/sua khung gio ranh (xem chu thich dau file). */
export function WeeklySchedule({ slots, loading, busy, error, onAdd, onUpdate, onDelete, onClearError }: WeeklyScheduleProps) {
  const [sheet, setSheet] = useState<SheetState | null>(null)

  const groups = useMemo(() => groupByPattern(slots), [slots])
  const activeDays = useMemo(() => new Set(slots.map((s) => s.dayOfWeek)).size, [slots])

  /** Mo tam them khung gio, chon san cac ngay (neu co). */
  const openAdd = (days?: number[]) => {
    onClearError()
    setSheet({ mode: 'add', days: new Set(days ?? [1, 2, 3, 4, 5]), start: '08:00', end: '12:00' })
  }
  /** Mo tam sua 1 khung gio cua dong gop - ap dung cho ca nhom ngay. */
  const openEdit = (range: RangeInGroup) => {
    onClearError()
    setSheet({ mode: 'edit', original: range, days: new Set(range.slotIdByDay.keys()), start: range.start, end: range.end })
  }

  /** Bam vong tron ngay trong tam (them va sua deu chon nhieu ngay). */
  const toggleDay = (day: number) => setSheet((prev) => {
    if (!prev) return prev
    const days = new Set(prev.days)
    if (days.has(day)) days.delete(day)
    else days.add(day)
    return { ...prev, days }
  })

  /** Luu tam. Them: onAdd 1 lan. Sua nhom: xoa ngay bi bo, cap nhat gio ngay giu lai (neu doi), them ngay moi; dong tam khi tat ca thanh cong. */
  const submit = async () => {
    if (!sheet) return
    const days = [...sheet.days].sort((a, b) => a - b)
    if (sheet.mode === 'add') {
      if (await onAdd(days, sheet.start, sheet.end)) setSheet(null)
      return
    }
    const { original, start, end } = sheet
    const timeChanged = start !== original.start || end !== original.end
    for (const [day, slotId] of original.slotIdByDay) {
      if (!sheet.days.has(day) && !(await onDelete(slotId))) return
    }
    for (const [day, slotId] of original.slotIdByDay) {
      if (sheet.days.has(day) && timeChanged && !(await onUpdate(slotId, day, start, end))) return
    }
    const added = days.filter((d) => !original.slotIdByDay.has(d))
    if (added.length > 0 && !(await onAdd(added, start, end))) return
    setSheet(null)
  }

  /** Xoa khung gio dang sua cho ca nhom ngay. */
  const remove = async () => {
    if (sheet?.mode !== 'edit') return
    for (const slotId of sheet.original.slotIdByDay.values()) {
      if (!(await onDelete(slotId))) return
    }
    setSheet(null)
  }

  const preview = sheet ? bar(sheet.start, sheet.end) : null
  const validRange = sheet ? sheet.end > sheet.start : false
  const editingGroupSize = sheet?.mode === 'edit' ? sheet.original.slotIdByDay.size : 0

  return (
    <View style={styles.wrap}>
      <View style={styles.headRow}>
        <View style={styles.flex1}>
          <Text style={styles.headTitle}>Lịch rảnh trong tuần</Text>
          <Text style={styles.headSub}>{slots.length > 0 ? `${activeDays}/7 ngày có lịch` : 'Chưa có khung giờ nào'}</Text>
        </View>
        <Pressable onPress={() => openAdd()} disabled={busy} style={({ pressed }) => [styles.addBtn, pressed && styles.addBtnPressed]} accessibilityRole="button">
          <Feather name="plus" size={18} color={colors.textOnBrand} />
          <Text style={styles.addBtnText}>Thêm</Text>
        </Pressable>
      </View>

      {error && !sheet ? <Alert tone="danger" title="Không thực hiện được">{error}</Alert> : null}

      {slots.length === 0 && !loading ? (
        <Pressable onPress={() => openAdd()} disabled={busy} style={({ pressed }) => [styles.empty, pressed && styles.emptyPressed]}>
          <View style={styles.emptyIcon}><Feather name="calendar" size={20} color={colors.brandStrong} /></View>
          <View style={styles.flex1}>
            <Text style={styles.emptyTitle}>Chưa khai báo lịch rảnh</Text>
            <Text style={styles.emptyText}>Thêm khung giờ để Poster biết khi nào bạn nhận việc.</Text>
          </View>
        </Pressable>
      ) : null}

      {groups.map((g) => (
        <View key={g.key} style={styles.groupCard}>
          <View style={styles.groupHead}>
            <View style={styles.dayDots}>
              {DAYS.map((d) => (
                <View key={d} style={[styles.dayDot, g.days.includes(d) && styles.dayDotOn]}>
                  <Text style={[styles.dayDotText, g.days.includes(d) && styles.dayDotTextOn]}>{DAY_SHORT_LABELS[d]}</Text>
                </View>
              ))}
            </View>
          </View>
          <Text style={styles.groupTitle}>{daysLabel(g.days)}</Text>

          <View style={styles.track}>
            {/* Vach moc 6h/12h/18h mo de nhin nhanh buoi. */}
            {[6, 12, 18].map((t) => <View key={t} style={[styles.tick, { left: `${(t / 24) * 100}%` }]} />)}
            {g.ranges.map((r) => (
              <Pressable key={`${r.start}-${r.end}`} onPress={() => openEdit(r)} disabled={busy} hitSlop={6} style={[styles.bar, bar(r.start, r.end)]} />
            ))}
          </View>
          <View style={styles.axis}>
            {AXIS_TICKS.map((t) => (
              <Text key={t} style={[styles.axisLabel, { left: `${(t / 24) * 100}%` }, t === 24 && styles.axisLabelEnd]}>{`${t}h`}</Text>
            ))}
          </View>

          <View style={styles.slotChips}>
            {g.ranges.map((r) => (
              <Pressable key={`${r.start}-${r.end}`} onPress={() => openEdit(r)} disabled={busy} style={({ pressed }) => [styles.slotChip, pressed && styles.slotChipPressed]}>
                <Feather name="clock" size={13} color={colors.brandStrong} />
                <Text style={styles.slotChipText}>{`${r.start} – ${r.end}`}</Text>
                <Feather name="edit-2" size={12} color={colors.textMuted} />
              </Pressable>
            ))}
            <Pressable onPress={() => openAdd(g.days)} disabled={busy} style={({ pressed }) => [styles.slotChipAdd, pressed && styles.slotChipPressed]} accessibilityLabel={`Thêm khung giờ cho ${daysLabel(g.days)}`}>
              <Feather name="plus" size={13} color={colors.brandStrong} />
            </Pressable>
          </View>
        </View>
      ))}

      <BottomSheet visible={sheet != null} title={sheet?.mode === 'edit' ? 'Sửa khung giờ' : 'Thêm khung giờ rảnh'} onClose={() => setSheet(null)}>
        {sheet ? (
          <>
            <Text style={styles.sheetLabel}>Ngày trong tuần (chọn nhiều ngày)</Text>
            <View style={styles.dayPicker}>
              {DAYS.map((d) => {
                const on = sheet.days.has(d)
                return (
                  <Pressable key={d} onPress={() => toggleDay(d)} style={[styles.pickCircle, on && styles.pickCircleOn]} accessibilityRole="button" accessibilityState={{ selected: on }} accessibilityLabel={DAY_LABELS[d]}>
                    <Text style={[styles.pickText, on && styles.pickTextOn]}>{DAY_SHORT_LABELS[d]}</Text>
                  </Pressable>
                )
              })}
            </View>
            <View style={styles.quickDays}>
              <Pressable onPress={() => setSheet({ ...sheet, days: new Set([1, 2, 3, 4, 5]) })}><Text style={styles.link}>Thứ 2 – Thứ 6</Text></Pressable>
              <Pressable onPress={() => setSheet({ ...sheet, days: new Set([6, 7]) })}><Text style={styles.link}>Cuối tuần</Text></Pressable>
              <Pressable onPress={() => setSheet({ ...sheet, days: new Set(DAYS) })}><Text style={styles.link}>Cả tuần</Text></Pressable>
            </View>

            <Text style={styles.sheetLabel}>Chọn nhanh</Text>
            <View style={styles.presetRow}>
              {PRESETS.map((p) => {
                const on = sheet.start === p.start && sheet.end === p.end
                return (
                  <Pressable key={p.label} onPress={() => setSheet({ ...sheet, start: p.start, end: p.end })} style={({ pressed }) => [styles.preset, on && styles.presetOn, pressed && !on && styles.presetPressed]}>
                    <Feather name={p.icon} size={18} color={on ? colors.textOnBrand : colors.brandStrong} />
                    <Text style={[styles.presetLabel, on && styles.presetLabelOn]}>{p.label}</Text>
                    <Text style={[styles.presetTime, on && styles.presetLabelOn]}>{`${p.start.slice(0, 2)}–${p.end.slice(0, 2)}h`}</Text>
                  </Pressable>
                )
              })}
            </View>

            <Text style={styles.sheetLabel}>Hoặc tự chọn giờ</Text>
            <View style={styles.rangeCard}>
              <View style={styles.rangeLine}>
                <View style={styles.rangeLabel}>
                  <View style={[styles.rangeDot, styles.rangeDotStart]} />
                  <Text style={styles.rangeCaption}>Bắt đầu</Text>
                </View>
                <TimeSelect value={sheet.start} onChange={(v) => setSheet({ ...sheet, start: v })} disabled={busy} />
              </View>
              <View style={styles.rangeDivider} />
              <View style={styles.rangeLine}>
                <View style={styles.rangeLabel}>
                  <View style={[styles.rangeDot, styles.rangeDotEnd]} />
                  <Text style={styles.rangeCaption}>Kết thúc</Text>
                </View>
                <TimeSelect value={sheet.end} onChange={(v) => setSheet({ ...sheet, end: v })} disabled={busy} />
              </View>
            </View>

            {/* Xem truoc khung gio tren truc 24h + tom tat ngay/thoi luong. */}
            <View style={styles.previewCard}>
              <View style={styles.previewTrack}>
                {[6, 12, 18].map((t) => <View key={t} style={[styles.tick, { left: `${(t / 24) * 100}%` }]} />)}
                {preview && validRange ? <View style={[styles.previewBar, preview]} /> : null}
              </View>
              <Text style={styles.previewText}>
                {validRange
                  ? `${sheet.start} – ${sheet.end} · ${durationLabel(sheet.start, sheet.end)}`
                  : 'Giờ kết thúc phải sau giờ bắt đầu.'}
              </Text>
              <Text style={styles.previewDays} numberOfLines={2}>
                {sheet.days.size === 0 ? 'Chưa chọn ngày nào' : daysLabel([...sheet.days])}
              </Text>
            </View>

            {error ? <Alert tone="danger" title="Không thực hiện được">{error}</Alert> : null}

            <Button onPress={() => void submit()} loading={busy} disabled={!validRange || sheet.days.size === 0}>
              {sheet.mode === 'add' ? (sheet.days.size > 1 ? `Thêm cho ${sheet.days.size} ngày` : 'Thêm khung giờ') : 'Lưu thay đổi'}
            </Button>
            {sheet.mode === 'edit' ? (
              <Button variant="ghost" onPress={() => void remove()} disabled={busy}>
                {editingGroupSize > 1 ? `Xoá khung giờ này ở cả ${editingGroupSize} ngày` : 'Xoá khung giờ này'}
              </Button>
            ) : null}
          </>
        ) : null}
      </BottomSheet>
    </View>
  )
}

const styles = StyleSheet.create({
  wrap: { gap: spacing.sp3 },
  flex1: { flex: 1 },
  headRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.sp3 },
  headTitle: { fontFamily: typography.fontBold, fontSize: typography.body.fontSize, lineHeight: typography.body.lineHeight, color: colors.textTitle },
  headSub: { fontFamily: typography.fontCore, fontSize: typography.sm.fontSize, lineHeight: typography.sm.lineHeight, color: colors.textMuted },
  addBtn: { flexDirection: 'row', alignItems: 'center', gap: spacing.sp1, minHeight: spacing.controlHSm + 4, paddingHorizontal: spacing.sp4, borderRadius: radius.pill, backgroundColor: colors.brand },
  addBtnPressed: { backgroundColor: colors.brandStrong },
  addBtnText: { fontFamily: typography.fontSemibold, fontSize: typography.sm.fontSize, lineHeight: typography.sm.lineHeight, color: colors.textOnBrand },

  groupCard: { gap: spacing.sp2, padding: spacing.sp3, borderRadius: radius.lg, backgroundColor: colors.bgSunken },
  groupHead: { flexDirection: 'row', alignItems: 'center' },
  dayDots: { flexDirection: 'row', gap: spacing.sp1 },
  dayDot: { width: 28, height: 28, borderRadius: 14, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.surfaceCard },
  dayDotOn: { backgroundColor: colors.brand },
  dayDotText: { fontFamily: typography.fontSemibold, fontSize: 10, lineHeight: 14, color: colors.textFaint },
  dayDotTextOn: { color: colors.textOnBrand },
  groupTitle: { fontFamily: typography.fontBold, fontSize: typography.body.fontSize, lineHeight: typography.body.lineHeight, color: colors.textTitle },
  track: { height: 20, borderRadius: radius.pill, backgroundColor: colors.surfaceCard, overflow: 'hidden' },
  tick: { position: 'absolute', top: 0, bottom: 0, width: 1, backgroundColor: colors.borderSubtle },
  bar: { position: 'absolute', top: 3, bottom: 3, borderRadius: radius.pill, backgroundColor: colors.brand },
  axis: { height: 14 },
  axisLabel: { position: 'absolute', marginLeft: -6, fontFamily: typography.fontMedium, fontSize: 10, lineHeight: 14, color: colors.textFaint },
  axisLabelEnd: { marginLeft: -16 },
  slotChips: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sp2 },
  slotChip: { flexDirection: 'row', alignItems: 'center', gap: spacing.sp1, paddingHorizontal: spacing.sp3, paddingVertical: spacing.sp1, borderRadius: radius.pill, backgroundColor: colors.surfaceCard },
  slotChipAdd: { width: 30, alignItems: 'center', justifyContent: 'center', paddingVertical: spacing.sp1, borderRadius: radius.pill, backgroundColor: colors.brandTint },
  slotChipPressed: { backgroundColor: colors.brandTintStrong },
  slotChipText: { fontFamily: typography.fontSemibold, fontSize: typography.sm.fontSize, lineHeight: typography.sm.lineHeight, color: colors.brandStrong, fontVariant: ['tabular-nums'] },
  empty: { flexDirection: 'row', alignItems: 'center', gap: spacing.sp3, padding: spacing.sp4, borderRadius: radius.lg, backgroundColor: colors.bgSunken },
  emptyPressed: { backgroundColor: colors.paper2 },
  emptyIcon: { width: 44, height: 44, borderRadius: radius.pill, backgroundColor: colors.brandTint, alignItems: 'center', justifyContent: 'center' },
  emptyTitle: { fontFamily: typography.fontSemibold, fontSize: typography.body.fontSize, lineHeight: typography.body.lineHeight, color: colors.textTitle },
  emptyText: { fontFamily: typography.fontCore, fontSize: typography.sm.fontSize, lineHeight: typography.sm.lineHeight, color: colors.textMuted },

  sheetLabel: { fontFamily: typography.fontSemibold, fontSize: typography.sm.fontSize, lineHeight: typography.sm.lineHeight, color: colors.textMuted },
  dayPicker: { flexDirection: 'row', justifyContent: 'space-between' },
  pickCircle: { width: 42, height: 42, borderRadius: 21, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.bgSunken, borderWidth: 1, borderColor: colors.border },
  pickCircleOn: { backgroundColor: colors.brand, borderColor: colors.brand },
  pickText: { fontFamily: typography.fontSemibold, fontSize: typography.sm.fontSize, lineHeight: typography.sm.lineHeight, color: colors.textBody },
  pickTextOn: { color: colors.textOnBrand },
  quickDays: { flexDirection: 'row', gap: spacing.sp4 },
  link: { fontFamily: typography.fontSemibold, fontSize: typography.sm.fontSize, lineHeight: typography.sm.lineHeight, color: colors.textLink },
  presetRow: { flexDirection: 'row', gap: spacing.sp2 },
  preset: { flex: 1, alignItems: 'center', gap: 2, paddingVertical: spacing.sp3, borderRadius: radius.lg, backgroundColor: colors.brandTint, borderWidth: 1, borderColor: colors.brandTintStrong },
  presetOn: { backgroundColor: colors.brand, borderColor: colors.brand },
  presetPressed: { backgroundColor: colors.brandTintStrong },
  presetLabel: { fontFamily: typography.fontSemibold, fontSize: typography.sm.fontSize, lineHeight: typography.sm.lineHeight, color: colors.brandStrong },
  presetLabelOn: { color: colors.textOnBrand },
  presetTime: { fontFamily: typography.fontCore, fontSize: typography.xs.fontSize, lineHeight: typography.xs.lineHeight, color: colors.textMuted, fontVariant: ['tabular-nums'] },
  rangeCard: { paddingHorizontal: spacing.sp3, borderRadius: radius.lg, backgroundColor: colors.bgSunken },
  rangeLine: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: spacing.sp3, paddingVertical: spacing.sp2 },
  rangeLabel: { flexDirection: 'row', alignItems: 'center', gap: spacing.sp2 },
  rangeDot: { width: 10, height: 10, borderRadius: 5 },
  rangeDotStart: { backgroundColor: colors.brand },
  rangeDotEnd: { backgroundColor: colors.brandStrong },
  rangeDivider: { height: 1, backgroundColor: colors.border },
  rangeCaption: { fontFamily: typography.fontSemibold, fontSize: typography.body.fontSize, lineHeight: typography.body.lineHeight, color: colors.textBody },
  previewCard: { gap: spacing.sp2, padding: spacing.sp4, borderRadius: radius.lg, backgroundColor: colors.brandTint },
  previewTrack: { height: 14, borderRadius: radius.pill, backgroundColor: colors.surfaceCard, overflow: 'hidden' },
  previewBar: { position: 'absolute', top: 2, bottom: 2, borderRadius: radius.pill, backgroundColor: colors.brand },
  previewText: { fontFamily: typography.fontBold, fontSize: typography.body.fontSize, lineHeight: typography.body.lineHeight, color: colors.textTitle, fontVariant: ['tabular-nums'] },
  previewDays: { fontFamily: typography.fontCore, fontSize: typography.sm.fontSize, lineHeight: typography.sm.lineHeight, color: colors.textBody },
})

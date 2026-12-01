import { useMemo, useState } from 'react'
import { StyleSheet, Text, View } from 'react-native'
import { Pressable } from '../../../components/Pressable'
import { Feather } from '@expo/vector-icons'
import { BottomSheet } from '../../../components/BottomSheet'
import { Button } from '../../../components/Button'
import { Card } from '../../../components/Card'
import { Chip } from '../../../components/Chip'
import { DateField } from '../../../components/DateField'
import { todayDateString } from '../../../utils/verificationFormat'
import { FilterPills } from '../../../components/FilterPills'
import { SectionHeader } from '../../../components/SectionHeader'
import { SelectField } from '../../../components/SelectField'
import { colors, radius, spacing, typography } from '../../../theme/tokens'
import { CATEGORY_ICON_BY_NAME } from '../../poster/taskStatus'
import { computeStats, defaultCustomRange, formatVnd, ledgerDateNote, quickRanges, startOfDay, unitLabel } from './statsModel'
import type { LedgerEntry, StatsPeriod, StatusFilter } from './statsModel'

// Port tu task-connect-fe/src/features/overview/StatsSection.tsx (khoi "Thong ke" cua man Tong
// quan, yeu cau nguoi dung 2026-10-28): khoang thoi gian, loc loai viec/trang thai tien, bieu do
// cot teal (da giai ngan) + amber (cho giai ngan), chon cot de xem chi tiet, gom theo loai viec,
// danh sach giao dich, khoang thoi gian 30 ngay/6 thang/12 thang/toan bo/tuy chon (chon nhanh +
// chon ngay tren lich DateField, khong dung date picker native). Khac web: KHONG co xuat .csv (app
// chua cai thu vien ghi file/chia se).

export interface KpiStat { label: string, value: string }

interface Props {
  role: 'poster' | 'tasker'
  /** null = du lieu chua tai xong. */
  ledger: LedgerEntry[] | null
  kpiLabel: string
  kpis: KpiStat[]
  /** Ghi chu duoi so tong (vd Tasker chua lay duoc phi nen tang). */
  amountNote?: string
}

const BAR_AREA_HEIGHT = 140
const TX_PREVIEW = 5
const RELEASED_LABEL = 'Đã thanh toán'

const PERIOD_ITEMS: { value: StatsPeriod, label: string }[] = [
  { value: '30d', label: '30 ngày' },
  { value: '6m', label: '6 tháng' },
  { value: '12m', label: '12 tháng' },
  { value: 'all', label: 'Toàn bộ' },
  { value: 'custom', label: 'Tùy chọn' },
]

type IconName = keyof typeof Feather.glyphMap

export function StatsSection({ role, ledger, kpiLabel, kpis, amountNote }: Props) {
  const isPoster = role === 'poster'
  const [today] = useState(() => startOfDay(new Date()))
  const [period, setPeriod] = useState<StatsPeriod>('6m')
  const [customOpen, setCustomOpen] = useState(false)
  const [customRange, setCustomRange] = useState(() => defaultCustomRange(today))
  const [category, setCategory] = useState<string | null>(null)
  const [status, setStatus] = useState<StatusFilter>('all')
  const [selected, setSelected] = useState<number | null>(null)
  const [txOpen, setTxOpen] = useState(false)
  // Tam xem toan bo giao dich cua giai doan dang loc (danh sach rut gon chi hien TX_PREVIEW dong).
  const [txSheetOpen, setTxSheetOpen] = useState(false)

  const entries = useMemo(() => ledger ?? [], [ledger])
  const stats = useMemo(
    () => computeStats(entries, { period, customFrom: customRange.from, customTo: customRange.to, category, status, today }),
    [entries, period, customRange, category, status, today],
  )
  const categoryNames = useMemo(() => [...new Set(entries.map((t) => t.category))].sort((a, b) => a.localeCompare(b, 'vi')), [entries])

  const n = stats.buckets.length
  const selIndex = n === 0 ? 0 : Math.min(selected ?? n - 1, n - 1)
  const selBucket = stats.buckets[selIndex]
  const selData = stats.data[selIndex] ?? [0, 0]
  const maxBar = Math.max(1, ...stats.data.map(([done, held]) => done + held))
  // Man hep hon web nen thua nhan hon: chi ghi 1 nhan moi ~5 cot khi co nhieu cot.
  const labelStep = n > 6 ? Math.ceil(n / 5) : 1
  const selCount = selBucket ? stats.rows.filter((t) => t.date >= selBucket.from && t.date <= selBucket.to).length : 0

  const chartHead = (status === 'HELD'
    ? 'Đang lưu trên hệ thống'
    : period === 'all'
      ? (isPoster ? 'Đã chi từ khi tham gia' : 'Thu nhập từ khi tham gia')
      : (isPoster ? 'Đã chi qua TaskConnect' : 'Thu nhập thực nhận')) + (category ? ` · ${category}` : '')
  const rangeNote = `${stats.rangeText} · theo ${unitLabel(stats.unit)} · chạm cột để xem chi tiết`
  const maxCategory = Math.max(1, ...stats.categories.map((c) => c.amount))

  /** Doi khoang thoi gian va bo chon cot cu; bam lai "Tuy chon" dang mo thi dong o chon ngay (giong web). */
  const pickPeriod = (value: StatsPeriod) => {
    setSelected(null)
    if (value === 'custom') {
      setCustomOpen((open) => !(period === 'custom' && open))
      setPeriod('custom')
      return
    }
    setPeriod(value)
    setCustomOpen(false)
  }

  return (
    <>
      <SectionHeader title="Thống kê" />
      {/* FilterPills tu co padding ngang = gutter, nen keo ra bang margin am de thang hang voi cac khoi khac. */}
      <View style={styles.pillsBleed}>
        <FilterPills items={PERIOD_ITEMS} value={period} onChange={pickPeriod} />
      </View>

      {customOpen ? (
        <View style={styles.customBox}>
          <Text style={styles.label}>Chọn nhanh</Text>
          <View style={styles.customQuick}>
            {quickRanges(today).map((q) => (
              <Chip
                key={q.label}
                selected={customRange.from === q.from && customRange.to === q.to}
                onPress={() => { setCustomRange({ from: q.from, to: q.to }); setSelected(null) }}
              >
                {q.label}
              </Chip>
            ))}
          </View>
          <DateField label="Từ ngày" value={customRange.from} max={todayDateString()} onChange={(from) => { setCustomRange((prev) => ({ ...prev, from })); setSelected(null) }} />
          <DateField label="Đến ngày" value={customRange.to} max={todayDateString()} onChange={(to) => { setCustomRange((prev) => ({ ...prev, to })); setSelected(null) }} />
          <Text style={styles.noteSmall}>Cột tự chia theo ngày khi giai đoạn từ 31 ngày trở xuống, theo tuần đến 6 tháng, dài hơn thì theo tháng.</Text>
          {stats.swapped ? <Text style={styles.swapWarn}>Ngày bắt đầu đang sau ngày kết thúc. Thống kê đang hiển thị theo thứ tự đã đảo lại.</Text> : null}
          <Button variant="secondary" onPress={() => setCustomOpen(false)}>Xong</Button>
        </View>
      ) : null}

      <Card>
        <View style={styles.stack}>
          <View style={styles.filters}>
            <View style={styles.filterCell}>
              <Text style={styles.label}>Loại việc</Text>
              <SelectField
                value={category ?? ''}
                options={[{ value: '', label: 'Tất cả loại việc' }, ...categoryNames.map((name) => ({ value: name, label: name }))]}
                onChange={(value) => { setCategory(value || null); setSelected(null) }}
              />
            </View>
            <View style={styles.filterCell}>
              <Text style={styles.label}>Trạng thái tiền</Text>
              <SelectField
                value={status}
                options={[{ value: 'all', label: 'Tất cả' }, { value: 'RELEASED', label: RELEASED_LABEL }, { value: 'HELD', label: 'Đang lưu trên hệ thống' }]}
                onChange={(value) => setStatus(value as StatusFilter)}
              />
            </View>
          </View>

          <View style={styles.head}>
            <Text style={styles.label}>{chartHead}</Text>
            <Text style={styles.total}>{ledger == null ? '—' : formatVnd(stats.total)}</Text>
            <Text style={styles.note}>{rangeNote}</Text>
            {amountNote ? <Text style={styles.noteSmall}>{amountNote}</Text> : null}
            <View style={styles.legend}>
              <View style={styles.legendItem}><View style={[styles.swatch, { backgroundColor: colors.teal500 }]} /><Text style={styles.legendText}>{RELEASED_LABEL}</Text></View>
              <View style={styles.legendItem}><View style={[styles.swatch, { backgroundColor: colors.amber400 }]} /><Text style={styles.legendText}>Đang lưu trên hệ thống</Text></View>
            </View>
          </View>

          <View style={styles.selBox}>
            <View style={styles.selHead}>
              {/* Tach "(tinh den dd/mm)" cua thang/quy chua tron xuong dong rieng cho gon. */}
              <View style={styles.selTitleWrap}>
                <Text style={styles.selTitle}>{(selBucket?.name ?? '').split(' (')[0]}</Text>
                {selBucket?.name.includes(' (') ? <Text style={styles.selSub}>{`(${selBucket.name.split(' (')[1]}`}</Text> : null}
              </View>
              <Text style={styles.selCount}>{selCount} việc</Text>
            </View>
            <Text style={styles.selTotal}>{formatVnd(selData[0] + selData[1])}</Text>
            {[
              { label: RELEASED_LABEL, color: colors.teal500, value: selData[0] },
              { label: 'Đang lưu trên hệ thống', color: colors.amber400, value: selData[1] },
            ].map((item) => (
              <View key={item.label} style={styles.selLine}>
                <View style={[styles.swatch, { backgroundColor: item.color }]} />
                <Text style={styles.selLineLabel}>{item.label}</Text>
                <Text style={styles.selLineValue}>{formatVnd(item.value)}</Text>
              </View>
            ))}
          </View>

          <View>
            <View style={styles.bars}>
              {stats.buckets.map((bucket, i) => {
                const [done, held] = stats.data[i]
                const on = i === selIndex
                return (
                  <Pressable key={bucket.name} onPress={() => setSelected(i)} style={[styles.barCol, on && styles.barColOn]} accessibilityLabel={`${bucket.name}: ${formatVnd(done + held)}`}>
                    <View style={styles.barStack}>
                      <View style={{ backgroundColor: colors.amber400, height: Math.round((held / maxBar) * BAR_AREA_HEIGHT) }} />
                      <View style={{ backgroundColor: colors.teal500, height: Math.round((done / maxBar) * BAR_AREA_HEIGHT) }} />
                    </View>
                  </Pressable>
                )
              })}
            </View>
            <View style={styles.barLabels}>
              {stats.buckets.map((bucket, i) => (
                <Text key={bucket.name} numberOfLines={1} style={[styles.barLabel, i === selIndex && styles.barLabelOn]}>
                  {(n - 1 - i) % labelStep === 0 ? bucket.short : ''}
                </Text>
              ))}
            </View>
          </View>

          <View style={styles.section}>
            <View>
              <Text style={styles.label}>{isPoster ? 'Chi theo loại việc' : 'Thu nhập theo loại việc'}</Text>
              <Text style={styles.note}>{stats.rangeText}</Text>
            </View>
            {stats.categories.length === 0 ? <Text style={styles.note}>Chưa có dữ liệu.</Text> : null}
            {stats.categories.map((cat) => {
              const on = category === cat.name
              return (
                <Pressable
                  key={cat.name}
                  onPress={() => { setCategory(on ? null : cat.name); setSelected(null) }}
                  style={[styles.catRow, on && styles.catRowOn]}
                >
                  <View style={styles.catTop}>
                    <Feather name={(CATEGORY_ICON_BY_NAME[cat.name] ?? 'tool') as IconName} size={15} color={colors.textMuted} />
                    <View style={styles.catText}>
                      <Text style={styles.catName} numberOfLines={2}>{cat.name}</Text>
                      <Text style={styles.catCount}>{cat.count} việc</Text>
                    </View>
                    <Text style={styles.catAmount}>{formatVnd(cat.amount)}</Text>
                  </View>
                  <View style={styles.catTrack}><View style={[styles.catFill, { width: `${Math.round((cat.amount / maxCategory) * 100)}%` }]} /></View>
                </Pressable>
              )
            })}
          </View>

          <View style={styles.section}>
            <Text style={styles.label}>{kpiLabel}</Text>
            <View style={styles.kpiGrid}>
              {kpis.map((kpi) => (
                <View key={kpi.label} style={styles.kpi}>
                  <Text style={styles.kpiValue}>{kpi.value}</Text>
                  <Text style={styles.kpiLabel}>{kpi.label}</Text>
                </View>
              ))}
            </View>
          </View>

          <View style={styles.section}>
            <Pressable onPress={() => setTxOpen((open) => !open)} style={styles.txToggle} accessibilityState={{ expanded: txOpen }}>
              <Text style={[styles.label, styles.txHead]}>Giao dịch · {stats.rows.length}</Text>
              <Text style={styles.txAction}>{txOpen ? 'Thu gọn' : 'Xem giao dịch'}</Text>
              <Feather name={txOpen ? 'chevron-up' : 'chevron-down'} size={16} color={colors.textLink} />
            </Pressable>
            {txOpen ? (
              <>
                {stats.rows.slice(0, TX_PREVIEW).map((t) => <TxRow key={`${t.id}-${t.status}`} entry={t} />)}
                {stats.rows.length > TX_PREVIEW ? (
                  <Pressable onPress={() => setTxSheetOpen(true)} style={({ pressed }) => [styles.txAllBtn, pressed && styles.txAllBtnPressed]} accessibilityRole="button">
                    <Text style={styles.txAllText}>{`Xem tất cả ${stats.rows.length} giao dịch`}</Text>
                    <Feather name="arrow-right" size={16} color={colors.brandStrong} />
                  </Pressable>
                ) : null}
                {stats.rows.length === 0 ? <Text style={styles.note}>Không có giao dịch khớp bộ lọc.</Text> : null}
              </>
            ) : null}
          </View>
        </View>
      </Card>

      <BottomSheet visible={txSheetOpen} title={`Giao dịch · ${stats.rows.length}`} onClose={() => setTxSheetOpen(false)}>
        <View style={styles.txSheetSummary}>
          <Text style={styles.note}>{stats.rangeText}{category ? ` · ${category}` : ''}</Text>
          <View style={styles.txSheetTotals}>
            <View style={styles.txSheetTotal}>
              <View style={[styles.swatch, { backgroundColor: colors.teal500 }]} />
              <Text style={[styles.txMeta, styles.txBody]}>{RELEASED_LABEL}</Text>
              <Text style={styles.txAmount}>{formatVnd(stats.rows.filter((t) => t.status === 'RELEASED').reduce((sum, t) => sum + t.amount, 0))}</Text>
            </View>
            <View style={styles.txSheetTotal}>
              <View style={[styles.swatch, { backgroundColor: colors.amber400 }]} />
              <Text style={[styles.txMeta, styles.txBody]}>Đang lưu trên hệ thống</Text>
              <Text style={[styles.txAmount, styles.txAmountHeld]}>{formatVnd(stats.rows.filter((t) => t.status === 'HELD').reduce((sum, t) => sum + t.amount, 0))}</Text>
            </View>
          </View>
        </View>
        {stats.rows.map((t) => <TxRow key={`${t.id}-${t.status}`} entry={t} />)}
      </BottomSheet>
    </>
  )
}

/** 1 dong giao dich: ten viec, loai viec + moc ngay, so tien (cho giai ngan to amber - amber chi cho tien). */
function TxRow({ entry: t }: { entry: LedgerEntry }) {
  return (
    <View style={styles.txRow}>
      <View style={styles.txBody}>
        <Text style={styles.txTitle} numberOfLines={1}>{t.title}</Text>
        <Text style={styles.txMeta} numberOfLines={2}>{t.category} · {ledgerDateNote(t)}</Text>
      </View>
      <Text style={[styles.txAmount, t.status === 'HELD' && styles.txAmountHeld]}>{formatVnd(t.amount)}</Text>
    </View>
  )
}

const styles = StyleSheet.create({
  pillsBleed: { marginHorizontal: -spacing.gutterMobile, marginTop: -spacing.sp2 },
  customBox: { gap: spacing.sp3, padding: spacing.sp4, borderRadius: radius.lg, backgroundColor: colors.bgSunken, borderWidth: 1, borderColor: colors.border },
  customQuick: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sp2 },
  swapWarn: { fontFamily: typography.fontCore, fontSize: typography.sm.fontSize, lineHeight: typography.sm.lineHeight, color: colors.clay500 },
  stack: { gap: spacing.sp4 },
  filters: { gap: spacing.sp3 },
  filterCell: { gap: spacing.sp1 },
  label: { fontFamily: typography.fontSemibold, fontSize: typography.label.fontSize, color: colors.textMuted, textTransform: 'uppercase', letterSpacing: 0.4 },
  head: { gap: 2 },
  total: { fontFamily: typography.fontBlack, fontSize: typography.h2.fontSize, letterSpacing: typography.h2.letterSpacing, lineHeight: typography.h2.lineHeight, color: colors.textTitle },
  note: { fontFamily: typography.fontCore, fontSize: typography.sm.fontSize, lineHeight: typography.sm.lineHeight, color: colors.textMuted },
  noteSmall: { fontFamily: typography.fontCore, fontSize: typography.xs.fontSize, lineHeight: typography.xs.lineHeight, color: colors.textMuted },
  legend: { flexDirection: 'row', gap: spacing.sp4, marginTop: spacing.sp2 },
  legendItem: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  swatch: { width: 12, height: 12, borderRadius: 3 },
  legendText: { fontFamily: typography.fontCore, fontSize: typography.xs.fontSize, lineHeight: typography.xs.lineHeight, color: colors.textBody },
  selBox: { backgroundColor: colors.bgSunken, borderRadius: radius.lg, padding: spacing.sp4, gap: spacing.sp2 },
  selHead: { flexDirection: 'row', alignItems: 'flex-start', justifyContent: 'space-between', gap: spacing.sp2 },
  selCount: { fontFamily: typography.fontCore, fontSize: typography.sm.fontSize, color: colors.textMuted },
  selLine: { flexDirection: 'row', alignItems: 'center', gap: spacing.sp2 },
  selLineLabel: { flex: 1, fontFamily: typography.fontCore, fontSize: typography.sm.fontSize, color: colors.textBody },
  selLineValue: { fontFamily: typography.fontBold, fontSize: typography.sm.fontSize, color: colors.textTitle },
  selTitleWrap: { flex: 1 },
  selSub: { fontFamily: typography.fontCore, fontSize: typography.xs.fontSize, lineHeight: typography.xs.lineHeight, color: colors.textMuted },
  selTitle: { fontFamily: typography.fontSemibold, fontSize: typography.sm.fontSize, lineHeight: typography.sm.lineHeight, color: colors.textTitle },
  selTotal: { fontFamily: typography.fontBlack, fontSize: typography.body.fontSize, lineHeight: typography.body.lineHeight, color: colors.textTitle },
  bars: { flexDirection: 'row', alignItems: 'flex-end', gap: 4, height: BAR_AREA_HEIGHT + 12, borderBottomWidth: 1, borderBottomColor: colors.border },
  barCol: { flex: 1, height: '100%', justifyContent: 'flex-end', alignItems: 'center', borderTopLeftRadius: 6, borderTopRightRadius: 6 },
  barColOn: { backgroundColor: colors.teal50 },
  barStack: { width: '100%', maxWidth: 40, borderTopLeftRadius: 4, borderTopRightRadius: 4, overflow: 'hidden' },
  barLabels: { flexDirection: 'row', gap: 4, paddingTop: 6 },
  barLabel: { flex: 1, textAlign: 'center', fontFamily: typography.fontCore, fontSize: typography.xs.fontSize, lineHeight: typography.xs.lineHeight, color: colors.textMuted },
  barLabelOn: { fontFamily: typography.fontBold, color: colors.textTitle },
  section: { gap: spacing.sp2, paddingTop: spacing.sp4, borderTopWidth: 1, borderTopColor: colors.borderSubtle, borderStyle: 'dashed' },
  catRow: { gap: 4, padding: spacing.sp2, borderRadius: radius.md, borderWidth: 1, borderColor: 'transparent' },
  catRowOn: { borderColor: colors.teal300, backgroundColor: colors.teal50 },
  catTop: { flexDirection: 'row', alignItems: 'flex-start', gap: spacing.sp2 },
  catText: { flex: 1 },
  catName: { fontFamily: typography.fontCore, fontSize: typography.sm.fontSize, lineHeight: typography.sm.lineHeight, color: colors.textBody },
  catCount: { fontFamily: typography.fontCore, fontSize: typography.xs.fontSize, lineHeight: typography.xs.lineHeight, color: colors.textMuted },
  catAmount: { fontFamily: typography.fontSemibold, fontSize: typography.sm.fontSize, lineHeight: typography.sm.lineHeight, color: colors.textTitle },
  catTrack: { height: 8, borderRadius: radius.pill, backgroundColor: colors.teal50, overflow: 'hidden' },
  catFill: { height: '100%', borderRadius: radius.pill, backgroundColor: colors.teal500 },
  kpiGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sp3 },
  kpi: { width: '47%', flexGrow: 1, backgroundColor: colors.bgSunken, borderRadius: radius.md, padding: spacing.sp3, gap: 2 },
  kpiValue: { fontFamily: typography.fontBlack, fontSize: typography.h3.fontSize, lineHeight: typography.h3.lineHeight, letterSpacing: typography.h3.letterSpacing, color: colors.textTitle },
  kpiLabel: { fontFamily: typography.fontCore, fontSize: typography.xs.fontSize, lineHeight: typography.xs.lineHeight, color: colors.textBody },
  txToggle: { flexDirection: 'row', alignItems: 'center', gap: spacing.sp2, minHeight: spacing.controlHSm },
  txHead: { flex: 1 },
  txAction: { fontFamily: typography.fontSemibold, fontSize: typography.sm.fontSize, lineHeight: typography.sm.lineHeight, color: colors.textLink },
  txRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.sp3, paddingVertical: spacing.sp2, borderTopWidth: 1, borderTopColor: colors.borderSubtle },
  txBody: { flex: 1, gap: 2 },
  txTitle: { fontFamily: typography.fontSemibold, fontSize: typography.sm.fontSize, lineHeight: typography.sm.lineHeight, color: colors.textTitle },
  txMeta: { fontFamily: typography.fontCore, fontSize: typography.xs.fontSize, lineHeight: typography.xs.lineHeight, color: colors.textMuted },
  txAmount: { fontFamily: typography.fontBold, fontSize: typography.sm.fontSize, lineHeight: typography.sm.lineHeight, color: colors.textTitle },
  txAmountHeld: { color: colors.moneyStrong },
  txAllBtn: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: spacing.sp2, minHeight: spacing.controlH - 4, marginTop: spacing.sp2, borderRadius: radius.pill, backgroundColor: colors.brandTint },
  txAllBtnPressed: { backgroundColor: colors.brandTintStrong },
  txAllText: { fontFamily: typography.fontSemibold, fontSize: typography.sm.fontSize, lineHeight: typography.sm.lineHeight, color: colors.brandStrong },
  txSheetSummary: { gap: spacing.sp2, paddingBottom: spacing.sp2 },
  txSheetTotals: { gap: spacing.sp1, padding: spacing.sp3, borderRadius: radius.lg, backgroundColor: colors.bgSunken },
  txSheetTotal: { flexDirection: 'row', alignItems: 'center', gap: spacing.sp2 },
})

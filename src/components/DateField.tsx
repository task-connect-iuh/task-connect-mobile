import { useState } from 'react'
import { StyleSheet, Text, View } from 'react-native'
import { Pressable } from './Pressable'
import { Feather } from '@expo/vector-icons'
import { borderWidth, colors, radius, spacing, typography } from '../theme/tokens'
import { BottomSheet } from './BottomSheet'
import { Field } from './Field'

// Gioi han cua luoi nam khi man hinh khong truyen min/max, chi de lich khong cuon vo tan - khong phai quy tac nghiep vu.
const CALENDAR_MIN_YEAR = 1900
const CALENDAR_MAX_YEAR = 2100
const YEARS_PER_PAGE = 12
const WEEKDAY_HEADERS = ['T2', 'T3', 'T4', 'T5', 'T6', 'T7', 'CN']
const WEEKDAY_SHORT = ['CN', 'T2', 'T3', 'T4', 'T5', 'T6', 'T7']

type CalendarMode = 'days' | 'months' | 'years'

interface DateFieldProps {
  label: string
  /** Gia tri "yyyy-mm-dd", hoac '' khi chua chon. */
  value: string
  onChange: (iso: string) => void
  error?: string
  hint?: string
  editable?: boolean
  /** Ngay nho nhat/lon nhat chon duoc, dang "yyyy-mm-dd" - giong min/max cua <input type="date"> ben web. */
  min?: string
  max?: string
  placeholder?: string
  /** Truong khong bat buoc: hien nut bo chon ngay. */
  clearable?: boolean
  /** Mo lich o buoc chon nam thay vi thang hien tai - dung cho ngay xa hien tai nhu ngay sinh. */
  startWithYear?: boolean
}

/** Ghep nam/thang (0-11)/ngay thanh "yyyy-mm-dd" theo gio dia phuong, khong qua UTC nen khong lech ngay. */
function toIso(year: number, month: number, day: number): string {
  return `${year}-${String(month + 1).padStart(2, '0')}-${String(day).padStart(2, '0')}`
}

/** "yyyy-mm-dd" -> "T3, 03/11/2026" de hien trong o chon. */
export function formatDateWithWeekday(iso: string): string {
  const [y, m, d] = iso.split('-').map(Number)
  return `${WEEKDAY_SHORT[new Date(y, m - 1, d).getDay()]}, ${String(d).padStart(2, '0')}/${String(m).padStart(2, '0')}/${y}`
}

/**
 * O chon ngay kieu lich, thay cho <input type="date"> cua web: bam mo tam lich theo thang, chon ngay thi tu dong.
 * Bam tieu de thang de nhay nam roi thang, tien cho ngay xa nhu ngay sinh. Tu ve bang View, khong them thu vien
 * native nen khong can eas build lai. min/max chi khoa o tren lich, form van tu kiem tra khi gui nhu truoc.
 */
export function DateField({ label, value, onChange, error, hint, editable = true, min, max, placeholder = 'Chọn ngày', clearable, startWithYear }: DateFieldProps) {
  const [open, setOpen] = useState(false)
  const [mode, setMode] = useState<CalendarMode>('days')
  const [viewYear, setViewYear] = useState(0)
  const [viewMonth, setViewMonth] = useState(0)

  const now = new Date()
  const todayIso = toIso(now.getFullYear(), now.getMonth(), now.getDate())
  const minYear = min ? Number(min.slice(0, 4)) : CALENDAR_MIN_YEAR
  const maxYear = max ? Number(max.slice(0, 4)) : CALENDAR_MAX_YEAR
  // "yyyy-mm" so sanh chuoi duoc, dung de khoa thang nam ngoai min/max.
  const minMonthKey = min ? min.slice(0, 7) : `${CALENDAR_MIN_YEAR}-01`
  const maxMonthKey = max ? max.slice(0, 7) : `${CALENDAR_MAX_YEAR}-12`

  /** Mo lich tai ngay dang chon; chua chon thi tai hom nay, keo vao trong khoang min/max. */
  function openCalendar() {
    let anchor = value || todayIso
    if (!value && min && anchor < min) anchor = min
    if (!value && max && anchor > max) anchor = max
    setViewYear(Number(anchor.slice(0, 4)))
    setViewMonth(Number(anchor.slice(5, 7)) - 1)
    setMode(startWithYear && !value ? 'years' : 'days')
    setOpen(true)
  }

  /** Chon xong 1 ngay: bao len form va dong lich. */
  function pickDay(day: number) {
    onChange(toIso(viewYear, viewMonth, day))
    setOpen(false)
  }

  /** Lui/tien 1 thang tren lich, qua nam khi can. */
  function shiftMonth(delta: number) {
    const next = new Date(viewYear, viewMonth + delta, 1)
    setViewYear(next.getFullYear())
    setViewMonth(next.getMonth())
  }

  const prevMonth = new Date(viewYear, viewMonth - 1, 1)
  const nextMonth = new Date(viewYear, viewMonth + 1, 1)
  const canPrevMonth = toIso(prevMonth.getFullYear(), prevMonth.getMonth(), 1).slice(0, 7) >= minMonthKey
  const canNextMonth = toIso(nextMonth.getFullYear(), nextMonth.getMonth(), 1).slice(0, 7) <= maxMonthKey

  const pageStart = Math.floor(viewYear / YEARS_PER_PAGE) * YEARS_PER_PAGE
  const canPrevPage = pageStart > minYear
  const canNextPage = pageStart + YEARS_PER_PAGE <= maxYear

  // Luoi co dinh 6 hang de tam lich khong doi chieu cao khi chuyen thang. Tuan bat dau tu Thu Hai.
  const leadingBlanks = (new Date(viewYear, viewMonth, 1).getDay() + 6) % 7
  const daysInMonth = new Date(viewYear, viewMonth + 1, 0).getDate()
  const dayCells: (number | null)[] = [
    ...Array.from({ length: leadingBlanks }, () => null),
    ...Array.from({ length: daysInMonth }, (_, i) => i + 1),
  ]
  while (dayCells.length < 42) dayCells.push(null)
  const weeks = Array.from({ length: 6 }, (_, i) => dayCells.slice(i * 7, i * 7 + 7))

  const showBack = mode === 'days' ? canPrevMonth : mode === 'years' && canPrevPage
  const showNext = mode === 'days' ? canNextMonth : mode === 'years' && canNextPage

  return (
    <Field label={label} hint={hint} error={error}>
      <Pressable
        onPress={openCalendar}
        disabled={!editable}
        accessibilityRole="button"
        accessibilityLabel={`${label}: ${value ? formatDateWithWeekday(value) : placeholder}`}
        style={({ pressed }) => [styles.control, pressed && styles.controlPressed, !!error && styles.controlError, !editable && styles.controlDisabled]}
      >
        <Feather name="calendar" size={18} color={value ? colors.brandStrong : colors.textMuted} />
        <Text style={[styles.controlText, !value && styles.controlPlaceholder]} numberOfLines={1}>{value ? formatDateWithWeekday(value) : placeholder}</Text>
        <Feather name="chevron-down" size={16} color={colors.textMuted} />
      </Pressable>

      <BottomSheet visible={open} title={label.replace(/\s*\*$/, '')} onClose={() => setOpen(false)}>
        <View style={styles.calendarHead}>
          <Pressable
            onPress={() => (mode === 'days' ? shiftMonth(-1) : setViewYear(viewYear - YEARS_PER_PAGE))}
            disabled={!showBack}
            hitSlop={8}
            accessibilityRole="button"
            accessibilityLabel={mode === 'days' ? 'Tháng trước' : 'Các năm trước'}
            style={({ pressed }) => [styles.navBtn, pressed && styles.navBtnPressed, (!showBack || mode === 'months') && styles.navBtnHidden]}
          >
            <Feather name="chevron-left" size={20} color={colors.textTitle} />
          </Pressable>
          <Pressable
            onPress={() => setMode(mode === 'days' ? 'years' : mode === 'months' ? 'years' : 'days')}
            accessibilityRole="button"
            accessibilityLabel={mode === 'years' ? 'Quay lại lịch tháng' : 'Chọn năm'}
            style={({ pressed }) => [styles.titleBtn, pressed && styles.navBtnPressed]}
          >
            <Text style={styles.titleText}>
              {mode === 'days' ? `Tháng ${viewMonth + 1}, ${viewYear}` : mode === 'months' ? `Năm ${viewYear}` : `${pageStart} – ${pageStart + YEARS_PER_PAGE - 1}`}
            </Text>
            <Feather name={mode === 'days' ? 'chevron-down' : 'chevron-up'} size={16} color={colors.textMuted} />
          </Pressable>
          <Pressable
            onPress={() => (mode === 'days' ? shiftMonth(1) : setViewYear(viewYear + YEARS_PER_PAGE))}
            disabled={!showNext}
            hitSlop={8}
            accessibilityRole="button"
            accessibilityLabel={mode === 'days' ? 'Tháng sau' : 'Các năm sau'}
            style={({ pressed }) => [styles.navBtn, pressed && styles.navBtnPressed, (!showNext || mode === 'months') && styles.navBtnHidden]}
          >
            <Feather name="chevron-right" size={20} color={colors.textTitle} />
          </Pressable>
        </View>

        {mode === 'days' ? (
          <View>
            <View style={styles.weekRow}>
              {WEEKDAY_HEADERS.map((w) => <Text key={w} style={styles.weekHeader}>{w}</Text>)}
            </View>
            {weeks.map((week, i) => (
              <View key={i} style={styles.weekRow}>
                {week.map((day, j) => {
                  if (day == null) return <View key={`blank-${j}`} style={styles.dayCell} />
                  const iso = toIso(viewYear, viewMonth, day)
                  const selected = iso === value
                  const isToday = iso === todayIso
                  const disabled = (!!min && iso < min) || (!!max && iso > max)
                  return (
                    <Pressable
                      key={iso}
                      onPress={() => pickDay(day)}
                      disabled={disabled}
                      accessibilityRole="button"
                      accessibilityLabel={formatDateWithWeekday(iso)}
                      accessibilityState={{ selected, disabled }}
                      style={styles.dayCell}
                    >
                      {({ pressed }) => (
                        <View style={[styles.dayInner, isToday && styles.dayToday, pressed && !selected && styles.dayPressed, selected && styles.daySelected]}>
                          <Text style={[styles.dayText, disabled && styles.dayTextDisabled, selected && styles.dayTextSelected]}>{day}</Text>
                        </View>
                      )}
                    </Pressable>
                  )
                })}
              </View>
            ))}
          </View>
        ) : null}

        {mode === 'months' ? (
          <View style={styles.pickGrid}>
            {Array.from({ length: 12 }, (_, m) => {
              const key = toIso(viewYear, m, 1).slice(0, 7)
              const disabled = key < minMonthKey || key > maxMonthKey
              const on = !!value && value.slice(0, 7) === key
              return (
                <Pressable
                  key={m}
                  onPress={() => { setViewMonth(m); setMode('days') }}
                  disabled={disabled}
                  accessibilityRole="button"
                  style={({ pressed }) => [styles.pickCell, pressed && styles.dayPressed, on && styles.daySelected]}
                >
                  <Text style={[styles.dayText, disabled && styles.dayTextDisabled, on && styles.dayTextSelected]}>{`Thg ${m + 1}`}</Text>
                </Pressable>
              )
            })}
          </View>
        ) : null}

        {mode === 'years' ? (
          <View style={styles.pickGrid}>
            {Array.from({ length: YEARS_PER_PAGE }, (_, i) => {
              const year = pageStart + i
              const disabled = year < minYear || year > maxYear
              const on = !!value && Number(value.slice(0, 4)) === year
              return (
                <Pressable
                  key={year}
                  onPress={() => { setViewYear(year); setMode('months') }}
                  disabled={disabled}
                  accessibilityRole="button"
                  style={({ pressed }) => [styles.pickCell, pressed && styles.dayPressed, on && styles.daySelected]}
                >
                  <Text style={[styles.dayText, disabled && styles.dayTextDisabled, on && styles.dayTextSelected]}>{year}</Text>
                </Pressable>
              )
            })}
          </View>
        ) : null}

        {clearable && value ? (
          <Pressable
            onPress={() => { onChange(''); setOpen(false) }}
            accessibilityRole="button"
            style={({ pressed }) => [styles.clearBtn, pressed && styles.navBtnPressed]}
          >
            <Text style={styles.clearText}>Bỏ chọn ngày</Text>
          </Pressable>
        ) : null}
      </BottomSheet>
    </Field>
  )
}

const styles = StyleSheet.create({
  control: { flexDirection: 'row', alignItems: 'center', gap: spacing.sp2, minHeight: spacing.controlH, paddingHorizontal: spacing.sp4, borderRadius: radius.lg, borderWidth: borderWidth.hair, borderColor: colors.border, backgroundColor: colors.surfaceCard },
  controlPressed: { backgroundColor: colors.bgSunken },
  controlError: { borderColor: colors.danger, borderWidth: borderWidth.base },
  controlDisabled: { backgroundColor: colors.paper2 },
  controlText: { flex: 1, fontFamily: typography.fontCore, fontSize: typography.body.fontSize, lineHeight: typography.body.lineHeight, color: colors.textBody, fontVariant: ['tabular-nums'] },
  controlPlaceholder: { color: colors.textFaint },
  calendarHead: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: spacing.sp2 },
  navBtn: { width: spacing.controlHSm + 4, height: spacing.controlHSm + 4, borderRadius: radius.pill, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.bgSunken },
  navBtnPressed: { backgroundColor: colors.paper2 },
  // Giu cho de tieu de khong xe dich khi het thang/nam de chuyen.
  navBtnHidden: { opacity: 0 },
  titleBtn: { flex: 1, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: spacing.sp1, minHeight: spacing.controlHSm + 4, borderRadius: radius.pill },
  titleText: { fontFamily: typography.fontBold, fontSize: typography.bodyLg.fontSize, lineHeight: typography.bodyLg.lineHeight, color: colors.textTitle, fontVariant: ['tabular-nums'] },
  weekRow: { flexDirection: 'row' },
  weekHeader: { flex: 1, paddingVertical: spacing.sp2, textAlign: 'center', fontFamily: typography.fontMedium, fontSize: typography.xs.fontSize, lineHeight: typography.xs.lineHeight, color: colors.textMuted },
  dayCell: { flex: 1, height: spacing.tapMin, alignItems: 'center', justifyContent: 'center' },
  dayInner: { width: 40, height: 40, borderRadius: radius.pill, alignItems: 'center', justifyContent: 'center' },
  dayToday: { borderWidth: borderWidth.hair, borderColor: colors.brand },
  dayPressed: { backgroundColor: colors.brandTintStrong },
  daySelected: { backgroundColor: colors.brand },
  dayText: { fontFamily: typography.fontMedium, fontSize: typography.body.fontSize, lineHeight: typography.body.lineHeight, color: colors.textBody, fontVariant: ['tabular-nums'] },
  dayTextDisabled: { color: colors.ink300 },
  dayTextSelected: { fontFamily: typography.fontBold, color: colors.textOnBrand },
  pickGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sp2 },
  pickCell: { width: '31.8%', minHeight: spacing.tapMin + spacing.sp4, alignItems: 'center', justifyContent: 'center', borderRadius: radius.lg, backgroundColor: colors.bgSunken },
  clearBtn: { alignSelf: 'center', minHeight: spacing.controlHSm, justifyContent: 'center', paddingHorizontal: spacing.sp4, borderRadius: radius.pill },
  clearText: { fontFamily: typography.fontSemibold, fontSize: typography.sm.fontSize, lineHeight: typography.sm.lineHeight, color: colors.textLink },
})

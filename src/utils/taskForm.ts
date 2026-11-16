// Port tu task-connect-fe/src/utils/taskForm.ts (chi phan dung cho form sua viec).
export const BUDGET_MIN_THOUSAND = 100
export const BUDGET_MAX_THOUSAND = 50_000
export const BUDGET_RANGE_MESSAGE = `Ngân sách phải từ ${(BUDGET_MIN_THOUSAND * 1000).toLocaleString('vi-VN')}\u00A0đ đến ${(BUDGET_MAX_THOUSAND * 1000).toLocaleString('vi-VN')}\u00A0đ.`

function ymd(d: Date) {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
}

/** "50" (nghin dong) -> "50.000 đ"; rong/khong phai so -> rong. */
export function formatThousandVnd(digitsInThousand: string) {
  const n = Number(digitsInThousand)
  if (!digitsInThousand || Number.isNaN(n)) return ''
  return `${(n * 1000).toLocaleString('vi-VN')}\u00A0đ`
}

/** Ngay mai theo gio may, dang yyyy-mm-dd (thoi gian mong muon phai sau hom nay). */
export function tomorrowDateString() {
  const d = new Date()
  d.setDate(d.getDate() + 1)
  return ymd(d)
}

/** Hom nay theo gio may, dang yyyy-mm-dd - min cho lich doi gio (cho phep doi sang gio khac trong cung ngay). */
export function todayDateString() {
  return ymd(new Date())
}

/** Hai moc thoi gian co CUNG phut khong (bo qua giay/ms) - chan "doi gio" khi gio moi trung gio hien tai. */
export function isSameMinute(aIso: string, bIso: string) {
  return Math.floor(new Date(aIso).getTime() / 60000) === Math.floor(new Date(bIso).getTime() / 60000)
}

/**
 * Ngay/gio mac dinh khi mo form doi gio: lich hen hien tai cua viec neu co; chua co thi la bay gio
 * lam tron len moc 15 phut tiep theo (khop luoi TimeSelect va luon o tuong lai).
 */
export function defaultRescheduleSchedule(currentIso: string | null | undefined): { date: string, time: string } {
  if (currentIso) return splitScheduledAt(currentIso)
  const d = new Date()
  d.setSeconds(0, 0)
  d.setMinutes(Math.floor(d.getMinutes() / 15) * 15 + 15)
  return splitScheduledAt(d.toISOString())
}

export function buildScheduledAtIso(date: string, time: string): string | undefined {
  if (!date) return undefined
  return new Date(`${date}T${time}:00`).toISOString()
}

export function splitScheduledAt(iso: string | null | undefined): { date: string, time: string } {
  if (!iso) return { date: '', time: '09:00' }
  const d = new Date(iso)
  return { date: ymd(d), time: `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}` }
}

/** "dd/MM/yyyy · HH:mm" gon, khong xuong dong tung chu trong the hep. */
export function formatShortDateTime(iso: string) {
  const d = new Date(iso)
  const p = (n: number) => String(n).padStart(2, '0')
  return `${p(d.getHours())}:${p(d.getMinutes())} · ${p(d.getDate())}/${p(d.getMonth() + 1)}/${d.getFullYear()}`
}

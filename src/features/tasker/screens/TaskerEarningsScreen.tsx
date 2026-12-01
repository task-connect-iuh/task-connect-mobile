import { useCallback, useEffect, useState } from 'react'
import { ActivityIndicator, RefreshControl, ScrollView, StyleSheet, Text, View } from 'react-native'
import { Pressable } from '../../../components/Pressable'
import { SafeAreaView } from 'react-native-safe-area-context'
import { Feather } from '@expo/vector-icons'
import { useFocusEffect } from '@react-navigation/native'
import type { NativeStackScreenProps } from '@react-navigation/native-stack'
import { ApiError } from '../../../api/client'
import { bankNameByBin, getBankAccounts, retryWithdrawal } from '../../../api/payment'
import type { BankAccountSummary } from '../../../api/payment'
import { getMyEarnings } from '../../../api/tasks'
import type { EarningLedgerEntry } from '../../../api/tasks'
import { getMyLatestKyc } from '../../../api/users'
import { Alert } from '../../../components/Alert'
import { Badge } from '../../../components/Badge'
import { Button } from '../../../components/Button'
import { Card } from '../../../components/Card'
import { EmptyState } from '../../../components/EmptyState'
import { FilterPills } from '../../../components/FilterPills'
import { toast } from '../../../stores/toastStore'
import { borderWidth, colors, radius, spacing, typography } from '../../../theme/tokens'
import { formatVnd } from '../applicationStatus'

type Props = NativeStackScreenProps<any, 'TaskerEarnings'>
type Tab = 'ledger' | 'bank'
type BadgeTone = 'success' | 'neutral' | 'danger'

// Mau cham moc thoi gian cua 1 khoan - khop DOT cua ThuNhapPage.tsx (web): amber chi o moc ghi so tien.
const DOT = { ok: colors.teal500, money: colors.money, warn: colors.danger, idle: colors.border }

// Chu ky tu tai lai so thu nhap khi con khoan dang chuyen (ms) - khop poll 10s cua web, chi la lua chon UX.
const POLL_MS = 10000

/** Gio:phut theo gio Viet Nam. */
function formatClock(iso: string) {
  return new Date(iso).toLocaleTimeString('vi-VN', { hour: '2-digit', minute: '2-digit' })
}

/** Ngay/thang ngan gon. */
function formatDay(iso: string) {
  return new Date(iso).toLocaleDateString('vi-VN', { day: '2-digit', month: '2-digit' })
}

/** Nhan trang thai chuyen tien + dong phu theo status/retryCount - cung bang anh xa voi statusLabel() cua web. */
function statusLabel(row: EarningLedgerEntry): { tone: BadgeTone, label: string, sub: string } {
  if (row.status === 'COMPLETED') return { tone: 'success', label: 'Đã về tài khoản', sub: row.completedAt ? `Lúc ${formatClock(row.completedAt)}` : '' }
  if (row.status === 'PROCESSING') return { tone: 'neutral', label: 'Đang chuyển', sub: 'Chờ ngân hàng' }
  if (row.status === 'PENDING' && row.retryCount > 0) {
    return { tone: 'neutral', label: 'Đang tự thử lại', sub: row.nextRetryAt ? `Lần ${row.retryCount}/6 · tiếp lúc ${formatClock(row.nextRetryAt)}` : `Lần ${row.retryCount}/6` }
  }
  if (row.status === 'PENDING') return { tone: 'neutral', label: 'Đang gửi lệnh', sub: '' }
  return { tone: 'danger', label: 'Chưa chuyển được', sub: 'Cần bạn thử lại' }
}

/**
 * Man "Thu nhap cua toi" cua Tasker - doi ung ThuNhapPage.tsx (web): so thu nhap (moi khoan chi tra tu dong ve ngan
 * hang, bam de xem cac moc va "Thu chuyen lai" khi da het 6 lan tu thu), tai khoan nhan tien, tong thang nay. Lien ket
 * tai khoan mo man rieng TaskerBankLink (tranh Modal long Modal vi o chon ngan hang cung la Modal). Khong dung tu
 * "vi"/"rut tien" tren UI (quy tac ngon ngu cua PROGRESS-PAYMENT-MODULE.md).
 */
export function TaskerEarningsScreen({ navigation }: Props) {
  const [rows, setRows] = useState<EarningLedgerEntry[] | null>(null)
  const [banks, setBanks] = useState<BankAccountSummary[] | null>(null)
  const [kycVerified, setKycVerified] = useState<boolean | null>(null)
  const [loadError, setLoadError] = useState('')
  const [tab, setTab] = useState<Tab>('ledger')
  const [openRow, setOpenRow] = useState<string | null>(null)
  const [retryBusyId, setRetryBusyId] = useState<string | null>(null)
  const [refreshing, setRefreshing] = useState(false)

  /** Tai lai so thu nhap - loi thi hien Alert tai trang (khong toast vi day la loi tai du lieu). */
  const loadLedger = useCallback(async () => {
    try {
      setRows(await getMyEarnings())
      setLoadError('')
    } catch (error) {
      setLoadError(error instanceof ApiError ? error.message : 'Không tải được sổ thu nhập.')
    }
  }, [])

  /** Tai lai tai khoan ngan hang + trang thai KYC (quyet dinh nut Lien ket hay Xac minh danh tinh). */
  const loadBanksAndKyc = useCallback(async () => {
    const [b, k] = await Promise.allSettled([getBankAccounts(), getMyLatestKyc()])
    setBanks(b.status === 'fulfilled' ? b.value : [])
    setKycVerified(k.status === 'fulfilled' ? k.value.status === 'VERIFIED' : false)
  }, [])

  // Tai lai moi lan quay ve man hinh (vd vua lien ket xong o TaskerBankLink) - quy uoc chung cua app.
  useFocusEffect(useCallback(() => {
    void loadLedger()
    void loadBanksAndKyc()
  }, [loadLedger, loadBanksAndKyc]))

  // Con khoan PENDING/PROCESSING thi tu tai lai moi 10s (job thu lai cua backend doi trang thai ngam), giong web.
  useEffect(() => {
    const hasMoving = rows?.some((r) => r.status === 'PENDING' || r.status === 'PROCESSING') ?? false
    if (!hasMoving) return undefined
    const timer = setInterval(() => { void loadLedger() }, POLL_MS)
    return () => clearInterval(timer)
  }, [rows, loadLedger])

  /** Keo de lam moi ca so thu nhap lan tai khoan. */
  const handleRefresh = async () => {
    setRefreshing(true)
    await Promise.all([loadLedger(), loadBanksAndKyc()])
    setRefreshing(false)
  }

  /** "Thu chuyen lai" 1 khoan da FAILED - merge ket qua vao dong cu de giu ten viec (API Payment khong tra taskTitle). */
  const handleRetry = async (id: string) => {
    setRetryBusyId(id)
    try {
      const updated = await retryWithdrawal(id)
      setRows((prev) => prev?.map((r) => (r.id === id ? { ...r, ...updated } : r)) ?? null)
    } catch (error) {
      toast.danger(error instanceof ApiError ? error.message : 'Thử chuyển lại thất bại.')
    } finally {
      setRetryBusyId(null)
    }
  }

  const header = (
    <View style={styles.header}>
      <Pressable onPress={() => navigation.goBack()} hitSlop={12} accessibilityLabel="Quay lại">
        <Feather name="arrow-left" size={24} color={colors.textTitle} />
      </Pressable>
      <Text style={styles.headerTitle}>Thu nhập của tôi</Text>
      <View style={styles.headerSpacer} />
    </View>
  )

  if (rows == null && banks == null && !loadError) {
    return (
      <SafeAreaView style={styles.container} edges={['top', 'bottom', 'left', 'right']}>
        <View style={styles.headerWrap}>{header}</View>
        <View style={styles.centerFill}><ActivityIndicator size="large" color={colors.brand} /></View>
      </SafeAreaView>
    )
  }

  const verifiedBanks = banks?.filter((b) => b.status === 'VERIFIED') ?? []
  const noBank = banks != null && verifiedBanks.length === 0
  const primaryBank = verifiedBanks[0] ?? null
  const failed = rows?.filter((r) => r.status === 'FAILED') ?? []
  const now = new Date()
  const monthRows = rows?.filter((r) => {
    const d = new Date(r.createdAt)
    return d.getMonth() === now.getMonth() && d.getFullYear() === now.getFullYear()
  }) ?? []
  const sum = (pred: (r: EarningLedgerEntry) => boolean) => monthRows.filter(pred).reduce((acc, r) => acc + r.amount, 0)
  const goLink = () => navigation.navigate(kycVerified === false ? 'TaskerKyc' : 'TaskerBankLink')
  const bankText = (id: string | null) => {
    const bank = banks?.find((b) => b.id === id)
    return bank ? `${bankNameByBin(bank.bankBin)} ${bank.maskedAccountNumber}` : 'ngân hàng đã liên kết'
  }

  return (
    <SafeAreaView style={styles.container} edges={['top', 'bottom', 'left', 'right']}>
      <ScrollView
        contentContainerStyle={styles.content}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={() => void handleRefresh()} colors={[colors.brand]} tintColor={colors.brand} />}
      >
        {header}
        <Text style={styles.subtitle}>Tiền công tự chuyển về tài khoản ngân hàng của bạn ngay khi người đăng xác nhận hoàn tất. Bạn không cần bấm rút.</Text>

        {loadError ? <Alert tone="danger" title="Không tải được dữ liệu">{loadError}</Alert> : null}

        {noBank ? (
          <Alert
            tone="warning"
            title="Chưa thể nhận việc"
            footer={<Button variant="secondary" onPress={goLink}>{kycVerified === false ? 'Xác minh danh tính' : 'Liên kết ngân hàng'}</Button>}
          >
            {kycVerified === false
              ? 'Bạn cần hoàn tất xác minh danh tính (KYC), rồi liên kết một tài khoản ngân hàng đứng tên bạn. Khi chưa có, bạn chưa ứng tuyển hay nhận lời mời được.'
              : 'Bạn cần liên kết tài khoản ngân hàng đã xác minh trước khi ứng tuyển công việc hoặc nhận lời mời làm việc. Tiền công sẽ tự chuyển về tài khoản này.'}
          </Alert>
        ) : null}

        {failed.length > 0 ? (
          <Alert tone="warning" title={`${failed.length} khoản ${formatVnd(failed.reduce((acc, r) => acc + r.amount, 0))} chưa chuyển được`}>
            Hệ thống đã tự thử 6 lần nhưng ngân hàng chưa nhận. Tiền vẫn được TaskConnect ghi nợ cho bạn, không mất. Mở khoản tương ứng và bấm "Thử chuyển lại".
          </Alert>
        ) : null}

        <Card tone="money">
          <View style={styles.cardGap}>
            <Text style={styles.label}>{`Thu nhập tháng ${now.getMonth() + 1}`}</Text>
            <Text style={styles.moneyAmount}>{formatVnd(sum(() => true))}</Text>
            <View>
              <MoneyRow label="Đã về tài khoản" value={formatVnd(sum((r) => r.status === 'COMPLETED'))} />
              <MoneyRow label="Đang chuyển" value={formatVnd(sum((r) => r.status === 'PROCESSING' || r.status === 'PENDING'))} />
              <MoneyRow label="TaskConnect còn nợ bạn" value={formatVnd(sum((r) => r.status === 'FAILED'))} strong last />
            </View>
            <Text style={styles.note}>"Còn nợ" là các khoản đã tự thử 6 lần mà ngân hàng chưa nhận. Thu nhập đã trừ phí nền tảng 8%.</Text>
          </View>
        </Card>

        <Card>
          <View style={styles.cardGap}>
            <Text style={styles.label}>Tài khoản nhận tiền</Text>
            {primaryBank ? (
              <View>
                <Text style={styles.bankName}>{`${bankNameByBin(primaryBank.bankBin)} ${primaryBank.maskedAccountNumber}`}</Text>
                <Text style={styles.muted}>{primaryBank.accountHolderName}</Text>
              </View>
            ) : (
              <Text style={styles.body}>Chưa có. Bạn cần một tài khoản đã xác minh trước khi ứng tuyển hoặc nhận lời mời.</Text>
            )}
            <Button variant={primaryBank ? 'secondary' : 'primary'} onPress={goLink}>
              {primaryBank ? 'Đổi tài khoản nhận tiền' : kycVerified === false ? 'Xác minh danh tính trước' : 'Liên kết ngân hàng'}
            </Button>
          </View>
        </Card>

        <View style={styles.pillBleed}>
          <FilterPills<Tab>
            items={[
              { value: 'ledger', label: 'Sổ thu nhập', count: rows?.length ?? 0 },
              { value: 'bank', label: 'Tài khoản nhận tiền', count: banks?.length ?? 0 },
            ]}
            value={tab}
            onChange={setTab}
          />
        </View>

        {tab === 'ledger' ? (
          rows == null ? null : rows.length === 0 ? (
            <EmptyState
              icon="dollar-sign"
              title="Chưa có khoản thu nhập nào"
              message="Khi người đăng xác nhận hoàn tất một việc, tiền thực nhận (đã trừ phí nền tảng 8%) được ghi vào sổ này và chuyển ngay về tài khoản ngân hàng của bạn."
            />
          ) : (
            <View style={styles.list}>
              {rows.map((row, index) => {
                const status = statusLabel(row)
                const open = openRow === row.id
                const steps = [
                  { text: `Người đăng xác nhận hoàn tất, ghi sổ ${formatVnd(row.amount)}`, time: formatDay(row.createdAt), dot: DOT.money },
                  { text: `Gửi lệnh chuyển về ${bankText(row.bankAccountId)}`, time: formatDay(row.createdAt), dot: DOT.ok },
                  ...(row.status === 'COMPLETED' ? [{ text: 'Ngân hàng đã nhận tiền', time: row.completedAt ? formatClock(row.completedAt) : '', dot: DOT.ok }] : []),
                  ...(row.status === 'PROCESSING' ? [{ text: 'Cổng thanh toán đã nhận lệnh, đang chờ ngân hàng xác nhận', time: 'Thường xong trong vài phút', dot: DOT.idle }] : []),
                  ...(row.status === 'PENDING' && row.retryCount > 0 ? [{ text: `Lần ${row.retryCount}/6 chưa thành công, tự thử lại lúc ${row.nextRetryAt ? formatClock(row.nextRetryAt) : '—'}`, time: 'Bạn không cần làm gì', dot: DOT.warn }] : []),
                  ...(row.status === 'FAILED' ? [{ text: 'Cả 6 lần đều chưa thành công, chuyển sang "Còn nợ"', time: row.completedAt ? formatClock(row.completedAt) : '', dot: DOT.warn }] : []),
                ]
                return (
                  <View key={row.id} style={[styles.row, index === rows.length - 1 && styles.rowLast]}>
                    <Pressable
                      onPress={() => setOpenRow(open ? null : row.id)}
                      accessibilityRole="button"
                      accessibilityState={{ expanded: open }}
                      style={({ pressed }) => [styles.rowHead, pressed && styles.rowPressed]}
                    >
                      <View style={styles.rowMain}>
                        <Text style={styles.rowTitle} numberOfLines={2}>
                          {row.taskTitle ?? (row.bookingId ? `Khoản thu nhập #${row.bookingId.slice(0, 8)}` : 'Khoản thu nhập')}
                        </Text>
                        <Text style={styles.muted}>{formatDay(row.createdAt)}</Text>
                        <View style={styles.statusLine}>
                          <Badge tone={status.tone}>{status.label}</Badge>
                          {status.sub ? <Text style={styles.small}>{status.sub}</Text> : null}
                        </View>
                      </View>
                      <View style={styles.rowRight}>
                        <Text style={styles.rowAmount}>{formatVnd(row.amount)}</Text>
                        <Feather name={open ? 'chevron-up' : 'chevron-down'} size={20} color={colors.textFaint} />
                      </View>
                    </Pressable>
                    {open ? (
                      <View style={styles.rowDetail}>
                        {steps.map((st, i) => (
                          <View key={i} style={styles.step}>
                            <View style={[styles.dot, { backgroundColor: st.dot }]} />
                            <View style={styles.flex1}>
                              <Text style={styles.stepText}>{st.text}</Text>
                              {st.time ? <Text style={styles.small}>{st.time}</Text> : null}
                            </View>
                          </View>
                        ))}
                        {row.failureReason && row.status === 'FAILED' ? (
                          <Text style={styles.reason}>{`Lý do từ ngân hàng: ${row.failureReason}`}</Text>
                        ) : null}
                        {row.status === 'FAILED' ? (
                          <>
                            <Button onPress={() => void handleRetry(row.id)} loading={retryBusyId === row.id} disabled={retryBusyId != null}
                              icon={<Feather name="refresh-cw" size={16} color={colors.textOnBrand} />}>
                              Thử chuyển lại
                            </Button>
                            <Text style={styles.small}>{`Chuyển lại đúng ${formatVnd(row.amount)} về ${bankText(row.bankAccountId)}.`}</Text>
                          </>
                        ) : null}
                      </View>
                    ) : null}
                  </View>
                )
              })}
            </View>
          )
        ) : (
          <View style={styles.cardGap}>
            {banks != null && banks.length === 0 ? (
              <EmptyState
                icon="credit-card"
                title="Chưa có tài khoản nhận tiền"
                message="Tên chủ tài khoản phải trùng với tên trên hồ sơ đã xác minh danh tính. Hệ thống kiểm tra ngay khi bạn bấm liên kết."
              />
            ) : null}
            {banks?.map((b) => (
              <Card key={b.id}>
                <View style={styles.bankRow}>
                  <View style={styles.bankIcon}><Feather name="credit-card" size={18} color={colors.brandStrong} /></View>
                  <View style={styles.flex1}>
                    <Text style={styles.bankName}>{bankNameByBin(b.bankBin)}</Text>
                    <Text style={styles.body}>{`${b.maskedAccountNumber} · ${b.accountHolderName}`}</Text>
                    <Text style={styles.small}>{`Liên kết ${formatDay(b.createdAt)}`}</Text>
                    <View style={styles.badgeRow}>
                      {b.id === primaryBank?.id ? <Badge tone="brand" icon="download">Nhận tiền công mới</Badge> : null}
                      {b.status === 'VERIFIED' ? <Badge tone="neutral" icon="check-circle">Đã xác minh</Badge> : null}
                    </View>
                  </View>
                </View>
              </Card>
            ))}
            {banks != null && banks.length > 0 ? (
              <Text style={styles.muted}>Tiền công mới luôn chuyển về tài khoản đã xác minh liên kết gần nhất. Khoản đã ghi sổ trước đó vẫn chuyển về tài khoản cũ khi thử lại. Số tài khoản chỉ hiện 4 số cuối.</Text>
            ) : null}
          </View>
        )}

        <Alert tone="info" title="Chuyển lỗi thì hệ thống tự thử lại">
          Nếu ngân hàng chưa nhận, TaskConnect tự thử lại sau 1, 5, 15, 30 và 60 phút. Bạn chỉ cần thao tác khi cả 6 lần đều không thành công.
        </Alert>
      </ScrollView>
    </SafeAreaView>
  )
}

/** 1 dong nhan - so tien trong the tong thang (tuong ung DataRow cua @ds). */
function MoneyRow({ label, value, strong, last }: { label: string, value: string, strong?: boolean, last?: boolean }) {
  return (
    <View style={[styles.moneyRow, last && styles.moneyRowLast]}>
      <Text style={styles.body}>{label}</Text>
      <Text style={[styles.moneyValue, strong && styles.moneyValueStrong]}>{value}</Text>
    </View>
  )
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: colors.bgApp },
  centerFill: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  headerWrap: { padding: spacing.gutterMobile },
  content: { padding: spacing.gutterMobile, gap: spacing.sp4, paddingBottom: spacing.sp10 },
  header: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  headerTitle: { fontFamily: typography.fontBold, fontSize: typography.h3.fontSize, lineHeight: typography.h3.lineHeight, letterSpacing: typography.h3.letterSpacing, color: colors.textTitle },
  headerSpacer: { width: 24 },
  subtitle: { fontFamily: typography.fontCore, fontSize: typography.sm.fontSize, lineHeight: typography.sm.lineHeight, color: colors.textMuted, marginTop: -spacing.sp2 },
  // Keo dai tran vien de dai pill cuon sat mep man hinh, bu lai padding ngang cua content.
  pillBleed: { marginHorizontal: -spacing.gutterMobile },
  cardGap: { gap: spacing.sp3 },
  flex1: { flex: 1 },
  label: { fontFamily: typography.fontSemibold, fontSize: typography.label.fontSize, letterSpacing: typography.label.letterSpacing, color: colors.textMuted, textTransform: 'uppercase' },
  moneyAmount: { fontFamily: typography.fontBlack, fontSize: typography.amountLg.fontSize, lineHeight: typography.amountLg.lineHeight, color: colors.textOnMoney, fontVariant: ['tabular-nums'] },
  moneyRow: { flexDirection: 'row', justifyContent: 'space-between', gap: spacing.sp3, paddingVertical: spacing.sp2, borderBottomWidth: borderWidth.hair, borderBottomColor: colors.moneyTintStrong },
  moneyRowLast: { borderBottomWidth: 0 },
  moneyValue: { fontFamily: typography.fontSemibold, fontSize: typography.body.fontSize, lineHeight: typography.body.lineHeight, color: colors.textTitle, fontVariant: ['tabular-nums'] },
  moneyValueStrong: { fontFamily: typography.fontBlack },
  note: { fontFamily: typography.fontCore, fontSize: typography.sm.fontSize, lineHeight: typography.sm.lineHeight, color: colors.textBody },
  body: { fontFamily: typography.fontCore, fontSize: typography.sm.fontSize, lineHeight: typography.sm.lineHeight, color: colors.textBody },
  muted: { fontFamily: typography.fontCore, fontSize: typography.sm.fontSize, lineHeight: typography.sm.lineHeight, color: colors.textMuted },
  small: { fontFamily: typography.fontCore, fontSize: typography.xs.fontSize, lineHeight: typography.xs.lineHeight, color: colors.textMuted },
  bankName: { fontFamily: typography.fontBold, fontSize: typography.body.fontSize, lineHeight: typography.body.lineHeight, color: colors.textTitle },

  list: { backgroundColor: colors.surfaceCard, borderRadius: radius.xl, borderWidth: borderWidth.hair, borderColor: colors.borderSubtle, overflow: 'hidden' },
  row: { borderBottomWidth: borderWidth.hair, borderBottomColor: colors.borderSubtle },
  rowLast: { borderBottomWidth: 0 },
  rowHead: { flexDirection: 'row', gap: spacing.sp3, padding: spacing.sp4, minHeight: spacing.tapMin },
  rowPressed: { backgroundColor: colors.bgSunken },
  rowMain: { flex: 1, gap: spacing.sp1 },
  rowTitle: { fontFamily: typography.fontSemibold, fontSize: typography.body.fontSize, lineHeight: typography.body.lineHeight, color: colors.textTitle },
  statusLine: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: spacing.sp2, marginTop: spacing.sp1 },
  rowRight: { alignItems: 'flex-end', justifyContent: 'space-between', gap: spacing.sp2 },
  rowAmount: { fontFamily: typography.fontBlack, fontSize: typography.amount.fontSize, lineHeight: typography.amount.lineHeight, color: colors.textTitle, fontVariant: ['tabular-nums'] },
  rowDetail: { gap: spacing.sp3, paddingHorizontal: spacing.sp4, paddingBottom: spacing.sp4 },
  step: { flexDirection: 'row', gap: spacing.sp3, alignItems: 'flex-start' },
  dot: { width: 8, height: 8, marginTop: 7, borderRadius: radius.pill },
  stepText: { fontFamily: typography.fontSemibold, fontSize: typography.sm.fontSize, lineHeight: typography.sm.lineHeight, color: colors.textTitle },
  reason: { fontFamily: typography.fontCore, fontSize: typography.sm.fontSize, lineHeight: typography.sm.lineHeight, color: colors.textBody, backgroundColor: colors.paper1, borderRadius: radius.md, padding: spacing.sp3 },

  bankRow: { flexDirection: 'row', gap: spacing.sp3, alignItems: 'flex-start' },
  bankIcon: { width: 40, height: 40, borderRadius: radius.pill, backgroundColor: colors.brandTint, alignItems: 'center', justifyContent: 'center' },
  badgeRow: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sp2, marginTop: spacing.sp2 },
})

import { useEffect, useState } from 'react'
import { ActivityIndicator, ScrollView, StyleSheet, Text, View } from 'react-native'
import { Pressable } from '../../../components/Pressable'
import { SafeAreaView } from 'react-native-safe-area-context'
import type { NativeStackScreenProps } from '@react-navigation/native-stack'
import { Feather } from '@expo/vector-icons'
import { getSuggestedTaskers } from '../../../api/matching'
import type { SuggestedTaskerResponse } from '../../../api/matching'
import { getPosterTask, getTaskApplications } from '../../../api/poster'
import type { PosterTaskResponse } from '../../../api/poster'
import { ALREADY_APPLIED_ERROR_CODE, inviteTasker } from '../../../api/tasks'
import { getSystemParameters } from '../../../api/systemParameters'
import { ApiError } from '../../../api/client'
import { Alert } from '../../../components/Alert'
import { Avatar } from '../../../components/Avatar'
import { Badge } from '../../../components/Badge'
import { BottomSheet } from '../../../components/BottomSheet'
import { Button } from '../../../components/Button'
import { Card } from '../../../components/Card'
import { EmptyState } from '../../../components/EmptyState'
import { TextField } from '../../../components/TextField'
import { CounterpartAvatarButton } from '../../profile/components/CounterpartProfileModal'
import { toast } from '../../../stores/toastStore'
import { colors, radius, spacing, typography } from '../../../theme/tokens'
import { formatDistance } from '../../../utils/distance'
import { formatVnd } from '../../../utils/chatFormat'
import { formatShortDateTime } from '../../../utils/taskForm'
import { BUDGET_MAX_THOUSAND, BUDGET_MIN_THOUSAND, formatThousandVnd } from '../../../utils/taskForm'
import { BLOCKED_FOR_NEW_INVITE_STATUSES, inviteButtonIcon, inviteButtonLabel } from '../inviteState'
import type { InviteState } from '../inviteState'

type Props = NativeStackScreenProps<any, 'PosterSuggestedTaskers'>

function formatBudget(amount: number | null) {
  return amount != null ? formatVnd(amount) : 'Thoả thuận'
}

// So lan thu toi da khi goi API goi y that bai (loi mang/server, KHONG phai loi nghiep vu tu AI -
// backend da tu xu ly loi AI bang template fallback). GET nay khong doi trang thai server
// (idempotent) nen thu lai an toan - port tu SuggestedTaskersPanel.tsx (web).
const MAX_FETCH_ATTEMPTS = 3
const RETRY_DELAYS_MS = [800, 1600]

function delay(ms: number) {
  return new Promise((resolve) => setTimeout(resolve, ms))
}

async function fetchSuggestionsWithRetry(taskId: string, expand: boolean): Promise<SuggestedTaskerResponse[]> {
  let lastError: unknown
  for (let attempt = 0; attempt < MAX_FETCH_ATTEMPTS; attempt++) {
    try {
      return await getSuggestedTaskers(taskId, expand)
    } catch (error) {
      lastError = error
      if (attempt < RETRY_DELAYS_MS.length) await delay(RETRY_DELAYS_MS[attempt])
    }
  }
  throw lastError
}

/**
 * Man hinh "Tasker gợi ý" (UC09 mo rong, Poster chu dong moi) - port tu SuggestedTaskersPanel.tsx
 * (web), bo lam the gioi han theo thiet bi di dong: khong co bo cuc 2 cot/rail dinh (sticky) nhu
 * web, thay bang 1 cot tuan tu (the tom tat viec + 2 Alert giai thich luong moi -> banner AI ->
 * danh sach goi y); khong co luoi 2 cot cho cac goi y hang 2+ (CompactTaskerCard), xep doc tung
 * cai cho man hep. 2 dialog cua web (SuggestedTaskerDetailDialog, InviteTaskerDialog) doi thanh
 * BottomSheet co san cua mobile. Goi y bi "Bỏ qua" chi an o FE (khong goi API), co 1 nut "Hoàn
 * tác" duy nhat phuc hoi dung goi y vua bo qua gan nhat (giong het web).
 */
export function PosterSuggestedTaskersScreen({ route, navigation }: Props) {
  const taskId = route.params?.taskId as string

  const [task, setTask] = useState<PosterTaskResponse | null>(null)
  const [suggestions, setSuggestions] = useState<SuggestedTaskerResponse[] | null>(null)
  const [loadError, setLoadError] = useState('')
  const [inviteStates, setInviteStates] = useState<Record<string, InviteState>>({})
  const [dismissedIds, setDismissedIds] = useState<Set<string>>(new Set())
  const [dismissOrder, setDismissOrder] = useState<string[]>([])
  const [selectedTaskerId, setSelectedTaskerId] = useState<string | null>(null)
  const [expanded, setExpanded] = useState(false)
  const [expanding, setExpanding] = useState(false)
  const [inviteTarget, setInviteTarget] = useState<SuggestedTaskerResponse | null>(null)
  const [inviteExpiryHours, setInviteExpiryHours] = useState<number | null>(null)

  const loadSuggestions = (expand: boolean) => {
    setLoadError('')
    fetchSuggestionsWithRetry(taskId, expand)
      .then(setSuggestions)
      .catch((error) => {
        setSuggestions([])
        const message = error instanceof ApiError ? error.message : 'Không tải được danh sách Tasker gợi ý.'
        setLoadError(message)
        toast.danger(`${message} (đã thử lại ${MAX_FETCH_ATTEMPTS} lần)`)
      })
  }

  useEffect(() => {
    getPosterTask(taskId).catch(() => null).then(setTask)
    setSuggestions(null)
    setInviteStates({})
    loadSuggestions(false)
    // Nap lai cac loi moi/don ung tuyen da co cho task nay de nut "Mời" hien dung trang thai
    // disabled va "Đã mời" ngay tu dau, khong bi reset ve 0 moi khi man mount lai.
    getTaskApplications(taskId)
      .then((applicants) => {
        setInviteStates((prev) => {
          const next = { ...prev }
          for (const applicant of applicants) {
            if (applicant.status === 'INVITED') next[applicant.taskerId] = 'invited'
            else if (BLOCKED_FOR_NEW_INVITE_STATUSES.includes(applicant.status)) next[applicant.taskerId] = 'applied'
          }
          return next
        })
      })
      .catch(() => { /* khong chan luong chinh, chi mat phan khoi phuc trang thai da moi tu truoc */ })
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [taskId])

  useEffect(() => {
    getSystemParameters().then((p) => setInviteExpiryHours(p.inviteExpiryHours)).catch(() => {})
  }, [])

  const submitInvite = (tasker: SuggestedTaskerResponse, payload: { message?: string, proposedPrice?: number }) => {
    setInviteStates((prev) => ({ ...prev, [tasker.taskerId]: 'inviting' }))
    inviteTasker(taskId, { taskerId: tasker.taskerId, ...payload })
      .then(() => {
        setInviteStates((prev) => ({ ...prev, [tasker.taskerId]: 'invited' }))
        setInviteTarget(null)
        toast.success(`Đã gửi lời mời tới ${tasker.fullName}.`)
      })
      .catch((error) => {
        const alreadyApplied = error instanceof ApiError && error.code === ALREADY_APPLIED_ERROR_CODE
        setInviteStates((prev) => ({ ...prev, [tasker.taskerId]: alreadyApplied ? 'applied' : 'idle' }))
        if (alreadyApplied) setInviteTarget(null)
        toast.danger(error instanceof ApiError ? error.message : 'Gửi lời mời thất bại, thử lại sau.')
      })
  }

  const dismiss = (taskerId: string) => {
    setDismissedIds((prev) => new Set(prev).add(taskerId))
    setDismissOrder((prev) => [...prev, taskerId])
    if (selectedTaskerId === taskerId) setSelectedTaskerId(null)
  }

  const undoLastDismiss = () => {
    setDismissOrder((prev) => {
      if (prev.length === 0) return prev
      const lastId = prev[prev.length - 1]
      setDismissedIds((ids) => { const next = new Set(ids); next.delete(lastId); return next })
      return prev.slice(0, -1)
    })
  }

  const handleLoadMore = () => {
    setExpanding(true)
    fetchSuggestionsWithRetry(taskId, true)
      .then((next) => { setSuggestions(next); setExpanded(true) })
      .catch((error) => toast.danger(error instanceof ApiError ? error.message : 'Không mở rộng được tìm kiếm, thử lại sau.'))
      .finally(() => setExpanding(false))
  }

  const visibleSuggestions = (suggestions ?? []).filter((t) => !dismissedIds.has(t.taskerId))
  const selectedTasker = selectedTaskerId ? (suggestions ?? []).find((t) => t.taskerId === selectedTaskerId) ?? null : null
  const invitedCount = Object.values(inviteStates).filter((s) => s === 'invited').length

  return (
    <SafeAreaView style={styles.container} edges={['top', 'left', 'right']}>
      <ScrollView contentContainerStyle={styles.scrollContent}>
        <Pressable onPress={() => navigation.goBack()} hitSlop={12} style={styles.backRow}>
          <Feather name="arrow-left" size={22} color={colors.textTitle} />
          <Text style={styles.backText}>Chi tiết công việc</Text>
        </Pressable>

        <Text style={styles.screenTitle}>Tasker gợi ý</Text>

        {task ? (
          <Card>
            <View style={styles.cardGap}>
              <Text style={styles.sectionLabel}>VIỆC ĐANG MỜI</Text>
              <Text style={styles.taskTitle} numberOfLines={2}>{task.title}</Text>
              <DataRow label="Địa điểm" value={task.addressText} />
              <DataRow label="Thời gian" value={task.scheduledAt ? formatShortDateTime(task.scheduledAt) : 'Chưa chọn giờ cụ thể'} />
              <DataRow label="Ngân sách" value={formatBudget(task.budgetAmount)} />
              <DataRow label="Đã mời" value={`${invitedCount} người`} last />
            </View>
          </Card>
        ) : null}

        <Alert tone="info" title="Mời không phải là giao việc">
          Lời mời tạo một ứng viên chờ Tasker chấp nhận. Việc chỉ chuyển sang Đã nhận khi họ bấm Chấp nhận.
        </Alert>
        <Alert tone="warning" title="Có thể mời nhiều người cùng lúc">
          Việc sẽ được giao cho Tasker đầu tiên bấm Chấp nhận. Các lời mời còn lại vẫn ở trạng thái chờ cho đến khi chính họ phản hồi.
        </Alert>

        {suggestions == null ? (
          <View style={styles.centerFill}>
            <ActivityIndicator size="large" color={colors.brand} />
            <Text style={styles.loadingText}>Đang tìm Tasker phù hợp…</Text>
          </View>
        ) : visibleSuggestions.length === 0 && dismissOrder.length === 0 ? (
          loadError ? (
            <Alert tone="danger" title="Không tải được dữ liệu">
              {loadError}
              <View style={{ marginTop: spacing.sp3 }}>
                <Button variant="secondary" onPress={() => { setSuggestions(null); loadSuggestions(false) }}
                  icon={<Feather name="refresh-cw" size={16} color={colors.brand} />}>Thử lại</Button>
              </View>
            </Alert>
          ) : (
            <EmptyState icon="user" title="Chưa tìm được Tasker phù hợp." />
          )
        ) : (
          <>
            {visibleSuggestions.length > 0 ? (
              <View style={styles.aiBanner}>
                <Feather name="zap" size={18} color={colors.brandStrong} />
                <Text style={styles.aiBannerText}>
                  {`${visibleSuggestions.length} tasker dưới đây khớp với "${task?.title ?? 'việc này'}" theo khoảng cách, kỹ năng đã xác minh và lịch rảnh. Bạn mời ai cũng được, hoặc tự tìm người khác.`}
                </Text>
              </View>
            ) : null}

            {dismissOrder.length > 0 ? (
              <View style={styles.dismissBar}>
                <Text style={styles.muted}>{`Đã bỏ qua ${dismissOrder.length} gợi ý.`}</Text>
                <Pressable onPress={undoLastDismiss} hitSlop={8} style={styles.undoBtn}>
                  <Feather name="rotate-ccw" size={14} color={colors.brand} />
                  <Text style={styles.undoText}>Hoàn tác</Text>
                </Pressable>
              </View>
            ) : null}

            {visibleSuggestions.length === 0 ? (
              <EmptyState icon="user" title="Đã bỏ qua hết gợi ý hiện có." />
            ) : (
              visibleSuggestions.map((tasker, i) => (
                i === 0 ? (
                  <FeaturedTaskerCard
                    key={tasker.taskerId}
                    tasker={tasker}
                    inviteState={inviteStates[tasker.taskerId] ?? 'idle'}
                    onOpenDetail={() => setSelectedTaskerId(tasker.taskerId)}
                    onInvite={() => setInviteTarget(tasker)}
                    onToggleDismiss={() => dismiss(tasker.taskerId)}
                  />
                ) : (
                  <CompactTaskerCard
                    key={tasker.taskerId}
                    tasker={tasker}
                    inviteState={inviteStates[tasker.taskerId] ?? 'idle'}
                    onOpenDetail={() => setSelectedTaskerId(tasker.taskerId)}
                    onInvite={() => setInviteTarget(tasker)}
                  />
                )
              ))
            )}

            {!expanded ? (
              <Button variant="ghost" disabled={expanding} onPress={handleLoadMore}
                icon={<Feather name="search" size={16} color={colors.brand} />}>
                {expanding ? 'Đang tìm thêm…' : 'Xem thêm gợi ý (mở rộng phạm vi tìm kiếm)'}
              </Button>
            ) : null}
          </>
        )}
      </ScrollView>

      {selectedTasker && task ? (
        <SuggestedTaskerDetailSheet
          task={task}
          tasker={selectedTasker}
          inviteState={inviteStates[selectedTasker.taskerId] ?? 'idle'}
          dismissed={dismissedIds.has(selectedTasker.taskerId)}
          onClose={() => setSelectedTaskerId(null)}
          onInvite={() => setInviteTarget(selectedTasker)}
          onToggleDismiss={() => {
            if (dismissedIds.has(selectedTasker.taskerId)) {
              setDismissedIds((ids) => { const next = new Set(ids); next.delete(selectedTasker.taskerId); return next })
              setDismissOrder((prev) => prev.filter((id) => id !== selectedTasker.taskerId))
            } else {
              dismiss(selectedTasker.taskerId)
            }
          }}
        />
      ) : null}

      {inviteTarget ? (
        <InviteTaskerSheet
          tasker={inviteTarget}
          task={task}
          inviteExpiryHours={inviteExpiryHours}
          busy={inviteStates[inviteTarget.taskerId] === 'inviting'}
          onClose={() => setInviteTarget(null)}
          onSubmit={(payload) => submitInvite(inviteTarget, payload)}
        />
      ) : null}
    </SafeAreaView>
  )
}

function DataRow({ label, value, last }: { label: string, value: string, last?: boolean }) {
  return (
    <View style={[styles.dataRow, last && { borderBottomWidth: 0 }]}>
      <Text style={styles.dataLabel}>{label}</Text>
      <Text style={styles.dataValue} numberOfLines={1}>{value}</Text>
    </View>
  )
}

function ReasonsConcerns({ reasons, concerns }: { reasons: string[], concerns: string[] }) {
  return (
    <>
      {reasons.length > 0 ? (
        <View style={styles.reasonBox}>
          <Text style={[styles.boxLabel, { color: colors.brandStrong }]}>VÌ SAO AI GỢI Ý NGƯỜI NÀY</Text>
          {reasons.map((reason) => (
            <View key={reason} style={styles.itemRow}>
              <Feather name="check-circle" size={15} color={colors.success} style={styles.itemIcon} />
              <Text style={styles.itemText}>{reason}</Text>
            </View>
          ))}
        </View>
      ) : null}
      {concerns.length > 0 ? (
        <View style={styles.concernBox}>
          <Text style={[styles.boxLabel, { color: colors.amber700 }]}>ĐIỂM CẦN LƯU Ý</Text>
          {concerns.map((concern) => (
            <View key={concern} style={styles.itemRow}>
              <Feather name="alert-triangle" size={15} color={colors.warning} style={styles.itemIcon} />
              <Text style={styles.itemText}>{concern}</Text>
            </View>
          ))}
        </View>
      ) : null}
    </>
  )
}

interface FeaturedTaskerCardProps {
  tasker: SuggestedTaskerResponse
  inviteState: InviteState
  onOpenDetail: () => void
  onInvite: () => void
  onToggleDismiss: () => void
}

/** The day du cho goi y hang 1 (rank cao nhat) - vien teal de tach voi cac the gon o duoi, port tu FeaturedTaskerCard (web). */
function FeaturedTaskerCard({ tasker, inviteState, onOpenDetail, onInvite, onToggleDismiss }: FeaturedTaskerCardProps) {
  const verified = tasker.kycStatus === 'VERIFIED'
  return (
    <View style={styles.featuredCard}>
      <View style={styles.featuredHead}>
        <CounterpartAvatarButton accountId={tasker.taskerId} viewerRole="POSTER" name={tasker.fullName} src={tasker.avatarUrl} size={56} />
        <View style={{ flex: 1, minWidth: 0 }}>
          <Text style={styles.taskerName} numberOfLines={1}>{tasker.fullName}</Text>
          <View style={styles.metaRow}>
            <Text style={styles.muted}>{formatDistance(tasker.distanceKm)}</Text>
            <Text style={styles.muted}>{verified ? 'Đã xác minh danh tính' : 'Chưa xác minh danh tính'}</Text>
          </View>
        </View>
        <View style={{ alignItems: 'flex-end' }}>
          <Text style={styles.boxLabel}>Độ khớp</Text>
          <Text style={[styles.confidenceBig, tasker.lowConfidence && { color: colors.warning }]}>{tasker.confidence}%</Text>
        </View>
      </View>

      <ReasonsConcerns reasons={tasker.reasons} concerns={tasker.concerns} />

      <Text style={styles.caption}>
        {`Độ tin cậy ${tasker.confidence}% — gợi ý dựa trên dữ liệu việc đã hoàn tất, không phải cam kết về chất lượng.`}
      </Text>

      <View style={styles.featuredActions}>
        <Button disabled={inviteState !== 'idle'} onPress={onInvite}
          icon={<Feather name={inviteButtonIcon(inviteState)} size={16} color={colors.textOnBrand} />}>
          {inviteButtonLabel(inviteState, true)}
        </Button>
        <View style={styles.actionRow}>
          <View style={styles.actionHalf}>
            <Button variant="secondary" onPress={onOpenDetail} icon={<Feather name="user" size={16} color={colors.brand} />}>Xem hồ sơ</Button>
          </View>
          <View style={styles.actionHalf}>
            <Button variant="ghost" onPress={onToggleDismiss} icon={<Feather name="x" size={16} color={colors.textMuted} />}>Bỏ qua</Button>
          </View>
        </View>
      </View>
    </View>
  )
}

interface CompactTaskerCardProps {
  tasker: SuggestedTaskerResponse
  inviteState: InviteState
  onOpenDetail: () => void
  onInvite: () => void
}

/** The gon cho cac goi y con lai - bam vao the (tru avatar/nut Moi) mo SuggestedTaskerDetailSheet, port tu CompactTaskerCard (web). */
function CompactTaskerCard({ tasker, inviteState, onOpenDetail, onInvite }: CompactTaskerCardProps) {
  const verified = tasker.kycStatus === 'VERIFIED'
  return (
    <Pressable style={styles.compactCard} onPress={onOpenDetail}>
      <View style={styles.compactHead}>
        <CounterpartAvatarButton accountId={tasker.taskerId} viewerRole="POSTER" name={tasker.fullName} src={tasker.avatarUrl} size={44} />
        <View style={{ flex: 1, minWidth: 0 }}>
          <Text style={styles.taskerName} numberOfLines={1}>{tasker.fullName}</Text>
          <Text style={styles.mutedXs}>{verified ? 'Đã xác minh danh tính' : 'Chưa xác minh danh tính'}</Text>
        </View>
        <Text style={[styles.confidenceSm, tasker.lowConfidence && { color: colors.warning }]}>{tasker.confidence}%</Text>
      </View>
      <Text style={styles.compactSummary}>{`Cách ${formatDistance(tasker.distanceKm)} · ${tasker.completedJobsNearby} việc đã hoàn tất gần đây.`}</Text>
      <Button variant="secondary" disabled={inviteState !== 'idle'} onPress={onInvite}
        icon={<Feather name={inviteButtonIcon(inviteState)} size={16} color={colors.brand} />}>
        {inviteButtonLabel(inviteState, false)}
      </Button>
    </Pressable>
  )
}

interface SuggestedTaskerDetailSheetProps {
  task: PosterTaskResponse
  tasker: SuggestedTaskerResponse
  inviteState: InviteState
  dismissed: boolean
  onClose: () => void
  onInvite: () => void
  onToggleDismiss: () => void
}

/** BottomSheet "So sánh với công việc" - thay cho SuggestedTaskerDetailDialog (web, modal 2 cot); mobile xep doc. */
function SuggestedTaskerDetailSheet({ task, tasker, inviteState, dismissed, onClose, onInvite, onToggleDismiss }: SuggestedTaskerDetailSheetProps) {
  const verified = tasker.kycStatus === 'VERIFIED'
  return (
    <BottomSheet visible title="So sánh với công việc" onClose={onClose}>
      <Card tone="sunken">
        <View style={styles.cardGap}>
          <Text style={styles.boxLabel}>CÔNG VIỆC BẠN ĐÃ ĐĂNG</Text>
          <Badge tone="brand">{task.categoryName}</Badge>
          <Text style={styles.taskTitle}>{task.title}</Text>
          <MetaLine icon="map-pin" text={task.addressText} />
          <MetaLine icon="dollar-sign" text={`Ngân sách: ${formatBudget(task.budgetAmount)}`} />
          <MetaLine icon="clock" text={task.scheduledAt ? formatShortDateTime(task.scheduledAt) : 'Chưa chọn giờ cụ thể'} />
        </View>
      </Card>

      <Card tone="sunken">
        <View style={styles.cardGap}>
          <Text style={styles.boxLabel}>TASKER ĐƯỢC GỢI Ý</Text>
          <View style={styles.compactHead}>
            <Avatar name={tasker.fullName} src={tasker.avatarUrl} size={36} />
            <View style={{ minWidth: 0 }}>
              <Text style={styles.taskerName} numberOfLines={1}>{tasker.fullName}</Text>
              <Text style={styles.mutedXs}>{verified ? 'Đã xác minh danh tính' : 'Chưa xác minh danh tính'}</Text>
            </View>
          </View>
          {tasker.lowConfidence ? (
            <Badge tone="warning" icon="alert-triangle">{`Độ tin cậy ${tasker.confidence}% — thấp`}</Badge>
          ) : (
            <Badge tone="success" icon="zap">{`Độ tin cậy ${tasker.confidence}%`}</Badge>
          )}
          <MetaLine icon="map-pin" text={`Cách bạn ${formatDistance(tasker.distanceKm)}`} />
          <MetaLine icon="award" text={`${tasker.completedJobsNearby} việc đã hoàn tất gần đây`} />
        </View>
      </Card>

      <ReasonsConcerns reasons={tasker.reasons} concerns={tasker.concerns} />

      <View style={styles.actionRow}>
        <View style={styles.actionHalf}>
          <Button variant="ghost" onPress={onToggleDismiss}
            icon={<Feather name={dismissed ? 'rotate-ccw' : 'x'} size={16} color={colors.textMuted} />}>
            {dismissed ? 'Hoàn tác' : 'Bỏ qua gợi ý này'}
          </Button>
        </View>
        <View style={styles.actionHalf}>
          <Button disabled={dismissed || inviteState !== 'idle'} onPress={onInvite}
            icon={<Feather name={inviteButtonIcon(inviteState)} size={16} color={colors.textOnBrand} />}>
            {inviteButtonLabel(inviteState, true)}
          </Button>
        </View>
      </View>
    </BottomSheet>
  )
}

function MetaLine({ icon, text }: { icon: keyof typeof Feather.glyphMap, text: string }) {
  return (
    <View style={styles.metaLineRow}>
      <Feather name={icon} size={15} color={colors.textMuted} />
      <Text style={styles.muted} numberOfLines={2}>{text}</Text>
    </View>
  )
}

interface InviteTaskerSheetProps {
  tasker: SuggestedTaskerResponse
  task: PosterTaskResponse | null
  inviteExpiryHours: number | null
  busy: boolean
  onClose: () => void
  onSubmit: (payload: { message?: string, proposedPrice?: number }) => void
}

/**
 * BottomSheet "Mời làm việc này" - thay cho InviteTaskerDialog.tsx (web). Quy uoc nhap gia theo
 * NGHIN DONG (giong het form dang viec/ProposePriceDialog) de Poster khong phai doi don vi; gia
 * de nghi (neu co) di qua kenh chat nhu 1 PRICE_PROPOSAL ngay khi mo kenh, nen de trong van moi
 * duoc.
 */
function InviteTaskerSheet({ tasker, task, inviteExpiryHours, busy, onClose, onSubmit }: InviteTaskerSheetProps) {
  const [amountThousand, setAmountThousand] = useState(
    task?.budgetAmount != null ? String(Math.round(task.budgetAmount / 1000)) : '',
  )
  const [message, setMessage] = useState('')
  const [error, setError] = useState('')

  const handleSubmit = () => {
    if (!amountThousand.trim()) {
      onSubmit({ message: message.trim() || undefined })
      return
    }
    const value = Number(amountThousand)
    if (Number.isNaN(value) || value < BUDGET_MIN_THOUSAND || value > BUDGET_MAX_THOUSAND) {
      setError(`Mức giá phải từ ${(BUDGET_MIN_THOUSAND * 1000).toLocaleString('vi-VN')} đ đến ${(BUDGET_MAX_THOUSAND * 1000).toLocaleString('vi-VN')} đ.`)
      return
    }
    onSubmit({ message: message.trim() || undefined, proposedPrice: value * 1000 })
  }

  return (
    <BottomSheet visible title="Mời làm việc này" onClose={onClose}>
      <View style={styles.inviteHead}>
        <Avatar name={tasker.fullName} src={tasker.avatarUrl} size={44} />
        <View style={{ minWidth: 0, flex: 1 }}>
          <Text style={styles.taskerName} numberOfLines={1}>{tasker.fullName}</Text>
          {inviteExpiryHours != null ? (
            <Text style={styles.mutedXs}>{`Họ có ${inviteExpiryHours} giờ để phản hồi, sau đó lời mời tự hết hạn.`}</Text>
          ) : null}
        </View>
      </View>

      <TextField
        label="Giá bạn đề nghị"
        keyboardType="numeric"
        value={amountThousand}
        onChangeText={(t) => { setAmountThousand(t.replace(/\D/g, '')); setError('') }}
        editable={!busy}
        error={error}
        placeholder="Nghìn đồng"
      />
      <Text style={styles.hint}>{amountThousand ? formatThousandVnd(amountThousand) : 'Để trống nếu muốn thương lượng giá trong tin nhắn.'}</Text>

      <TextField
        label="Lời nhắn"
        multiline
        numberOfLines={3}
        maxLength={1000}
        value={message}
        onChangeText={setMessage}
        editable={!busy}
        placeholder="Nói rõ việc cần làm và lý do bạn chọn người này."
        style={styles.textarea}
      />

      <Alert tone="info" title="Mời không phải là giao việc">
        Lời mời tạo một ứng viên chờ Tasker chấp nhận. Sau khi họ chấp nhận, bạn vẫn phải bấm "Chọn người này" và chọn phương thức thanh toán mới thành giao việc thật.
      </Alert>

      <View style={styles.actionRow}>
        <View style={styles.actionHalf}>
          <Button variant="secondary" onPress={onClose} disabled={busy}>Huỷ</Button>
        </View>
        <View style={styles.actionHalf}>
          <Button onPress={handleSubmit} loading={busy} icon={<Feather name="send" size={16} color={colors.textOnBrand} />}>
            {busy ? 'Đang gửi…' : 'Gửi lời mời'}
          </Button>
        </View>
      </View>
    </BottomSheet>
  )
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: colors.bgApp },
  scrollContent: { padding: spacing.gutterMobile, paddingBottom: spacing.sp8, gap: spacing.sp4 },
  centerFill: { alignItems: 'center', justifyContent: 'center', gap: spacing.sp3, paddingVertical: spacing.sp8 },
  loadingText: { fontFamily: typography.fontCore, fontSize: typography.body.fontSize, lineHeight: typography.body.lineHeight, color: colors.textMuted },
  backRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.sp2 },
  backText: { fontFamily: typography.fontSemibold, fontSize: typography.body.fontSize, lineHeight: typography.body.lineHeight, color: colors.textTitle },
  screenTitle: { fontFamily: typography.fontBlack, fontSize: typography.h2.fontSize, lineHeight: typography.h2.lineHeight, letterSpacing: typography.h2.letterSpacing, color: colors.textTitle },
  cardGap: { gap: spacing.sp3 },
  sectionLabel: { fontFamily: typography.fontMedium, fontSize: typography.label.fontSize, color: colors.textMuted },
  taskTitle: { fontFamily: typography.fontBold, fontSize: typography.bodyLg.fontSize, lineHeight: typography.bodyLg.lineHeight, color: colors.textTitle },
  dataRow: { flexDirection: 'row', justifyContent: 'space-between', paddingVertical: spacing.sp2, borderBottomWidth: 1, borderBottomColor: colors.borderSubtle },
  dataLabel: { fontFamily: typography.fontCore, fontSize: typography.sm.fontSize, lineHeight: typography.sm.lineHeight, color: colors.textMuted },
  dataValue: { flex: 1, textAlign: 'right', marginLeft: spacing.sp3, fontFamily: typography.fontSemibold, fontSize: typography.sm.fontSize, lineHeight: typography.sm.lineHeight, color: colors.textTitle },
  aiBanner: { flexDirection: 'row', alignItems: 'flex-start', gap: spacing.sp3, backgroundColor: colors.brandTint, borderRadius: radius.lg, padding: spacing.sp4 },
  aiBannerText: { flex: 1, fontFamily: typography.fontCore, fontSize: typography.sm.fontSize, lineHeight: typography.sm.lineHeight, color: colors.textBody },
  dismissBar: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: spacing.sp4, paddingVertical: spacing.sp3, backgroundColor: colors.bgSunken, borderRadius: radius.md },
  undoBtn: { flexDirection: 'row', alignItems: 'center', gap: spacing.sp1 },
  undoText: { fontFamily: typography.fontSemibold, fontSize: typography.sm.fontSize, color: colors.brand },
  muted: { fontFamily: typography.fontCore, fontSize: typography.sm.fontSize, lineHeight: typography.sm.lineHeight, color: colors.textMuted },
  mutedXs: { fontFamily: typography.fontCore, fontSize: typography.xs.fontSize, lineHeight: typography.xs.lineHeight, color: colors.textMuted },
  featuredCard: {
    backgroundColor: colors.surfaceCard, borderRadius: radius.xl, borderWidth: 2, borderColor: colors.brand,
    padding: spacing.sp5, gap: spacing.sp4,
  },
  featuredHead: { flexDirection: 'row', alignItems: 'flex-start', gap: spacing.sp4 },
  metaRow: { flexDirection: 'row', gap: spacing.sp3, flexWrap: 'wrap', marginTop: spacing.sp1 },
  taskerName: { fontFamily: typography.fontSemibold, fontSize: typography.bodyLg.fontSize, lineHeight: typography.bodyLg.lineHeight, color: colors.textTitle },
  boxLabel: { fontFamily: typography.fontMedium, fontSize: typography.label.fontSize, color: colors.textMuted },
  confidenceBig: { fontFamily: typography.fontBlack, fontSize: typography.h2.fontSize, lineHeight: typography.h2.lineHeight, color: colors.brandStrong },
  confidenceSm: { fontFamily: typography.fontBlack, fontSize: typography.bodyLg.fontSize, color: colors.brandStrong },
  caption: { fontFamily: typography.fontCore, fontSize: typography.xs.fontSize, lineHeight: typography.xs.lineHeight, color: colors.textMuted },
  featuredActions: { gap: spacing.sp2, paddingTop: spacing.sp3, borderTopWidth: 1, borderTopColor: colors.borderSubtle },
  actionRow: { flexDirection: 'row', gap: spacing.sp2 },
  actionHalf: { flex: 1 },
  reasonBox: { gap: spacing.sp2, padding: spacing.sp4, borderRadius: radius.md, backgroundColor: colors.successTint, borderWidth: 1, borderColor: colors.teal200 },
  concernBox: { gap: spacing.sp2, padding: spacing.sp4, borderRadius: radius.md, backgroundColor: colors.warningTint, borderWidth: 1, borderColor: colors.amber200 },
  itemRow: { flexDirection: 'row', alignItems: 'flex-start', gap: spacing.sp2 },
  itemIcon: { marginTop: 2 },
  itemText: { flex: 1, fontFamily: typography.fontCore, fontSize: typography.sm.fontSize, lineHeight: typography.sm.lineHeight, color: colors.textBody },
  compactCard: { backgroundColor: colors.surfaceCard, borderRadius: radius.xl, borderWidth: 1, borderColor: colors.borderSubtle, padding: spacing.sp4, gap: spacing.sp3 },
  compactHead: { flexDirection: 'row', alignItems: 'center', gap: spacing.sp3 },
  compactSummary: { fontFamily: typography.fontCore, fontSize: typography.sm.fontSize, lineHeight: typography.sm.lineHeight, color: colors.textBody },
  metaLineRow: { flexDirection: 'row', alignItems: 'flex-start', gap: spacing.sp2 },
  inviteHead: { flexDirection: 'row', alignItems: 'center', gap: spacing.sp3 },
  hint: { fontFamily: typography.fontCore, fontSize: typography.xs.fontSize, lineHeight: typography.xs.lineHeight, color: colors.textFaint, marginTop: -spacing.sp2 },
  textarea: { minHeight: 80, textAlignVertical: 'top', paddingTop: spacing.sp3 },
})

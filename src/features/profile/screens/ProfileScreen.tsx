import { useCallback, useEffect, useRef, useState } from 'react'
import type { ReactNode } from 'react'
import { ActivityIndicator, AppState, RefreshControl, ScrollView, StyleSheet, Text, View } from 'react-native'
import { Pressable } from '../../../components/Pressable'
import { SafeAreaView } from 'react-native-safe-area-context'
import { KeyboardSafeView } from '../../../components/KeyboardSafeView'
import { useFocusEffect, useNavigation, useRoute } from '@react-navigation/native'
import type { RouteProp } from '@react-navigation/native'
import type { NativeStackNavigationProp } from '@react-navigation/native-stack'
import { Feather } from '@expo/vector-icons'
import {
  addAvailabilitySlot,
  deleteAvailabilitySlot,
  getMyAvailabilitySlots,
  getMyLatestKyc,
  getMyProfile,
  getMySkills,
  getMyProfileViews,
  getPublicProfile,
  listServiceCategories,
  updateAvailabilitySlot,
  updateMyProfile,
} from '../../../api/users'
import type {
  AvailabilityMode,
  AvailabilitySlotResponse,
  KycStatus,
  KycStatusResponse,
  LocationType,
  ProfileResponse,
  ProfileViewStats,
  PublicProfileResponse,
  ServiceCategoryResponse,
  TaskerSkillResponse,
} from '../../../api/users'
import { getMyPerformance, getMyPosterPerformance, getMyReputation } from '../../../api/reviews'
import { getMyActivityStats } from '../../../api/tasks'
import type { ApplicationActivityStats } from '../../../api/tasks'
import type { MyReputationResponse, PosterPerformance, ReputationView, TaskerPerformance } from '../../../api/reviews'
import { ApiError } from '../../../api/client'
import { PosterPublicCard, TaskerPublicCard, TaskerStatBadges } from '../components/PublicProfileCards'
import { TaskerWorkStatusCard } from '../../tasker/components/TaskerWorkStatusCard'
import { AvatarViewer, ProfileAvatarSheet } from '../components/ProfileAvatarSheet'
import { useAvatarUpload } from '../useAvatarUpload'
import { toast } from '../../../stores/toastStore'
import { Alert } from '../../../components/Alert'
import { Avatar } from '../../../components/Avatar'
import { Badge } from '../../../components/Badge'
import { Button } from '../../../components/Button'
import { Chip } from '../../../components/Chip'
import { Field } from '../../../components/Field'
import { ListRow } from '../../../components/ListRow'
import { SelectField } from '../../../components/SelectField'
import { TextField } from '../../../components/TextField'
import { useAuthStore } from '../../../stores/authStore'
import { colors, radius, spacing, typography } from '../../../theme/tokens'
import { DAY_LABELS } from '../../../utils/dayOfWeek'
import { LOCATION_TYPE_OPTIONS } from '../../../utils/locationType'
import { WeeklySchedule } from '../components/WeeklySchedule'
import { buildCompleteness, completenessPercent } from '../profileCompleteness'
import type { CompletenessItem } from '../profileCompleteness'
import type { TaskerStackParamList } from '../../../app/navigation/types'

// Dong phu cua hang "Xac minh danh tinh" - mo ta trang thai KYC hien tai.
function kycStatusDescription(status: KycStatus, detail: KycStatusResponse | null): string {
  switch (status) {
    case 'VERIFIED':
      return detail?.reviewedAt ? `Danh tính đã được duyệt ngày ${new Date(detail.reviewedAt).toLocaleDateString('vi-VN')}.` : 'Danh tính của bạn đã được duyệt.'
    case 'VERIFYING':
      return 'Hồ sơ đang được đối chiếu, thường trong 1–3 ngày làm việc.'
    case 'REJECTED':
      return detail?.rejectionReason ? `Hồ sơ bị từ chối: ${detail.rejectionReason}` : 'Hồ sơ xác thực bị từ chối, nộp lại để tiếp tục.'
    case 'CANCELLED':
      return 'Bạn đã huỷ hồ sơ xác thực gần nhất.'
    case 'NOT_SUBMITTED':
    default:
      return 'Bắt buộc trước khi khai báo kỹ năng và nhận việc.'
  }
}

/** Hai khoang [aStart,aEnd) va [bStart,bEnd) (chuoi "HH:MM") co chong lan hay khong. */
function timeRangesOverlap(aStart: string, aEnd: string, bStart: string, bEnd: string) {
  return aStart < bEnd && bStart < aEnd
}

// Khop @Min(1)/@Max(50) cua UpdateProfileRequest.preferredRadiusKm.
const RADIUS_OPTIONS = [3, 5, 10, 15, 20, 30, 50].map((km) => ({ value: String(km), label: `${km} km` }))
const BIO_MAX = 1000

/** "4,8 ★ · 12 đánh giá" hoac "Chua co danh gia". */
function reputationText(view: ReputationView | undefined): string {
  if (!view || view.averageScore == null || view.reviewCount === 0) return 'Chưa có đánh giá'
  return `${view.averageScore.toFixed(1).replace('.', ',')} ★ · ${view.reviewCount} đánh giá`
}

/**
 * Ho so cua toi - UC03 (mobile, thiet ke lai 2026-11-09 doi ung ProfilePage.tsx web): 2 tab "Ho so cua toi" / "Nguoi
 * dang viec (nhan viec) thay gi". Anh, ho ten, SDT, dia chi sua o man Cai dat (SettingsScreen, nut "Sua thong tin");
 * email/mat khau/2 lop/thiet bi o Cai dat -> Tai khoan & bao mat. Trang nay giu: gioi thieu ban than, ho so nghe +
 * nang luc & lich lam viec (Tasker), gioi thieu ngan (Poster), muc do hoan thien, uy tin, doi vai tro. Cai dat + Dang xuat nam o menu avatar tren Tong quan (AccountMenuSheet).
 * 2026-11-12 (thiet ke lai lan 2): segmented "Chinh sua / Xem truoc" dinh tren cung; dau trang mo (khong boc the) voi 2
 * nut ro chu "Sua thong tin" + "Doi sang <vai con lai>" (thay toggle RoleSwitch); "Hieu qua ho so" thanh 3 o so lieu ngay
 * duoi dau trang; moi nhom dung tieu de ngoai + 1 kieu khung trang (Section/surface) thay vi tieu de nhet trong the.
 * 2026-11-12: bo tieu de "Hieu qua ho so" (3 o so lieu gop vao khoi dau trang); "Thong tin lien he" -> "Thong tin", gop
 * luon o gioi thieu ban than vao cung khoi.
 */
export function ProfileScreen() {
  // Ten route Settings co o ca 2 stack; TaskerKyc/TaskerSkills/TaskerEarnings chi dung khi dang o vai Tasker.
  const navigation = useNavigation<NativeStackNavigationProp<TaskerStackParamList>>()
  const session = useAuthStore((state) => state.session)
  const activeRole = useAuthStore((state) => state.activeRole)
  const setActiveRole = useAuthStore((state) => state.setActiveRole)
  const accountRoles = session?.account.roles
  // Chip che do bam duoc de doi vai tro khi tai khoan co ca 2 vai tro (thay toggle RoleSwitch cu, giong chip o Tong quan).
  const canSwitchRole = !!accountRoles?.includes('poster') && !!accountRoles.includes('tasker')
  const isTasker = activeRole === 'tasker'
  const isPoster = activeRole === 'poster'
  const accountId = session?.account.id

  const [tab, setTab] = useState<'mine' | 'public'>('mine')
  // Mo thang tab "... thay gi" khi den tu nut "Xem ho so cong khai" cua the Uy tin o Tong quan (2026-12-01, khop web).
  // Param kem moc thoi gian "at" de bam lai nhieu lan van kich hoat (params giu nguyen giua cac lan vao tab).
  const route = useRoute<RouteProp<{ Profile: { tab?: 'public', at?: number } | undefined }, 'Profile'>>()
  const openPublicAt = route.params?.tab === 'public' ? route.params.at : undefined
  useEffect(() => { if (openPublicAt != null) setTab('public') }, [openPublicAt])
  const [loading, setLoading] = useState(true)
  const [refreshing, setRefreshing] = useState(false)
  const [isNewProfile, setIsNewProfile] = useState(false)
  const [loadError, setLoadError] = useState('')
  const [profile, setProfile] = useState<ProfileResponse | null>(null)
  const isFirstLoad = useRef(true)

  const [bio, setBio] = useState('')
  const [bioBusy, setBioBusy] = useState(false)
  const [bioError, setBioError] = useState('')
  const bioDirtyRef = useRef(false)

  const [categories, setCategories] = useState<ServiceCategoryResponse[]>([])
  const [skills, setSkills] = useState<TaskerSkillResponse[]>([])
  const [skillsError, setSkillsError] = useState('')
  const [slots, setSlots] = useState<AvailabilitySlotResponse[]>([])
  const [slotsLoading, setSlotsLoading] = useState(false)
  const [slotError, setSlotError] = useState('')
  const [slotBusy, setSlotBusy] = useState(false)
  const [kycDetail, setKycDetail] = useState<KycStatusResponse | null>(null)
  const [reputation, setReputation] = useState<MyReputationResponse | null>(null)
  // So viec hoan tat / % hoan tat / % dung gio cho the Tasker o tab "Nguoi khac thay gi" (chi tai o vai Tasker).
  const [performance, setPerformance] = useState<TaskerPerformance | undefined>(undefined)
  // So viec hoan tat khi lam Poster cho the Poster o tab hoso cong khai (chi tai o vai Poster).
  const [posterPerformance, setPosterPerformance] = useState<PosterPerformance | undefined>(undefined)
  // Khoi "Hieu qua ho so": luot xem 30 ngay + chi so ung tuyen; undefined = dang tai/loi (hien "—").
  const [profileViews, setProfileViews] = useState<ProfileViewStats | undefined>(undefined)
  const [activityStats, setActivityStats] = useState<ApplicationActivityStats | undefined>(undefined)
  const [publicProfile, setPublicProfile] = useState<PublicProfileResponse | null>(null)

  const [radiusBusy, setRadiusBusy] = useState(false)
  const [radiusError, setRadiusError] = useState('')
  const [modeBusy, setModeBusy] = useState(false)
  const [modeError, setModeError] = useState('')

  const [jobCategoryIds, setJobCategoryIds] = useState<Set<string>>(new Set())
  const [locationType, setLocationType] = useState<LocationType | ''>('')
  const [arrivalNotes, setArrivalNotes] = useState('')
  const [posterBusy, setPosterBusy] = useState(false)
  const [posterError, setPosterError] = useState('')

  // Menu avatar (2026-11-15): sheet thao tac + trinh xem anh toan man hinh.
  const [avatarSheetOpen, setAvatarSheetOpen] = useState(false)
  const [avatarViewerOpen, setAvatarViewerOpen] = useState(false)

  bioDirtyRef.current = bio.trim() !== (profile?.bio ?? '').trim()

  /** Cap nhat ho so dang hien; giu nguyen o gioi thieu neu nguoi dung dang go do (refetch nen khong ghi de). */
  function applyProfile(next: ProfileResponse) {
    setProfile(next)
    if (!bioDirtyRef.current) setBio(next.bio ?? '')
    setJobCategoryIds(new Set(next.jobCategoryIds))
    setLocationType(next.locationType ?? '')
    setArrivalNotes(next.arrivalNotes ?? '')
  }

  const { uploading: avatarUploading, pickAndUpload } = useAvatarUpload(applyProfile)

  /**
   * Dong sheet avatar roi moi chay thao tac tiep (mo camera/thu vien, mo trinh xem anh, chuyen man): mo picker hay Modal
   * khac trong luc Modal sheet dang truot xuong de bi bo qua tren iOS, nen doi het animation (~300ms).
   */
  function afterAvatarSheet(action: () => void) {
    setAvatarSheetOpen(false)
    setTimeout(action, 350)
  }

  /** Tai lai tat ca - dung cho lan dau, pull-to-refresh, quay lai tab va app tro lai foreground. */
  const refetchAll = useCallback(async () => {
    setLoadError('')
    try {
      applyProfile(await getMyProfile())
      setIsNewProfile(false)
    } catch (error) {
      if (error instanceof ApiError && error.code === 'USR-404-PROFILE_NOT_FOUND') setIsNewProfile(true)
      else setLoadError(error instanceof ApiError ? error.message : 'Không tải được hồ sơ. Kiểm tra mạng rồi thử lại.')
    }
    getMyReputation().then(setReputation).catch(() => {})
    getMyProfileViews().then(setProfileViews).catch(() => {})
    getMyActivityStats().then(setActivityStats).catch(() => {})
    if (isTasker) {
      setSlotsLoading(true)
      const [skillsResult, slotsResult, kycResult] = await Promise.allSettled([getMySkills(), getMyAvailabilitySlots(), getMyLatestKyc()])
      if (skillsResult.status === 'fulfilled') { setSkills(skillsResult.value); setSkillsError('') } else setSkillsError('Không tải được kỹ năng đã xác minh.')
      if (slotsResult.status === 'fulfilled') setSlots(slotsResult.value)
      if (kycResult.status === 'fulfilled') setKycDetail(kycResult.value)
      setSlotsLoading(false)
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isTasker])

  useEffect(() => {
    let cancelled = false
    refetchAll().finally(() => { if (!cancelled) setLoading(false) })
    listServiceCategories().then((list) => { if (!cancelled) setCategories(list) }).catch(() => {})
    return () => { cancelled = true }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  // Quay lai tab Ho so (vd vua luu o man Cai dat) - tai lai, bo qua lan focus dau (useEffect tren da tai).
  useFocusEffect(
    useCallback(() => {
      if (isFirstLoad.current) {
        isFirstLoad.current = false
        return
      }
      void refetchAll()
    }, [refetchAll]),
  )

  useEffect(() => {
    const subscription = AppState.addEventListener('change', (state) => {
      if (state === 'active' && !loading && !refreshing) void refetchAll()
    })
    return () => subscription.remove()
  }, [loading, refreshing, refetchAll])

  // Tab "Nguoi khac thay gi": tai lai moi lan mo tab.
  useEffect(() => {
    if (tab !== 'public' || !accountId) return
    let cancelled = false
    getPublicProfile(accountId).then((p) => { if (!cancelled) setPublicProfile(p) }).catch(() => {})
    return () => { cancelled = true }
  }, [tab, accountId])

  // % hoan tat / % dung gio / so viec hoan tat: dung o header "Ho so cua toi" lan the cong khai, nen tai o moi tab (vai Tasker); loi thi bo qua.
  useEffect(() => {
    let cancelled = false
    if (isTasker) getMyPerformance().then((p) => { if (!cancelled) setPerformance(p) }).catch(() => {})
    else if (isPoster) getMyPosterPerformance().then((p) => { if (!cancelled) setPosterPerformance(p) }).catch(() => {})
    return () => { cancelled = true }
  }, [isTasker, isPoster, tab])

  async function handleRefresh() {
    setRefreshing(true)
    await refetchAll()
    setRefreshing(false)
  }

  /** Luu gioi thieu - gui ca chuoi rong de xoa (BE coi "" la gia tri moi). */
  async function handleSaveBio() {
    setBioError('')
    setBioBusy(true)
    try {
      const updated = await updateMyProfile({ bio: bio.trim() })
      setProfile(updated)
      setBio(updated.bio ?? '')
      toast.success('Đã lưu giới thiệu bản thân.')
    } catch (error) {
      setBioError(error instanceof ApiError ? error.message : 'Không lưu được. Kiểm tra mạng rồi thử lại.')
    } finally {
      setBioBusy(false)
    }
  }

  async function handleRadiusChange(value: string) {
    if (!value) return
    setRadiusError('')
    setRadiusBusy(true)
    try {
      applyProfile(await updateMyProfile({ preferredRadiusKm: Number(value) }))
      toast.success('Đã lưu bán kính làm việc ưu tiên.')
    } catch (error) {
      setRadiusError(error instanceof ApiError ? error.message : 'Không lưu được bán kính làm việc.')
    } finally {
      setRadiusBusy(false)
    }
  }

  async function handleModeChange(mode: AvailabilityMode) {
    if (mode === profile?.availabilityMode) return
    setModeError('')
    setModeBusy(true)
    try {
      applyProfile(await updateMyProfile({ availabilityMode: mode }))
      toast.success(mode === 'FLEXIBLE' ? 'Đã bật giờ linh hoạt.' : 'Đã chuyển sang tự chọn khung giờ.')
    } catch (error) {
      setModeError(error instanceof ApiError ? error.message : 'Không lưu được lịch làm việc.')
    } finally {
      setModeBusy(false)
    }
  }

  async function handleSavePosterIntro(overrides?: { jobCategoryIds?: Set<string>, locationType?: LocationType | '', arrivalNotes?: string }) {
    setPosterError('')
    setPosterBusy(true)
    try {
      const updated = await updateMyProfile({
        locationType: (overrides?.locationType ?? locationType) || undefined,
        arrivalNotes: (overrides?.arrivalNotes ?? arrivalNotes).trim() || undefined,
        jobCategoryIds: Array.from(overrides?.jobCategoryIds ?? jobCategoryIds),
      })
      setProfile(updated)
    } catch (error) {
      setPosterError(error instanceof ApiError ? error.message : 'Không lưu được hồ sơ. Kiểm tra mạng rồi thử lại.')
    } finally {
      setPosterBusy(false)
    }
  }

  function toggleJobCategory(categoryId: string) {
    const next = new Set(jobCategoryIds)
    if (next.has(categoryId)) next.delete(categoryId)
    else next.add(categoryId)
    setJobCategoryIds(next)
    void handleSavePosterIntro({ jobCategoryIds: next })
  }

  // Tu luu "Luu y khi toi nha" 800ms sau khi ngung go.
  useEffect(() => {
    if (!isPoster || !profile) return
    const timer = setTimeout(() => {
      if (arrivalNotes.trim() === (profile.arrivalNotes ?? '').trim()) return
      void handleSavePosterIntro()
    }, 800)
    return () => clearTimeout(timer)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [arrivalNotes, profile?.arrivalNotes])

  async function handleAddSlots(days: number[], start: string, end: string): Promise<boolean> {
    setSlotError('')
    if (days.length === 0) { setSlotError('Chọn ít nhất một ngày.'); return false }
    if (end <= start) { setSlotError('Giờ kết thúc phải sau giờ bắt đầu.'); return false }
    const overlapDay = days.find((day) => slots.some((slot) => slot.dayOfWeek === day
      && timeRangesOverlap(start, end, slot.startTime.slice(0, 5), slot.endTime.slice(0, 5))))
    if (overlapDay != null) {
      setSlotError(`Khung giờ này trùng với một khung giờ đã khai báo trong ${DAY_LABELS[overlapDay]}.`)
      return false
    }
    setSlotBusy(true)
    try {
      const results = await Promise.allSettled(days.map((day) => addAvailabilitySlot({ dayOfWeek: day, startTime: start, endTime: end })))
      const created = results.filter((r): r is PromiseFulfilledResult<AvailabilitySlotResponse> => r.status === 'fulfilled').map((r) => r.value)
      const failed = results.filter((r): r is PromiseRejectedResult => r.status === 'rejected')
      if (created.length > 0) setSlots((prev) => [...prev, ...created].sort((x, y) => x.dayOfWeek - y.dayOfWeek || x.startTime.localeCompare(y.startTime)))
      if (failed.length > 0) {
        const firstError = failed[0].reason
        setSlotError(firstError instanceof ApiError ? firstError.message : `Không thêm được khung giờ cho ${failed.length} ngày.`)
        return false
      }
      toast.success(created.length > 1 ? `Đã thêm khung giờ cho ${created.length} ngày.` : 'Đã thêm khung giờ.')
      return true
    } finally {
      setSlotBusy(false)
    }
  }

  async function handleDeleteSlot(slotId: string): Promise<boolean> {
    setSlotBusy(true)
    try {
      await deleteAvailabilitySlot(slotId)
      setSlots((prev) => prev.filter((slot) => slot.id !== slotId))
      toast.success('Đã xoá khung giờ.')
      return true
    } catch (error) {
      setSlotError(error instanceof ApiError ? error.message : 'Không xoá được khung giờ.')
      return false
    } finally {
      setSlotBusy(false)
    }
  }

  async function handleUpdateSlot(slotId: string, day: number, start: string, end: string): Promise<boolean> {
    setSlotError('')
    if (end <= start) { setSlotError('Giờ kết thúc phải sau giờ bắt đầu.'); return false }
    const overlapping = slots.some((slot) => slot.id !== slotId && slot.dayOfWeek === day
      && timeRangesOverlap(start, end, slot.startTime.slice(0, 5), slot.endTime.slice(0, 5)))
    if (overlapping) { setSlotError('Khung giờ này trùng với một khung giờ đã khai báo trong cùng ngày.'); return false }
    setSlotBusy(true)
    try {
      const updated = await updateAvailabilitySlot(slotId, { dayOfWeek: day, startTime: start, endTime: end })
      setSlots((prev) => prev.map((slot) => (slot.id === updated.id ? updated : slot)).sort((x, y) => x.dayOfWeek - y.dayOfWeek || x.startTime.localeCompare(y.startTime)))
      toast.success('Đã lưu khung giờ.')
      return true
    } catch (error) {
      setSlotError(error instanceof ApiError ? error.message : 'Không lưu được khung giờ.')
      return false
    } finally {
      setSlotBusy(false)
    }
  }

  /** Bam 1 muc con thieu: sang Cai dat / man KYC / Ky nang, hoac ve tab "Ho so cua toi" (truong tren trang nay). */
  function handleCompletenessAction(item: CompletenessItem) {
    const action = item.action
    if (action.kind === 'settings') navigation.navigate('Settings', { tab: 'personal', focusField: action.focusField ? 'address' : undefined })
    else if (action.kind === 'route') navigation.navigate(action.to === '/xac-thuc-danh-tinh' ? 'TaskerKyc' : 'TaskerSkills')
    else setTab('mine')
  }

  if (loading) {
    return (
      <SafeAreaView style={styles.flex} edges={['bottom', 'left', 'right']}>
        <View style={styles.centerFill}><ActivityIndicator color={colors.brand} /></View>
      </SafeAreaView>
    )
  }

  const categoryNameById = new Map(categories.map((c) => [c.id, c.name]))
  const verifiedSkills = skills.filter((skill) => skill.verificationStatus === 'VERIFIED')
  const completeness = buildCompleteness({ role: activeRole, profile, bio, skills, slots })
  const missing = completeness.filter((i) => !i.done)
  const percent = completenessPercent(completeness)
  const roleReputation = isTasker ? reputation?.asTasker : reputation?.asPoster
  const kycStatus = profile?.kycStatus ?? null
  const availabilityMode = profile?.availabilityMode ?? ''
  const viewerLabel = isTasker ? 'Người đăng việc' : 'Người nhận việc'
  const roleLabel = isTasker ? 'Nhận việc' : 'Đăng việc'
  const locationTypeLabel = LOCATION_TYPE_OPTIONS.find((o) => o.value === profile?.locationType)?.label
  const bioDirty = bio.trim() !== (profile?.bio ?? '').trim()
  const switchTargetLabel = isTasker ? 'Đăng việc' : 'Nhận việc'
  const completedCount = isTasker ? performance?.completedCount : posterPerformance?.completedCount
  const displayName = profile?.fullName || 'Tài khoản'
  // 3 o so lieu "Hieu qua ho so" ngay duoi dau trang; moi o 1 mau icon rieng (slate / teal / amber) cho bot don dieu.
  const stats: { key: string, label: string, value: string, icon: FeatherName, color: string, tint: string }[] = [
    { key: 'views', label: 'Lượt xem\n(30 ngày)', value: profileViews ? profileViews.viewCount.toLocaleString('vi-VN') : '—', icon: 'eye', color: colors.info, tint: colors.infoTint },
    isTasker
      ? { key: 'rate', label: 'Tỉ lệ được nhận việc', value: activityStats?.taskerSuccessRatePercent != null ? `${activityStats.taskerSuccessRatePercent}%` : '—', icon: 'trending-up', color: colors.brand, tint: colors.brandTint }
      : { key: 'avg', label: 'Ứng tuyển mỗi việc', value: activityStats?.posterAvgApplicationsPerTask != null ? activityStats.posterAvgApplicationsPerTask.toLocaleString('vi-VN') : '—', icon: 'users', color: colors.brand, tint: colors.brandTint },
    { key: 'done', label: 'Việc đã hoàn tất', value: completedCount != null ? completedCount.toLocaleString('vi-VN') : '—', icon: 'check-square', color: colors.moneyStrong, tint: colors.moneyTint },
  ]
  const contactRows = [
    { label: 'Email', icon: 'mail' as const, value: profile?.email, empty: 'Chưa có email', lines: 1 },
    { label: 'Số điện thoại', icon: 'phone' as const, value: profile?.phone, empty: 'Chưa có số điện thoại', lines: 1 },
    { label: 'Địa chỉ', icon: 'map-pin' as const, value: profile?.addressText || profile?.operatingArea, empty: 'Chưa có địa chỉ', lines: 2 },
  ]

  return (
    <SafeAreaView style={styles.flex} edges={['bottom', 'left', 'right']}>
      <KeyboardSafeView>
      <ScrollView
        automaticallyAdjustKeyboardInsets
        contentContainerStyle={styles.content}
        stickyHeaderIndices={[0]}
        keyboardShouldPersistTaps="handled"
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={() => void handleRefresh()} colors={[colors.brand]} tintColor={colors.brand} />}
      >
        {/* Header dinh: ScrollViewStickyHeader chuyen style cua con truc tiep len khung boc va thay bang {flex:1}, nen
            Segmented phai nam trong 1 View boc rieng (dat flexDirection len con truc tiep se mat -> 2 tab xep doc). */}
        <View style={styles.stickyBar}>
          <Segmented
            value={tab}
            onChange={setTab}
            options={[
              { value: 'mine', label: 'Chỉnh sửa', icon: 'edit-3' },
              { value: 'public', label: 'Xem trước', icon: 'eye' },
            ]}
          />
        </View>

        {loadError ? <Alert tone="danger" title="Không tải được hồ sơ">{loadError}</Alert> : null}
        {isNewProfile ? (
          <Alert tone="info" title="Bạn chưa có hồ sơ" action={<Pressable onPress={() => navigation.navigate('Settings', { tab: 'personal' })}><Text style={styles.link}>Mở Cài đặt</Text></Pressable>}>
            Điền họ tên và địa chỉ ở Cài đặt để tạo hồ sơ.
          </Alert>
        ) : null}

        {tab === 'mine' && (
          <>
            {/* Dau trang mo, can giua (lam lai 2026-11-15): avatar bam duoc (menu anh) + ten + vai/uy tin + chip chi so mau,
                2 nut "Sua thong tin" / "Doi sang ...", roi 3 o so lieu. Can giua de chip it van can doi, khong trong 1 ben. */}
            <View style={styles.heroBlock}>
              <View style={styles.heroCenter}>
                <Pressable
                  onPress={() => setAvatarSheetOpen(true)}
                  disabled={avatarUploading}
                  accessibilityRole="button"
                  accessibilityLabel="Ảnh đại diện - mở tuỳ chọn"
                  style={({ pressed }) => [styles.avatarWrap, pressed && styles.pressedRow]}
                >
                  <Avatar name={displayName} src={profile?.avatarUrl ?? null} size={88} />
                  {avatarUploading ? <View style={styles.avatarOverlay}><ActivityIndicator color={colors.white} /></View> : null}
                  <View style={styles.avatarBadge}><Feather name="camera" size={13} color={colors.white} /></View>
                </Pressable>
                <View style={styles.nameRow}>
                  <Text style={styles.name} numberOfLines={2}>{profile?.fullName || 'Chưa đặt tên'}</Text>
                  {isTasker && kycStatus === 'VERIFIED' ? <Feather name="check-circle" size={18} color={colors.brand} accessibilityLabel="Đã xác minh danh tính" /> : null}
                </View>
                <View style={styles.metaLine}>
                  <View style={styles.metaItem}>
                    <Feather name={isTasker ? 'briefcase' : 'edit-3'} size={13} color={colors.info} />
                    <Text style={styles.metaText}>{`Chế độ ${roleLabel}`}</Text>
                  </View>
                  <View style={styles.metaDot} />
                  <View style={styles.metaItem}>
                    <Feather name="star" size={13} color={roleReputation?.reviewCount ? colors.money : colors.textFaint} />
                    <Text style={styles.metaText}>{reputationText(roleReputation)}</Text>
                  </View>
                </View>
                {isTasker ? <TaskerStatBadges performance={performance} align="center" style={styles.noTopMargin} /> : null}
                {isPoster && ((profile?.jobCategoryIds.length ?? 0) > 0 || locationTypeLabel) ? (
                  <View style={[styles.badges, styles.badgesCenter]}>
                    {(profile?.jobCategoryIds.length ?? 0) > 0 ? <Badge tone="neutral" icon="clipboard">{`${profile?.jobCategoryIds.length} nhóm việc thường thuê`}</Badge> : null}
                    {locationTypeLabel ? <Badge tone="neutral" icon="home">{locationTypeLabel}</Badge> : null}
                  </View>
                ) : null}
              </View>
              <View style={styles.heroActions}>
                <HeroAction icon="edit-2" label="Sửa thông tin" onPress={() => navigation.navigate('Settings', { tab: 'personal' })} />
                {canSwitchRole
                  ? <HeroAction icon="repeat" tone="brand" label={`Đổi sang ${switchTargetLabel}`} onPress={() => setActiveRole(isTasker ? 'poster' : 'tasker')} />
                  : null}
              </View>
              {/* 3 o so lieu: icon mau rieng tung o + nhan ngan (toi da 2 dong) cho gon chieu cao. */}
              <View style={styles.statsCard}>
                {stats.map((stat, index) => (
                  <View key={stat.key} style={[styles.statCell, index > 0 && styles.statDivider]}>
                    <View style={[styles.statIcon, { backgroundColor: stat.tint }]}><Feather name={stat.icon} size={14} color={stat.color} /></View>
                    <Text style={styles.statValue} numberOfLines={1} adjustsFontSizeToFit>{stat.value}</Text>
                    <Text style={styles.statLabel} numberOfLines={2}>{stat.label}</Text>
                  </View>
                ))}
              </View>
            </View>

            {/* Trang thai nhan viec (2026-11-15): "Nhan viec moi" + "Nhan viec gap" - ban gon, tieu de ngoai nhu cac nhom khac. */}
            {isTasker && profile ? <TaskerWorkStatusCard profile={profile} onProfileUpdated={applyProfile} /> : null}

            {/* Hoan thien ho so: chi hien khi con thieu muc nao; du 100% thi an luon cho gon. */}
            {missing.length > 0 ? (
              <View style={styles.surface}>
                <View style={styles.rowBetween}>
                  <Text style={styles.surfaceTitle}>Hoàn thiện hồ sơ</Text>
                  <Text style={styles.percent}>{percent}%</Text>
                </View>
                <View style={styles.progressTrack}><View style={[styles.progressFill, { width: `${percent}%` }]} /></View>
                <View>
                  {missing.slice(0, 3).map((item) => (
                    <Pressable key={item.key} onPress={() => handleCompletenessAction(item)} style={({ pressed }) => [styles.missingRow, pressed && styles.pressedRow]}>
                      <View style={styles.missingIcon}><Feather name="plus" size={14} color={colors.amber700} /></View>
                      <View style={styles.infoBody}>
                        <Text style={styles.missingTitle}>{item.label}</Text>
                        <Text style={styles.hint}>{item.why}</Text>
                      </View>
                      <Feather name="chevron-right" size={18} color={colors.textFaint} />
                    </Pressable>
                  ))}
                </View>
              </View>
            ) : null}

            {/* Email / SDT / dia chi CU THE (the cong khai chi hien khu vuc) + gioi thieu ban than, gop 1 khoi. */}
            <Section title="Thông tin">
              <View style={styles.surfaceList}>
                {contactRows.map((row, index) => (
                  <View key={row.label} style={[styles.infoRow, index > 0 && styles.infoRowDivider]}>
                    <View style={styles.infoIcon}><Feather name={row.icon} size={16} color={colors.brandStrong} /></View>
                    <View style={styles.infoBody}>
                      <Text style={styles.infoLabel}>{row.label}</Text>
                      <Text style={row.value ? styles.infoValue : styles.infoEmpty} numberOfLines={row.lines} ellipsizeMode={row.lines === 1 ? 'middle' : 'tail'}>{row.value || row.empty}</Text>
                    </View>
                  </View>
                ))}
                <View style={[styles.bioBlock, styles.infoRowDivider]}>
                  {bioError ? <Alert tone="danger" title="Không lưu được">{bioError}</Alert> : null}
                  <TextField
                    label={`Giới thiệu bản thân (${bio.length}/${BIO_MAX})`}
                    value={bio}
                    onChangeText={setBio}
                    editable={!bioBusy && !isNewProfile}
                    multiline
                    numberOfLines={4}
                    maxLength={BIO_MAX}
                    placeholder={isTasker ? 'Ví dụ: 6 năm sửa điện nước dân dụng, có đồ nghề đầy đủ…' : 'Ví dụ: Nhà có người già, mong thợ gọi trước khi tới…'}
                    style={styles.bioInput}
                  />
                  <Text style={styles.hint}>{isTasker ? 'Người đăng việc đọc phần này đầu tiên khi so sánh ứng viên.' : 'Vài dòng về bạn giúp người nhận việc yên tâm hơn.'}</Text>
                  {bioDirty ? (
                    <View style={styles.actionsRow}>
                      <View style={styles.flex1}><Button onPress={() => void handleSaveBio()} loading={bioBusy}>Lưu giới thiệu</Button></View>
                      <Button variant="ghost" disabled={bioBusy} onPress={() => setBio(profile?.bio ?? '')}>Hoàn tác</Button>
                    </View>
                  ) : null}
                </View>
              </View>
            </Section>

            {isPoster && profile && (
              <Section title="Nhu cầu & địa điểm" aside={posterBusy ? 'Đang lưu…' : 'Tự động lưu'} asideIcon={posterBusy ? 'loader' : 'check'}>
                <View style={styles.surface}>
                  <Text style={styles.muted}>Người nhận việc đọc phần này trước khi ứng tuyển.</Text>
                  {posterError ? <Alert tone="danger" title="Không lưu được hồ sơ">{posterError}</Alert> : null}
                  <Field label="Bạn thường thuê việc gì" hint="Giúp người nhận việc biết họ sẽ làm gì ở nhà bạn.">
                    <View style={styles.chipWrap}>
                      {categories.map((category) => (
                        <Chip key={category.id} selected={jobCategoryIds.has(category.id)} onPress={() => !posterBusy && toggleJobCategory(category.id)}>{category.name}</Chip>
                      ))}
                    </View>
                  </Field>
                  <Field label="Loại địa điểm">
                    <SelectField
                      value={locationType}
                      onChange={(v) => { setLocationType(v as LocationType | ''); void handleSavePosterIntro({ locationType: v as LocationType | '' }) }}
                      disabled={posterBusy}
                      options={[{ value: '', label: 'Chưa chọn' }, ...LOCATION_TYPE_OPTIONS]}
                    />
                  </Field>
                  <View style={styles.areaBox}>
                    <Feather name="map-pin" size={16} color={colors.brandStrong} />
                    <View style={styles.infoBody}>
                      <Text style={styles.infoLabel}>Khu vực hiển thị công khai</Text>
                      <Text style={styles.infoValue}>{profile.operatingArea || 'Chưa có'}</Text>
                      <Text style={styles.hint}>Lấy từ địa chỉ trong Cài đặt.</Text>
                    </View>
                  </View>
                  <TextField label="Lưu ý khi tới nhà bạn" value={arrivalNotes} onChangeText={setArrivalNotes} maxLength={500} placeholder="Không bắt buộc" />
                </View>
              </Section>
            )}

            {isTasker && (
              <Section title="Hồ sơ nghề">
                <View style={styles.surfaceList}>
                  {kycStatus && (
                    <ListRow
                      icon="shield"
                      tone={kycStatus === 'VERIFIED' ? 'brand' : kycStatus === 'REJECTED' ? 'danger' : 'warning'}
                      title="Xác minh danh tính"
                      subtitle={kycStatusDescription(kycStatus, kycDetail)}
                      onPress={() => navigation.navigate('TaskerKyc')}
                    />
                  )}
                  <ListRow
                    icon="award"
                    title="Kỹ năng & chứng chỉ"
                    subtitle={categories.length > 0 ? `${verifiedSkills.length}/${categories.length} nhóm dịch vụ đã xác minh` : 'Nhóm dịch vụ và chứng chỉ của bạn'}
                    onPress={() => navigation.navigate('TaskerSkills')}
                  />
                  <ListRow icon="credit-card" tone="money" title="Thu nhập" subtitle="Lịch sử thu nhập và tài khoản ngân hàng" last onPress={() => navigation.navigate('TaskerEarnings')} />
                </View>
              </Section>
            )}

            {isTasker && profile && (
              <Section title="Năng lực & lịch làm việc">
                <View style={styles.surface}>
                  <Text style={styles.subhead}>Kỹ năng đã xác minh</Text>
                  {skillsError ? <Alert tone="danger" title="Không tải được kỹ năng">{skillsError}</Alert> : null}
                  {!skillsError && verifiedSkills.length === 0 ? <Text style={styles.muted}>Chưa có nhóm dịch vụ nào được xác minh.</Text> : null}
                  {verifiedSkills.length > 0 ? (
                    <View>
                      {verifiedSkills.map((skill, index) => {
                        const price = skill.priceMin != null || skill.priceMax != null
                          ? `${skill.priceMin != null ? `${skill.priceMin.toLocaleString('vi-VN')}₫` : '—'} – ${skill.priceMax != null ? `${skill.priceMax.toLocaleString('vi-VN')}₫` : '—'}`
                          : null
                        return (
                          <View key={skill.categoryId} style={[styles.skillItem, index > 0 && styles.skillItemDivider]}>
                            <View style={styles.skillIcon}><Feather name="check" size={16} color={colors.brandStrong} /></View>
                            <View style={styles.infoBody}>
                              <Text style={styles.skillItemTitle} numberOfLines={1}>{categoryNameById.get(skill.categoryId) ?? skill.categoryId}</Text>
                              <Text style={styles.muted}>{skill.yearsExperience} năm kinh nghiệm{price ? ` · ${price}` : ''}</Text>
                            </View>
                          </View>
                        )
                      })}
                    </View>
                  ) : null}

                  <View style={styles.divider} />

                  <Text style={styles.subhead}>Phạm vi nhận việc</Text>
                  <Pressable onPress={() => navigation.navigate('Settings', { tab: 'personal', focusField: 'address' })} style={({ pressed }) => [styles.areaBox, pressed && styles.pressedRow]}>
                    <Feather name="map-pin" size={16} color={colors.brandStrong} />
                    <View style={styles.infoBody}>
                      <Text style={styles.infoLabel}>Khu vực hoạt động</Text>
                      <Text style={styles.infoValue}>{profile.operatingArea || 'Chưa khai báo'}</Text>
                    </View>
                    <Feather name="chevron-right" size={18} color={colors.textFaint} />
                  </Pressable>
                  <Field label="Bán kính ưu tiên">
                    {radiusError ? <Alert tone="danger" title="Không thực hiện được">{radiusError}</Alert> : null}
                    <SelectField
                      value={profile.preferredRadiusKm != null ? String(profile.preferredRadiusKm) : ''}
                      onChange={(v) => void handleRadiusChange(v)}
                      disabled={radiusBusy}
                      options={[{ value: '', label: 'Chưa đặt' }, ...RADIUS_OPTIONS]}
                    />
                  </Field>

                  <View style={styles.divider} />

                  <Text style={styles.subhead}>Lịch làm việc</Text>
                  <Segmented
                    value={availabilityMode === 'FLEXIBLE' ? 'FLEXIBLE' : 'CUSTOM'}
                    onChange={(mode) => void handleModeChange(mode)}
                    disabled={modeBusy}
                    options={[
                      { value: 'FLEXIBLE', label: 'Giờ linh hoạt' },
                      { value: 'CUSTOM', label: 'Tự chọn khung giờ' },
                    ]}
                  />
                  {modeError ? <Alert tone="danger" title="Không thực hiện được">{modeError}</Alert> : null}
                  {availabilityMode === 'FLEXIBLE'
                    ? <Text style={styles.muted}>Bạn có thể nhận việc bất cứ lúc nào. Chuyển sang &quot;Tự chọn khung giờ&quot; để khai báo lịch rảnh.</Text>
                    : (
                        <WeeklySchedule
                          slots={slots}
                          loading={slotsLoading}
                          busy={slotBusy}
                          error={slotError}
                          onAdd={handleAddSlots}
                          onUpdate={handleUpdateSlot}
                          onDelete={handleDeleteSlot}
                          onClearError={() => setSlotError('')}
                        />
                      )}
                </View>
              </Section>
            )}
          </>
        )}

        {tab === 'public' && (
          <>
            <View style={styles.previewNote}>
              <Feather name="eye" size={16} color={colors.brandStrong} />
              <Text style={styles.previewNoteText}>{`Đây là hồ sơ ${viewerLabel.toLowerCase()} nhìn thấy.`}</Text>
            </View>

            {publicProfile && isTasker ? (
              <TaskerPublicCard profile={publicProfile} reputation={reputation?.asTasker} performance={performance} />
            ) : publicProfile ? (
              <PosterPublicCard profile={publicProfile} reputation={roleReputation} performance={posterPerformance} />
            ) : <ActivityIndicator color={colors.brand} />}

            {missing.length > 0 ? (
              <Section title="Bổ sung để hồ sơ thuyết phục hơn">
                <View style={styles.surfaceList}>
                  {missing.map((item, index) => (
                    <Pressable key={item.key} onPress={() => handleCompletenessAction(item)} style={({ pressed }) => [styles.listItem, index > 0 && styles.infoRowDivider, pressed && styles.pressedRow]}>
                      <View style={styles.missingIcon}><Feather name="plus" size={14} color={colors.amber700} /></View>
                      <View style={styles.infoBody}>
                        <Text style={styles.missingTitle}>{item.label}</Text>
                        <Text style={styles.hint}>{item.why}</Text>
                      </View>
                      <Text style={styles.link}>Bổ sung</Text>
                    </Pressable>
                  ))}
                </View>
              </Section>
            ) : null}
          </>
        )}
      </ScrollView>
      </KeyboardSafeView>

      <ProfileAvatarSheet
        visible={avatarSheetOpen}
        name={displayName}
        avatarUrl={profile?.avatarUrl ?? null}
        canChangePhoto={!!profile && !isNewProfile}
        caption={isTasker ? 'Ảnh rõ mặt giúp người đăng việc dễ nhận ra bạn khi tới nơi.' : 'Ảnh rõ mặt giúp người nhận việc dễ nhận ra bạn.'}
        onClose={() => setAvatarSheetOpen(false)}
        onViewPhoto={() => afterAvatarSheet(() => setAvatarViewerOpen(true))}
        onPick={(source) => afterAvatarSheet(() => void pickAndUpload(source))}
        onPreviewPublic={() => { setAvatarSheetOpen(false); setTab('public') }}
        onEditInfo={() => afterAvatarSheet(() => navigation.navigate('Settings', { tab: 'personal' }))}
      />
      <AvatarViewer visible={avatarViewerOpen} uri={profile?.avatarUrl ?? null} name={displayName} onClose={() => setAvatarViewerOpen(false)} />
    </SafeAreaView>
  )
}

type FeatherName = keyof typeof Feather.glyphMap

/** Segmented control kieu iOS: ray xam, o dang chon la "vien thuoc" trang noi len - nhe hon nen teal dac, khong tranh voi nut chinh. */
function Segmented<T extends string>({ value, options, onChange, disabled }: {
  value: T
  options: { value: T, label: string, icon?: FeatherName }[]
  onChange: (value: T) => void
  disabled?: boolean
}) {
  return (
    <View style={styles.segTrack} accessibilityRole="tablist">
      {options.map((option) => {
        const on = option.value === value
        return (
          <Pressable
            key={option.value}
            onPress={() => { if (!disabled && !on) onChange(option.value) }}
            accessibilityRole="tab"
            accessibilityState={{ selected: on, disabled }}
            style={[styles.segItem, on && styles.segItemOn]}
          >
            {option.icon ? <Feather name={option.icon} size={15} color={on ? colors.brandStrong : colors.textMuted} /> : null}
            <Text style={[styles.segLabel, on && styles.segLabelOn]} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.85}>{option.label}</Text>
          </Pressable>
        )
      })}
    </View>
  )
}

/** Nhom noi dung: tieu de chu dam ben ngoai (+ ghi chu nho ben phai) roi toi noi dung - thay cho tieu de nhet trong the. */
function Section({ title, aside, asideIcon, children }: { title: string, aside?: string, asideIcon?: FeatherName, children: ReactNode }) {
  return (
    <View style={styles.section}>
      <View style={styles.sectionHead}>
        <Text style={styles.sectionTitle}>{title}</Text>
        {aside ? (
          <View style={styles.asideRow}>
            {asideIcon ? <Feather name={asideIcon} size={12} color={colors.textFaint} /> : null}
            <Text style={styles.aside}>{aside}</Text>
          </View>
        ) : null}
      </View>
      {children}
    </View>
  )
}

/** Nut hanh dong o dau trang (icon + chu ro rang, cao 44): "outline" vien trung tinh, "brand" nen teal nhat. */
function HeroAction({ icon, label, onPress, tone = 'outline' }: { icon: FeatherName, label: string, onPress: () => void, tone?: 'outline' | 'brand' }) {
  const fg = tone === 'brand' ? colors.brandStrong : colors.textTitle
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      style={({ pressed }) => [styles.heroAction, tone === 'brand' ? styles.heroActionBrand : styles.heroActionOutline, pressed && styles.heroActionPressed]}
    >
      <Feather name={icon} size={16} color={fg} />
      <Text style={[styles.heroActionText, { color: fg }]} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.85}>{label}</Text>
    </Pressable>
  )
}

const styles = StyleSheet.create({
  flex: { flex: 1, backgroundColor: colors.bgApp },
  flex1: { flex: 1 },
  centerFill: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  // paddingTop 0: thanh tab (dong dau, sticky) tu nam sat dau trang, khong de khe ho phia tren khi dinh.
  content: { paddingHorizontal: spacing.gutterMobile, paddingBottom: spacing.sp8, paddingTop: 0, gap: spacing.sp6 },
  stickyBar: { paddingTop: spacing.sp2, paddingBottom: spacing.sp2, backgroundColor: colors.bgApp },

  segTrack: { flexDirection: 'row', padding: spacing.sp1, borderRadius: radius.pill, backgroundColor: colors.paper2 },
  segItem: { flex: 1, minHeight: 40, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: spacing.sp2, paddingHorizontal: spacing.sp2, borderRadius: radius.pill },
  segItemOn: {
    backgroundColor: colors.surfaceCard,
    shadowColor: colors.ink900, shadowOpacity: 0.08, shadowRadius: 4, shadowOffset: { width: 0, height: 1 }, elevation: 2,
  },
  segLabel: { fontFamily: typography.fontSemibold, fontSize: typography.sm.fontSize, lineHeight: typography.sm.lineHeight, color: colors.textMuted },
  segLabelOn: { color: colors.textTitle },

  section: { gap: spacing.sp3 },
  sectionHead: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: spacing.sp3, paddingHorizontal: spacing.sp1 },
  sectionTitle: { flexShrink: 1, fontFamily: typography.fontBold, fontSize: typography.bodyLg.fontSize, lineHeight: typography.bodyLg.lineHeight, color: colors.textTitle },
  asideRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.sp1 },
  aside: { fontFamily: typography.fontMedium, fontSize: typography.xs.fontSize, lineHeight: typography.xs.lineHeight, color: colors.textFaint },

  // Nen trang bo tron, vien hairline - 1 kieu khung duy nhat cho ca trang.
  surface: { gap: spacing.sp4, padding: spacing.sp4, borderRadius: radius.xl, borderWidth: 1, borderColor: colors.borderSubtle, backgroundColor: colors.surfaceCard },
  surfaceList: { borderRadius: radius.xl, borderWidth: 1, borderColor: colors.borderSubtle, backgroundColor: colors.surfaceCard, overflow: 'hidden' },
  surfaceTitle: { fontFamily: typography.fontBold, fontSize: typography.body.fontSize, lineHeight: typography.body.lineHeight, color: colors.textTitle },
  subhead: { fontFamily: typography.fontBold, fontSize: typography.body.fontSize, lineHeight: typography.body.lineHeight, color: colors.textTitle },

  heroBlock: { gap: spacing.sp4, paddingTop: spacing.sp2 },
  heroCenter: { alignItems: 'center', gap: spacing.sp2 },
  avatarWrap: { borderRadius: radius.pill, marginBottom: spacing.sp1 },
  avatarOverlay: { ...StyleSheet.absoluteFill, borderRadius: radius.pill, alignItems: 'center', justifyContent: 'center', backgroundColor: 'rgba(20,32,28,0.45)' },
  // Nut may anh nho goc duoi phai: bao hieu avatar bam duoc; vien mau nen trang de tach khoi anh.
  avatarBadge: {
    position: 'absolute', right: -2, bottom: -2, width: 30, height: 30, borderRadius: radius.pill,
    alignItems: 'center', justifyContent: 'center', backgroundColor: colors.brand, borderWidth: 3, borderColor: colors.bgApp,
  },
  nameRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: spacing.sp1, maxWidth: '100%' },
  name: { flexShrink: 1, textAlign: 'center', fontFamily: typography.fontBlack, fontSize: typography.h2.fontSize, lineHeight: typography.h2.lineHeight, letterSpacing: typography.h2.letterSpacing, color: colors.textTitle },
  metaLine: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'center', columnGap: spacing.sp2, rowGap: spacing.sp1 },
  metaItem: { flexDirection: 'row', alignItems: 'center', gap: spacing.sp1 },
  metaText: { fontFamily: typography.fontMedium, fontSize: typography.sm.fontSize, lineHeight: typography.sm.lineHeight, color: colors.textMuted },
  metaDot: { width: 3, height: 3, borderRadius: 2, backgroundColor: colors.textFaint },
  badges: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sp2 },
  badgesCenter: { justifyContent: 'center' },
  noTopMargin: { marginTop: 0 },
  heroActions: { flexDirection: 'row', gap: spacing.sp3 },
  heroAction: { flex: 1, minHeight: 44, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: spacing.sp2, paddingHorizontal: spacing.sp3, borderRadius: radius.pill, borderWidth: 1 },
  heroActionOutline: { backgroundColor: colors.surfaceCard, borderColor: colors.border },
  heroActionBrand: { backgroundColor: colors.brandTint, borderColor: colors.brandTintStrong },
  heroActionPressed: { transform: [{ translateY: 1 }], opacity: 0.85 },
  heroActionText: { flexShrink: 1, fontFamily: typography.fontSemibold, fontSize: typography.sm.fontSize, lineHeight: typography.sm.lineHeight },

  statsCard: { flexDirection: 'row', paddingVertical: spacing.sp4, borderRadius: radius.xl, borderWidth: 1, borderColor: colors.borderSubtle, backgroundColor: colors.surfaceCard },
  statCell: { flex: 1, alignItems: 'center', gap: spacing.sp1, paddingHorizontal: spacing.sp2 },
  statDivider: { borderLeftWidth: 1, borderLeftColor: colors.borderSubtle },
  statIcon: { width: 28, height: 28, borderRadius: radius.pill, alignItems: 'center', justifyContent: 'center' },
  statValue: { fontFamily: typography.fontBlack, fontSize: typography.h3.fontSize, lineHeight: typography.h3.lineHeight, color: colors.textTitle, fontVariant: ['tabular-nums'] },
  statLabel: { fontFamily: typography.fontCore, fontSize: typography.xs.fontSize, lineHeight: typography.xs.lineHeight, color: colors.textMuted, textAlign: 'center' },

  percent: { fontFamily: typography.fontBlack, fontSize: typography.body.fontSize, lineHeight: typography.body.lineHeight, color: colors.brandStrong },
  progressTrack: { height: 8, borderRadius: radius.pill, backgroundColor: colors.bgSunken, overflow: 'hidden' },
  progressFill: { height: '100%', borderRadius: radius.pill, backgroundColor: colors.brand },
  missingRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.sp3, paddingVertical: spacing.sp3, borderTopWidth: 1, borderTopColor: colors.borderSubtle },
  missingIcon: { width: 28, height: 28, borderRadius: radius.pill, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.warningTint },
  missingTitle: { fontFamily: typography.fontSemibold, fontSize: typography.body.fontSize, lineHeight: typography.body.lineHeight, color: colors.textBody },
  pressedRow: { opacity: 0.6 },
  listItem: { flexDirection: 'row', alignItems: 'center', gap: spacing.sp3, paddingHorizontal: spacing.sp4, paddingVertical: spacing.sp4 },

  infoRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.sp3, paddingHorizontal: spacing.sp4, paddingVertical: spacing.sp4 },
  infoRowDivider: { borderTopWidth: 1, borderTopColor: colors.borderSubtle },
  infoIcon: { width: 36, height: 36, borderRadius: radius.pill, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.brandTint },
  infoBody: { flex: 1, gap: 2 },
  infoLabel: { fontFamily: typography.fontCore, fontSize: typography.xs.fontSize, lineHeight: typography.xs.lineHeight, color: colors.textMuted },
  infoValue: { fontFamily: typography.fontSemibold, fontSize: typography.body.fontSize, lineHeight: typography.body.lineHeight, color: colors.textBody },
  infoEmpty: { fontFamily: typography.fontCore, fontSize: typography.body.fontSize, lineHeight: typography.body.lineHeight, color: colors.textFaint },
  bioBlock: { gap: spacing.sp3, padding: spacing.sp4 },
  areaBox: { flexDirection: 'row', alignItems: 'center', gap: spacing.sp3, padding: spacing.sp3, borderRadius: radius.md, backgroundColor: colors.bgSunken },

  previewNote: { flexDirection: 'row', alignItems: 'center', gap: spacing.sp2, padding: spacing.sp3, borderRadius: radius.md, backgroundColor: colors.brandTint },
  previewNoteText: { flex: 1, fontFamily: typography.fontCore, fontSize: typography.sm.fontSize, lineHeight: typography.sm.lineHeight, color: colors.brandStrong },

  muted: { fontFamily: typography.fontCore, fontSize: typography.sm.fontSize, lineHeight: typography.sm.lineHeight, color: colors.textMuted },
  hint: { fontFamily: typography.fontCore, fontSize: typography.xs.fontSize, lineHeight: typography.xs.lineHeight, color: colors.textFaint },
  link: { fontFamily: typography.fontSemibold, fontSize: typography.sm.fontSize, lineHeight: typography.sm.lineHeight, color: colors.textLink },
  rowBetween: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: spacing.sp3 },
  divider: { borderTopWidth: 1, borderTopColor: colors.borderSubtle },
  bioInput: { minHeight: 96, textAlignVertical: 'top', paddingTop: spacing.sp3 },
  actionsRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.sp3 },
  chipWrap: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sp2 },
  skillItem: { flexDirection: 'row', alignItems: 'center', gap: spacing.sp3, paddingVertical: spacing.sp3 },
  skillItemDivider: { borderTopWidth: 1, borderTopColor: colors.borderSubtle },
  skillIcon: { width: 32, height: 32, borderRadius: radius.pill, backgroundColor: colors.brandTint, alignItems: 'center', justifyContent: 'center' },
  skillItemTitle: { fontFamily: typography.fontSemibold, fontSize: typography.body.fontSize, lineHeight: typography.body.lineHeight, color: colors.textTitle },
})

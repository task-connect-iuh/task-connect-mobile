import { useCallback, useEffect, useRef, useState } from 'react'
import type { ReactNode } from 'react'
import { ActivityIndicator, BackHandler, Image, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native'
import { Pressable } from '../../../components/Pressable'
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context'
import type { NativeStackNavigationProp } from '@react-navigation/native-stack'
import { Feather } from '@expo/vector-icons'
import * as ImagePicker from 'expo-image-picker'
import * as Location from 'expo-location'
import { reverseGeocodeApi } from '../../../api/map'
import type { ResolvedAddress } from '../../../api/map'
import { createTask, createTaskImageUploadUrl } from '../../../api/poster'
import { getSystemParameters } from '../../../api/systemParameters'
import { analyzeTaskImage, suggestTaskPrice } from '../../../api/tasks'
import type { ClarifyingQuestionResponse, SuppliesStatus } from '../../../api/tasks'
import { addSavedAddress, deleteSavedAddress, getMyProfile, getMySavedAddresses, listServiceCategories } from '../../../api/users'
import type { LocationType, SavedAddressResponse, ServiceCategoryResponse } from '../../../api/users'
import { ApiError } from '../../../api/client'
import { AddressAutocomplete } from '../../../components/AddressAutocomplete'
import { toast } from '../../../stores/toastStore'
import { Alert } from '../../../components/Alert'
import { BottomSheet } from '../../../components/BottomSheet'
import { Button } from '../../../components/Button'
import { Chip } from '../../../components/Chip'
import { DateField, formatDateWithWeekday } from '../../../components/DateField'
import { Field } from '../../../components/Field'
import { KeyboardSafeView } from '../../../components/KeyboardSafeView'
import { QuickAmountChips } from '../../../components/QuickAmountChips'
import { SheetSelect } from '../../../components/SheetSelect'
import { StickyActionBar } from '../../../components/StickyActionBar'
import { TextField } from '../../../components/TextField'
import { TimeSelect } from '../../../components/TimeSelect'
import { VietmapPicker } from '../../../components/VietmapPicker'
import { borderWidth, colors, radius, spacing, typography } from '../../../theme/tokens'
import { LOCATION_TYPE_LABELS, LOCATION_TYPE_OPTIONS } from '../../../utils/locationType'
import { uploadFileToPresignedUrl } from '../../../utils/s3Upload'
import {
  BUDGET_MAX_THOUSAND, BUDGET_MIN_THOUSAND, BUDGET_RANGE_MESSAGE, buildScheduledAtIso,
  todayDateString,
} from '../../../utils/taskForm'
import { formatLead, isUrgentSchedule, scheduleLeadError, URGENT_SCHEDULE_NOTE, useTaskTimingParams } from '../../../utils/taskTiming'
import { CATEGORY_ICON_BY_NAME, formatVnd } from '../taskStatus'
import { ClarifyAssistantSheet } from '../components/ClarifyAssistantSheet'

type Props = {
  navigation: NativeStackNavigationProp<any>
  route: { params?: { categoryId?: string, title?: string } }
}

type IconName = keyof typeof Feather.glyphMap

const MAX_IMAGES = 5
const ALLOWED_IMAGE_TYPES = ['image/jpeg', 'image/png', 'image/webp']
// Toi da 5 dia chi luu moi tai khoan - khop MAX_SAVED_ADDRESSES_PER_ACCOUNT ben BE (SavedAddressService).
const MAX_SAVED_ADDRESSES = 5
// So Tasker uoc tinh khong con o nhap (giong web) - luon gui 1, chi de hien thi, khong co nghia he thong (OQ-08).
const DEFAULT_ESTIMATED_WORKERS_NEEDED = 1
const SUPPLIES_OPTIONS: { value: SuppliesStatus, label: string, icon: IconName }[] = [
  { value: 'FULL', label: 'Tôi đã có sẵn vật tư', icon: 'package' },
  { value: 'PARTIAL', label: 'Có một phần, cần mang thêm', icon: 'plus-square' },
  { value: 'UNKNOWN', label: 'Chưa rõ, cần Tasker tư vấn', icon: 'help-circle' },
]

// 4 buoc cua form: chia theo cau hoi Poster can tra loi, moi buoc vua khoang 1 man dien thoai.
const STEPS = [
  { short: 'Công việc', title: 'Bạn cần sửa gì?', hint: 'Chọn nhóm dịch vụ và mô tả vấn đề để Tasker hiểu đúng việc.' },
  { short: 'Nơi làm việc', title: 'Làm việc ở đâu?', hint: 'Điền sẵn từ hồ sơ của bạn. Sửa ở đây chỉ áp dụng cho việc này.' },
  { short: 'Thời gian và chi phí', title: 'Khi nào và bao nhiêu?', hint: 'Thời gian và ngân sách không bắt buộc. Tình trạng vật tư giúp Tasker chuẩn bị đúng.' },
  { short: 'Xem lại', title: 'Xem lại trước khi đăng', hint: 'Việc đăng xong hiển thị cho Tasker, Tasker phù hợp sẽ ứng tuyển.' },
]
const LAST_STEP = STEPS.length - 1
// Moi truong (ca truong BE tra ve trong details) thuoc buoc nao - de nhay dung buoc khi co loi.
const FIELD_STEP: Record<string, number> = {
  categoryId: 0, title: 0, description: 0, images: 0,
  addressText: 1, lat: 1, lng: 1, locationType: 1, arrivalNotes: 1,
  scheduledAt: 2, budgetAmount: 2, suppliesStatus: 2, suppliesNote: 2,
}

interface PendingImage {
  // Khoa duy nhat tren client de xoa/render - khong lien quan id tren BE.
  localId: string
  uri: string
  publicUrl: string | null
  uploading: boolean
  error?: string
}

/** Suy ra content-type tu mimeType cua expo-image-picker, fallback theo duoi file khi thieu. */
function guessContentType(uri: string, mimeType?: string | null): string | null {
  if (mimeType) return mimeType
  const ext = uri.split('.').pop()?.toLowerCase()
  if (ext === 'jpg' || ext === 'jpeg') return 'image/jpeg'
  if (ext === 'png') return 'image/png'
  if (ext === 'webp') return 'image/webp'
  return null
}

/** Tim buoc som nhat dang co loi; loi khong thuoc buoc nao thi o lai buoc Xem lai. */
function firstErrorStep(errs: Record<string, string>): number {
  const steps = Object.entries(errs).filter(([, msg]) => !!msg).map(([key]) => FIELD_STEP[key] ?? LAST_STEP)
  return steps.length > 0 ? Math.min(...steps) : LAST_STEP
}

/** Mot khoi trong buoc Xem lai: tieu de + nut Sua dua Poster ve dung buoc, noi dung nam duoi. */
function ReviewSection({ title, onEdit, children }: { title: string, onEdit: () => void, children: ReactNode }) {
  return (
    <View style={styles.reviewSection}>
      <View style={styles.reviewHead}>
        <Text style={styles.reviewTitle}>{title}</Text>
        <Pressable onPress={onEdit} hitSlop={12} accessibilityRole="button" accessibilityLabel={`Sửa ${title}`} style={({ pressed }) => [styles.reviewEdit, pressed && styles.reviewEditPressed]}>
          <Feather name="edit-2" size={13} color={colors.textLink} />
          <Text style={styles.reviewEditText}>Sửa</Text>
        </Pressable>
      </View>
      {children}
    </View>
  )
}

/** Mot dong thong tin icon + chu trong buoc Xem lai. */
function ReviewRow({ icon, text, money, lines }: { icon: IconName, text: string, money?: boolean, lines?: number }) {
  return (
    <View style={styles.reviewRow}>
      <Feather name={icon} size={16} color={colors.textMuted} style={styles.reviewRowIcon} />
      <Text style={[styles.reviewRowText, money && styles.reviewRowMoney]} numberOfLines={lines}>{text}</Text>
    </View>
  )
}

/**
 * Man "Dang viec" (UC06) cua Poster - port tu task-connect-fe/src/pages/PostTaskPage.tsx. Phan AI
 * (dien tu dong tu anh, goi y gia, cau hoi lam ro) da duoc them lai 2026-11-24, huy quyet dinh
 * 2026-10-28 ve bo AI khoi man nay (xem docs/PROGRESS-MOBILE.md) - KHONG gom goi y Tasker sau khi
 * dang (nam ngoai pham vi man nay, thuoc UC09). Bo cuc 4 buoc kieu app di dong (Cong viec, Noi lam viec, Thoi gian va chi phi, Xem lai) thay cho form dai 1 trang;
 * ca 4 buoc cung mount (buoc khac an bang display none) de khong mat state cua AddressAutocomplete khi chuyen buoc.
 * Dia diem la truong RIENG cua Task (dien san tu ho so luc mo man, sua duoc, khong dong bo nguoc); chon dia chi
 * tu goi y autocomplete / ban do / vi tri hien tai / dia chi da luu. Ngan sach (don vi nghin dong) va thoi gian
 * tuy chon; tinh trang vat tu bat buoc chon, khong co mac dinh. Nut Dang viec o buoc cuoi, bi chan
 * den khi Poster tick "hieu cach tien tam giu hoat dong" va da xac minh so dien thoai.
 */
export function PosterPostTaskScreen({ navigation, route }: Props) {
  const { minLeadMinutes, urgentWindowHours } = useTaskTimingParams()
  const insets = useSafeAreaInsets()
  const scrollRef = useRef<ScrollView>(null)
  const [step, setStep] = useState(0)
  const [budgetFocused, setBudgetFocused] = useState(false)
  const [confirmExit, setConfirmExit] = useState(false)

  const [categories, setCategories] = useState<ServiceCategoryResponse[] | null>(null)
  const [loadError, setLoadError] = useState('')

  // Dien san tieu de khi Poster go o "Ban can sua gi hom nay?" o Tong quan.
  const [title, setTitle] = useState(route.params?.title ?? '')
  const [description, setDescription] = useState('')
  // Chon san nhom dich vu khi mo tu luoi dich vu o Tong quan (Poster van doi duoc).
  const [categoryId, setCategoryId] = useState(route.params?.categoryId ?? '')
  const [addressText, setAddressText] = useState('')
  // null = chua chon vi tri nao (toa do 0 van hop le tren xich dao/kinh tuyen goc).
  const [locationLat, setLocationLat] = useState<number | null>(null)
  const [locationLng, setLocationLng] = useState<number | null>(null)
  const [geocoding, setGeocoding] = useState(false)
  const [geocodeError, setGeocodeError] = useState('')
  const [showMapPicker, setShowMapPicker] = useState(false)
  const [locationType, setLocationType] = useState<LocationType | ''>('')
  const [arrivalNotes, setArrivalNotes] = useState('')
  const [suppliesStatus, setSuppliesStatus] = useState<SuppliesStatus | ''>('')
  const [suppliesNote, setSuppliesNote] = useState('')

  const [savedAddresses, setSavedAddresses] = useState<SavedAddressResponse[]>([])
  const [selectedSavedId, setSelectedSavedId] = useState<string | null>(null)
  const [showSaveForm, setShowSaveForm] = useState(false)
  const [newAddressLabel, setNewAddressLabel] = useState('')
  const [savingAddress, setSavingAddress] = useState(false)
  const [savedAddressError, setSavedAddressError] = useState('')

  // Don vi NGHIN dong ("50" = 50.000 d), nhan 1000 truoc khi gui; rong = thoa thuan.
  const [budget, setBudget] = useState('')
  const [scheduledDate, setScheduledDate] = useState('')
  const [scheduledTime, setScheduledTime] = useState('09:00')
  const [images, setImages] = useState<PendingImage[]>([])
  // Dang goi POST /tasks/analyze-image cho anh dau tien da tai xong - chan bam lai nut trong luc
  // cho, khong lien quan uploadingCount (tai anh len S3 va phan tich anh la 2 buoc doc lap).
  const [analyzingImage, setAnalyzingImage] = useState(false)
  // null = sheet "Hoi them" dang dong. Mo tu dong khi goi y tu anh co cau hoi lam ro kem theo.
  const [clarifyQuestions, setClarifyQuestions] = useState<ClarifyingQuestionResponse[] | null>(null)
  const [understandsEscrow, setUnderstandsEscrow] = useState(false)
  const [platformFeeRate, setPlatformFeeRate] = useState<number | null>(null)

  const [errors, setErrors] = useState<Record<string, string>>({})
  const [busy, setBusy] = useState(false)
  // null = chua biet; profile.phone chi khac null khi da xac minh qua Firebase (xem DECISIONS-LOG #33).
  const [phoneVerified, setPhoneVerified] = useState<boolean | null>(null)

  const uploadingCount = images.filter((i) => i.uploading).length

  useEffect(() => {
    listServiceCategories().then(setCategories)
      .catch((e) => setLoadError(e instanceof ApiError ? e.message : 'Không tải được danh sách nhóm dịch vụ.'))
    getMySavedAddresses().then(setSavedAddresses).catch(() => {})
    getSystemParameters().then((p) => setPlatformFeeRate(p.platformFeeRate)).catch(() => {})
    // Dien san dia diem tu ho so 1 lan luc mo man (khong dong bo 2 chieu), Poster van sua rieng cho tin nay.
    getMyProfile()
      .then((profile) => {
        if (profile.addressText && profile.locationLat != null && profile.locationLng != null) {
          setAddressText(profile.addressText)
          setLocationLat(profile.locationLat)
          setLocationLng(profile.locationLng)
        }
        if (profile.locationType) setLocationType(profile.locationType)
        if (profile.arrivalNotes) setArrivalNotes(profile.arrivalNotes)
        setPhoneVerified(!!profile.phone)
      })
      .catch(() => setPhoneVerified(false))
  }, [])

  // Co noi dung Poster da tu nhap chua. Khong tinh dia diem dien san tu ho so va gia tri mang sang tu Tong quan.
  const hasDraft = !!title.trim() && title !== (route.params?.title ?? '')
    || !!description.trim()
    || categoryId !== (route.params?.categoryId ?? '')
    || images.length > 0
    || !!budget
    || !!scheduledDate
    || !!suppliesStatus
    || !!suppliesNote.trim()
    || step > 0

  /** Thoat man Dang viec: da co noi dung thi hoi lai truoc de khong mat du lieu, chua co gi thi thoat luon. */
  const requestExit = useCallback(() => {
    if (hasDraft) setConfirmExit(true)
    else navigation.goBack()
  }, [hasDraft, navigation])

  // Nut Back cua Android lui 1 buoc; o buoc dau thi di qua cung luong thoat voi nut X.
  useEffect(() => {
    const sub = BackHandler.addEventListener('hardwareBackPress', () => {
      if (step === 0) requestExit()
      else setStep(step - 1)
      return true
    })
    return () => sub.remove()
  }, [step, requestExit])

  // Moi lan doi buoc thi dua ve dau trang, tranh dung giua noi dung cua buoc moi.
  useEffect(() => {
    scrollRef.current?.scrollTo({ y: 0, animated: false })
  }, [step])

  /** Xoa loi cua 1 truong khi Poster bat dau sua truong do. */
  const clearError = (key: string) => setErrors((prev) => (prev[key] ? { ...prev, [key]: '' } : prev))

  /** Ap dung 1 goi y chon tu autocomplete - da co du dia chi va toa do tu server. */
  const applySuggestion = useCallback((s: ResolvedAddress) => {
    setGeocodeError('')
    setLocationLat(s.lat)
    setLocationLng(s.lng)
    setAddressText(s.addressText)
    setSelectedSavedId(null)
    setErrors((prev) => ({ ...prev, addressText: '' }))
  }, [])

  /** AddressAutocomplete bao dia chi dang o trang thai khong hop le (chua chon goi y) - chan Dang viec. */
  const handleAddressValidity = useCallback((invalid: boolean) => {
    setErrors((prev) => ({ ...prev, addressText: invalid ? 'Chưa chọn địa chỉ hợp lệ từ gợi ý hoặc bản đồ.' : '' }))
  }, [])

  /** Luu vi tri (tu ban do / GPS) CHI SAU KHI reverse geocode xac nhan la dia chi that trong pham vi ho tro. */
  const applyPickedLocation = useCallback(async (lat: number, lng: number) => {
    setGeocodeError('')
    setGeocoding(true)
    try {
      const result = await reverseGeocodeApi(lat, lng)
      if (!result.supported || !result.addressText) {
        setGeocodeError('Vị trí này nằm ngoài phạm vi hỗ trợ hoặc không có địa chỉ hợp lệ. Toạ độ chưa được lưu, hãy chọn vị trí khác.')
        return
      }
      setLocationLat(lat)
      setLocationLng(lng)
      setAddressText(result.addressText)
      setSelectedSavedId(null)
      setErrors((prev) => ({ ...prev, addressText: '' }))
    } catch {
      setGeocodeError('Không xác minh được địa chỉ do lỗi mạng. Toạ độ chưa được lưu, thử lại.')
    } finally {
      setGeocoding(false)
    }
  }, [])

  /** Lay GPS hien tai roi suy ra dia chi qua reverse-geocode. */
  const handleUseCurrentLocation = useCallback(async () => {
    setGeocodeError('')
    const permission = await Location.requestForegroundPermissionsAsync()
    if (!permission.granted) {
      setGeocodeError('Cần cấp quyền truy cập vị trí để dùng tính năng này.')
      return
    }
    try {
      const position = await Location.getCurrentPositionAsync({})
      await applyPickedLocation(position.coords.latitude, position.coords.longitude)
    } catch {
      setGeocodeError('Không lấy được vị trí hiện tại. Kiểm tra mạng/GPS rồi thử lại, hoặc chọn từ gợi ý.')
    }
  }, [applyPickedLocation])

  /** Chon 1 dia chi da luu - dien ca dia chi/toa do/loai dia diem/luu y (gan thang vao form, ke ca gia tri rong). */
  const applySavedAddress = (a: SavedAddressResponse) => {
    setGeocodeError('')
    setAddressText(a.addressText)
    setLocationLat(a.lat)
    setLocationLng(a.lng)
    setLocationType(a.locationType ?? '')
    setArrivalNotes(a.arrivalNotes ?? '')
    setSelectedSavedId(a.id)
    setErrors((prev) => ({ ...prev, addressText: '' }))
  }

  /** Xoa mot dia chi da luu. */
  const handleDeleteSaved = async (id: string) => {
    try {
      await deleteSavedAddress(id)
      setSavedAddresses((prev) => prev.filter((a) => a.id !== id))
      setSelectedSavedId((prev) => (prev === id ? null : prev))
    } catch (e) {
      setSavedAddressError(e instanceof ApiError ? e.message : 'Không xoá được địa chỉ.')
    }
  }

  /** Luu dia chi dang dien thanh dia chi moi de chon nhanh lan sau. */
  const handleSaveCurrent = async () => {
    if (!newAddressLabel.trim()) {
      setSavedAddressError('Nhập tên gợi nhớ, vd "Nhà", "Công ty".')
      return
    }
    if (locationLat == null || locationLng == null) return
    setSavedAddressError('')
    setSavingAddress(true)
    try {
      const created = await addSavedAddress({
        label: newAddressLabel.trim(),
        addressText: addressText.trim(),
        lat: locationLat,
        lng: locationLng,
        locationType: locationType || undefined,
        arrivalNotes: arrivalNotes.trim() || undefined,
      })
      setSavedAddresses((prev) => [created, ...prev])
      setSelectedSavedId(created.id)
      setShowSaveForm(false)
      setNewAddressLabel('')
    } catch (e) {
      setSavedAddressError(e instanceof ApiError ? e.message : 'Không lưu được địa chỉ.')
    } finally {
      setSavingAddress(false)
    }
  }

  /** Them anh tu thu vien hoac chup bang camera (toi da 5 tam) - moi anh xin presigned URL rieng va tai len S3 ngay. */
  const handlePickImages = async (source: 'camera' | 'library') => {
    const remaining = MAX_IMAGES - images.length
    if (remaining <= 0) return
    const permission = source === 'camera'
      ? await ImagePicker.requestCameraPermissionsAsync()
      : await ImagePicker.requestMediaLibraryPermissionsAsync()
    if (!permission.granted) {
      setErrors((prev) => ({
        ...prev,
        images: source === 'camera' ? 'Cần cấp quyền camera để chụp ảnh.' : 'Cần cấp quyền truy cập thư viện ảnh để thêm ảnh.',
      }))
      return
    }
    const result = source === 'camera'
      ? await ImagePicker.launchCameraAsync({ mediaTypes: ['images'], quality: 0.8 })
      : await ImagePicker.launchImageLibraryAsync({
        mediaTypes: ['images'], allowsMultipleSelection: true, selectionLimit: remaining, quality: 0.8,
      })
    if (result.canceled || result.assets.length === 0) return

    const picked = result.assets.slice(0, remaining)
    const invalid = picked.find((a) => {
      const type = guessContentType(a.uri, a.mimeType)
      return !type || !ALLOWED_IMAGE_TYPES.includes(type)
    })
    if (invalid) {
      setErrors((prev) => ({ ...prev, images: 'Chỉ nhận ảnh JPEG, PNG hoặc WEBP.' }))
      return
    }
    setErrors((prev) => ({ ...prev, images: '' }))

    const entries: PendingImage[] = picked.map((a, i) => ({ localId: `${Date.now()}-${i}-${a.uri}`, uri: a.uri, publicUrl: null, uploading: true }))
    setImages((prev) => [...prev, ...entries])

    for (const [i, entry] of entries.entries()) {
      const contentType = guessContentType(picked[i].uri, picked[i].mimeType) as string
      try {
        const { uploadUrl, publicUrl } = await createTaskImageUploadUrl(contentType)
        await uploadFileToPresignedUrl(uploadUrl, entry.uri, contentType)
        setImages((prev) => prev.map((img) => (img.localId === entry.localId ? { ...img, uploading: false, publicUrl } : img)))
      } catch (e) {
        const message = e instanceof ApiError || e instanceof Error ? e.message : 'Tải ảnh lên thất bại.'
        setImages((prev) => prev.map((img) => (img.localId === entry.localId ? { ...img, uploading: false, error: message } : img)))
      }
    }
  }

  /** Bo 1 anh khoi tin dang (file da len S3 chi don gian khong duoc dua vao imageUrls). */
  const handleRemoveImage = (localId: string) => setImages((prev) => prev.filter((i) => i.localId !== localId))

  /**
   * Phan tich anh dau tien da tai len xong de goi y tieu de/mo ta/nhom dich vu, mo sheet "Hoi them"
   * neu AI can lam ro, roi goi y gia dua tren cac truong vua dien - port tu PostTaskPage.tsx
   * (handleAnalyzeImage). Loi/het quota AI chi hien toast, khong chan Poster tu dien tay.
   */
  const handleAnalyzeImage = async () => {
    const readyImage = images.find((img) => img.publicUrl && !img.uploading && !img.error)
    if (!readyImage?.publicUrl) return
    setAnalyzingImage(true)
    try {
      const result = await analyzeTaskImage(readyImage.publicUrl)
      if (!result.available) {
        toast.danger('Không phân tích được ảnh lúc này, bạn tự nhập thông tin nhé.')
        return
      }
      if (result.title) setTitle(result.title)
      if (result.description) setDescription(result.description)
      if (result.suggestedCategoryId) setCategoryId(result.suggestedCategoryId)
      toast.success('Đã điền gợi ý từ ảnh — kiểm tra lại trước khi đăng.')

      // Cau hoi lam ro la tin hieu DOC LAP voi suggestedCategoryId - mo sheet bat ke da xac dinh
      // duoc nhom dich vu hay chua, Poster bam "De sau" bat ky luc nao.
      if (result.clarifyingQuestions.length > 0) {
        setClarifyQuestions(result.clarifyingQuestions)
      }

      const priceTitle = result.title ?? title
      const priceDescription = result.description ?? description
      const priceCategoryId = result.suggestedCategoryId ?? categoryId
      if (priceCategoryId && priceTitle && priceDescription) {
        try {
          const priceResult = await suggestTaskPrice(priceCategoryId, priceTitle, priceDescription)
          if (priceResult.available && priceResult.suggestedAmount) {
            setBudget(String(Math.round(priceResult.suggestedAmount / 1000)))
            toast.success(`Đã gợi ý mức giá dựa trên ${priceResult.sampleSize} việc tương tự — bạn có thể sửa lại.`)
          }
        } catch {
          // Goi y gia la tuy chon, bo qua loi.
        }
      }
    } catch (e) {
      toast.danger(e instanceof ApiError ? e.message : 'Không phân tích được ảnh, thử lại sau.')
    } finally {
      setAnalyzingImage(false)
    }
  }

  /** Kiem tra toan bo truong cua form, tra ve map loi (rong = hop le). */
  const validateFields = () => {
    // Giu loi addressText do AddressAutocomplete bao - khong ghi de mat trang thai "chua chon goi y".
    const next: Record<string, string> = { addressText: errors.addressText }
    if (!title.trim()) next.title = 'Nhập tiêu đề công việc.'
    if (!description.trim()) next.description = 'Mô tả công việc cần làm.'
    if (!categoryId) next.categoryId = 'Chọn nhóm dịch vụ.'
    if (!suppliesStatus) next.suppliesStatus = 'Chọn tình trạng vật tư.'
    if (!next.addressText && !addressText.trim()) next.addressText = 'Chọn địa chỉ cần thực hiện công việc.'
    if (!next.addressText && (locationLat == null || locationLng == null)) {
      next.addressText = 'Chưa xác định được toạ độ — chọn từ gợi ý hoặc chọn vị trí trên bản đồ.'
    }
    // Gio hen phai cach hien tai it nhat minLeadMinutes (2026-11-13, khop BE TaskScheduleGuard), thay rang buoc cu "phai tu ngay mai".
    const leadError = scheduleLeadError(scheduledDate, scheduledTime, minLeadMinutes)
    if (leadError) next.scheduledAt = leadError
    if (budget.trim()) {
      const n = Number(budget)
      if (Number.isNaN(n) || n < BUDGET_MIN_THOUSAND || n > BUDGET_MAX_THOUSAND) next.budgetAmount = BUDGET_RANGE_MESSAGE
    }
    return next
  }

  /** Kiem tra rieng cac truong cua buoc hien tai; hop le moi sang buoc ke tiep. */
  const handleNext = () => {
    const stepErrors = Object.fromEntries(Object.entries(validateFields()).filter(([key]) => FIELD_STEP[key] === step))
    setErrors((prev) => ({
      ...Object.fromEntries(Object.entries(prev).filter(([key]) => FIELD_STEP[key] !== step)),
      ...stepErrors,
    }))
    if (Object.values(stepErrors).some(Boolean)) {
      scrollRef.current?.scrollTo({ y: 0, animated: true })
      return
    }
    setStep(step + 1)
  }

  /** Kiem tra form, gui createTask, thanh cong thi chuyen sang man chi tiet viec vua dang. */
  const handleSubmit = async () => {
    const next = validateFields()
    setErrors(next)
    if (Object.values(next).some(Boolean)) {
      toast.danger('Vui lòng điền đầy đủ thông tin bắt buộc.')
      setStep(firstErrorStep(next))
      return
    }

    setBusy(true)
    try {
      const created = await createTask({
        categoryId,
        title: title.trim(),
        description: description.trim(),
        addressText: addressText.trim(),
        lat: locationLat as number,
        lng: locationLng as number,
        locationType: locationType || undefined,
        arrivalNotes: arrivalNotes.trim() || undefined,
        suppliesStatus: suppliesStatus as SuppliesStatus,
        suppliesNote: suppliesStatus !== 'UNKNOWN' ? (suppliesNote.trim() || undefined) : undefined,
        budgetAmount: budget.trim() ? Number(budget) * 1000 : undefined,
        scheduledAt: buildScheduledAtIso(scheduledDate, scheduledTime),
        estimatedWorkersNeeded: DEFAULT_ESTIMATED_WORKERS_NEEDED,
        imageUrls: images.map((i) => i.publicUrl).filter((u): u is string => !!u),
      })
      toast.success('Đăng việc thành công.')
      navigation.replace('PosterTaskDetail', { taskId: created.id })
    } catch (e) {
      const fieldErrors = e instanceof ApiError && e.details && typeof e.details === 'object' ? e.details as Record<string, string> : null
      if (fieldErrors && Object.keys(fieldErrors).length > 0) {
        setErrors((prev) => ({ ...prev, ...fieldErrors }))
        // Loi tung truong nam o buoc khac: dua Poster ve dung cho, kem dong bao chung de khong bi hut hang.
        toast.danger('Một số thông tin chưa hợp lệ, bạn kiểm tra lại mục được đánh dấu.')
        setStep(firstErrorStep(fieldErrors))
      } else {
        toast.danger(e instanceof ApiError ? e.message : 'Không đăng được việc. Kiểm tra mạng rồi thử lại.')
      }
    } finally {
      setBusy(false)
    }
  }

  const budgetNumber = budget.trim() ? Number(budget) * 1000 : 0
  const feeAmount = platformFeeRate != null ? Math.round(budgetNumber * platformFeeRate) : null
  const canSubmit = !busy && uploadingCount === 0 && understandsEscrow && phoneVerified === true

  const selectedCategory = categories?.find((c) => c.id === categoryId)
  const selectedDateLabel = scheduledDate ? formatDateWithWeekday(scheduledDate) : ''
  const selectedSupplies = SUPPLIES_OPTIONS.find((o) => o.value === suppliesStatus)
  const uploadedCount = images.filter((i) => i.publicUrl).length

  const moneyCard = budgetNumber > 0 ? (
    <View style={styles.moneyCard}>
      <Text style={styles.moneyCardLabel}>Sẽ lưu trên hệ thống khi bạn chọn Tasker</Text>
      <Text style={styles.moneyCardValue}>{formatVnd(budgetNumber)}</Text>
      {feeAmount != null ? (
        <>
          <View style={styles.moneyLine}><Text style={styles.moneyLineLabel}>{`Phí nền tảng (${Math.round((platformFeeRate ?? 0) * 100)}%)`}</Text><Text style={styles.moneyLineValue}>{formatVnd(feeAmount)}</Text></View>
          <View style={styles.moneyLine}><Text style={styles.moneyLineLabel}>Tasker nhận được</Text><Text style={styles.moneyLineValueStrong}>{formatVnd(budgetNumber - feeAmount)}</Text></View>
        </>
      ) : null}
      <Text style={styles.hint}>Không có phí đăng việc. Nếu bạn huỷ trước khi Tasker bắt đầu, tiền hoàn về nguyên vẹn.</Text>
    </View>
  ) : null

  return (
    <SafeAreaView style={styles.container} edges={['left', 'right']}>
      <View style={[styles.header, { paddingTop: insets.top + spacing.sp3 }]}>
        <View style={styles.headerRow}>
          <Pressable
            onPress={() => (step > 0 ? setStep(step - 1) : requestExit())}
            hitSlop={12}
            style={({ pressed }) => [styles.backBtn, pressed && styles.backBtnPressed]}
            accessibilityRole="button"
            accessibilityLabel={step > 0 ? 'Quay lại bước trước' : 'Quay lại'}
          >
            <Feather name="arrow-left" size={20} color={colors.onDeep} />
          </Pressable>
          <View style={styles.flex1}>
            <Text style={styles.headerTitle}>Đăng việc</Text>
            <Text style={styles.headerStep} numberOfLines={1}>{`Bước ${step + 1}/${STEPS.length} · ${STEPS[step].short}`}</Text>
          </View>
          <Pressable
            onPress={requestExit}
            disabled={busy}
            hitSlop={12}
            style={({ pressed }) => [styles.backBtn, pressed && styles.backBtnPressed]}
            accessibilityRole="button"
            accessibilityLabel="Thoát đăng việc"
          >
            <Feather name="x" size={20} color={colors.onDeep} />
          </Pressable>
        </View>
        <View style={styles.progressRow} accessibilityRole="progressbar" accessibilityValue={{ min: 1, max: STEPS.length, now: step + 1 }}>
          {STEPS.map((s, i) => <View key={s.short} style={[styles.progressSegment, i <= step && styles.progressSegmentOn]} />)}
        </View>
      </View>

      <KeyboardSafeView>
        <ScrollView ref={scrollRef} contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled" automaticallyAdjustKeyboardInsets>
          <View style={styles.stepHead}>
            <Text style={styles.stepTitle}>{STEPS[step].title}</Text>
            <Text style={styles.stepHint}>{STEPS[step].hint}</Text>
          </View>

          {phoneVerified === false && (step === 0 || step === LAST_STEP) ? (
            <Alert
              tone="warning"
              title="Cần xác minh số điện thoại"
              footer={<Button variant="secondary" onPress={() => navigation.navigate('PosterTabs', { screen: 'Profile' })}>Đến Hồ sơ để xác minh</Button>}
            >
              Bạn cần xác minh số điện thoại trước khi đăng việc, để Tasker liên lạc được với bạn.
            </Alert>
          ) : null}
          {loadError ? <Alert tone="danger" title="Không tải được dữ liệu">{loadError}</Alert> : null}

          {/* Buoc 1: Cong viec */}
          <View style={[styles.stepBody, step !== 0 && styles.hidden]}>
            <Field label="Nhóm dịch vụ" required error={errors.categoryId}>
              {/* O chon mo tam lua chon (icon tung nhom), gon 1 dong de Tieu de va Mo ta len som hon. */}
              <SheetSelect
                variant="field"
                title="Nhóm dịch vụ"
                placeholder={categories ? 'Chọn nhóm dịch vụ' : 'Đang tải…'}
                value={categoryId}
                onChange={(v) => { setCategoryId(v); clearError('categoryId') }}
                disabled={busy || !categories}
                error={!!errors.categoryId}
                options={(categories ?? []).map((c) => ({ value: c.id, label: c.name, icon: (CATEGORY_ICON_BY_NAME[c.name] ?? 'tool') as IconName }))}
              />
            </Field>

            <TextField
              label="Tiêu đề *"
              placeholder="Vd: Sửa vòi nước bị rỉ trong bếp"
              value={title}
              onChangeText={(v) => { setTitle(v); clearError('title') }}
              maxLength={150}
              editable={!busy}
              error={errors.title}
            />
            <TextField
              label="Mô tả chi tiết *"
              placeholder="Vd: Vòi rửa trong bếp rỉ nước ở chân vòi từ hôm qua, đã khoá van tổng."
              value={description}
              onChangeText={(v) => { setDescription(v); clearError('description') }}
              multiline
              numberOfLines={4}
              editable={!busy}
              error={errors.description}
              style={styles.multiline}
            />

            <Field label={`Ảnh minh hoạ · ${images.length}/${MAX_IMAGES}`} hint="Không bắt buộc" error={errors.images}>
              {/* Anh da chon (cuon ngang) nam tren, 2 nut them anh nam duoi thanh 1 hang rieng. */}
              {images.length > 0 ? (
                <ScrollView horizontal showsHorizontalScrollIndicator={false} keyboardShouldPersistTaps="handled" contentContainerStyle={styles.photoStrip}>
                  {images.map((img) => (
                    <View key={img.localId} style={styles.thumbWrap}>
                      <Image source={{ uri: img.uri }} style={[styles.thumb, img.uploading && styles.thumbUploading, !!img.error && styles.thumbError]} />
                      {img.uploading ? <ActivityIndicator style={styles.thumbSpinner} color={colors.brand} /> : null}
                      <Pressable onPress={() => handleRemoveImage(img.localId)} disabled={busy} hitSlop={8} style={styles.thumbRemove} accessibilityRole="button" accessibilityLabel="Bỏ ảnh này">
                        <Feather name="x" size={14} color={colors.textTitle} />
                      </Pressable>
                      {img.error ? <Text style={styles.thumbErrorText} numberOfLines={4}>{img.error} Ảnh này sẽ không được đăng kèm.</Text> : null}
                    </View>
                  ))}
                </ScrollView>
              ) : null}
              {images.length < MAX_IMAGES ? (
                <View style={styles.photoActions}>
                  <Pressable onPress={() => void handlePickImages('camera')} disabled={busy} accessibilityRole="button" accessibilityLabel="Chụp ảnh bằng camera" style={({ pressed }) => [styles.photoAdd, pressed && styles.photoAddPressed]}>
                    <Feather name="camera" size={20} color={colors.brandStrong} />
                    <Text style={styles.photoAddText}>Chụp ảnh</Text>
                  </Pressable>
                  <Pressable onPress={() => void handlePickImages('library')} disabled={busy} accessibilityRole="button" accessibilityLabel="Chọn ảnh từ thư viện" style={({ pressed }) => [styles.photoAdd, pressed && styles.photoAddPressed]}>
                    <Feather name="image" size={20} color={colors.brandStrong} />
                    <Text style={styles.photoAddText}>Thư viện</Text>
                  </Pressable>
                </View>
              ) : null}
            </Field>

            <View style={styles.aiRow}>
              <Button
                variant="secondary"
                icon={<Feather name="zap" size={16} color={colors.brand} />}
                loading={analyzingImage}
                disabled={busy || analyzingImage || !images.some((img) => img.publicUrl && !img.uploading && !img.error)}
                onPress={() => void handleAnalyzeImage()}
              >
                Điền tự động từ ảnh (AI)
              </Button>
              {!images.some((img) => img.publicUrl && !img.uploading && !img.error) && !analyzingImage ? (
                <Text style={styles.hint}>Thêm ảnh để dùng gợi ý AI.</Text>
              ) : null}
            </View>
          </View>

          {/* Buoc 2: Noi lam viec */}
          <View style={[styles.stepBody, step !== 1 && styles.hidden]}>
            {savedAddresses.length > 0 ? (
              <Field label="Địa chỉ đã lưu">
                <ScrollView horizontal showsHorizontalScrollIndicator={false} keyboardShouldPersistTaps="handled" contentContainerStyle={styles.savedRow}>
                  {savedAddresses.map((a) => (
                    <View key={a.id} style={styles.savedChipRow}>
                      <Chip selected={selectedSavedId === a.id} onPress={() => applySavedAddress(a)}>{a.label}</Chip>
                      <Pressable onPress={() => void handleDeleteSaved(a.id)} hitSlop={8} accessibilityRole="button" accessibilityLabel={`Xoá địa chỉ ${a.label}`}>
                        <Feather name="x-circle" size={18} color={colors.textMuted} />
                      </Pressable>
                    </View>
                  ))}
                </ScrollView>
              </Field>
            ) : null}

            <AddressAutocomplete
              label="Địa điểm *"
              value={addressText}
              onSelectSuggestion={applySuggestion}
              onValidityChange={handleAddressValidity}
              disabled={busy}
              error={errors.addressText}
            />
            <View style={styles.locateRow}>
              <Pressable onPress={() => void handleUseCurrentLocation()} disabled={busy || geocoding} accessibilityRole="button" style={({ pressed }) => [styles.locateBtn, pressed && styles.locateBtnPressed, (busy || geocoding) && styles.locateBtnDisabled]}>
                <Feather name="crosshair" size={18} color={colors.brandStrong} />
                <Text style={styles.locateText}>Vị trí hiện tại</Text>
              </Pressable>
              <Pressable onPress={() => setShowMapPicker(true)} disabled={busy || geocoding} accessibilityRole="button" style={({ pressed }) => [styles.locateBtn, pressed && styles.locateBtnPressed, (busy || geocoding) && styles.locateBtnDisabled]}>
                <Feather name="map" size={18} color={colors.brandStrong} />
                <Text style={styles.locateText}>Chọn trên bản đồ</Text>
              </Pressable>
            </View>
            {geocoding ? <Text style={styles.hint}>Đang tra địa chỉ từ toạ độ…</Text> : null}
            {geocodeError ? <Text style={styles.errorText}>{geocodeError}</Text> : null}

            <Field label="Loại địa điểm" hint="Không bắt buộc">
              <View style={styles.chipWrap}>
                {LOCATION_TYPE_OPTIONS.map((o) => (
                  // Bam lai loai dang chon de bo chon (truong khong bat buoc).
                  <Chip key={o.value} selected={locationType === o.value} disabled={busy} onPress={() => setLocationType(locationType === o.value ? '' : o.value)}>{o.label}</Chip>
                ))}
              </View>
            </Field>
            <TextField label="Lưu ý khi tới nơi" placeholder="Vd: Gửi xe ở hầm, gọi trước khi lên" value={arrivalNotes} onChangeText={(v) => { setArrivalNotes(v); clearError('arrivalNotes') }} maxLength={500} editable={!busy} error={errors.arrivalNotes} />

            {!showSaveForm && !selectedSavedId && addressText.trim() && locationLat != null && savedAddresses.length < MAX_SAVED_ADDRESSES ? (
              <Pressable onPress={() => setShowSaveForm(true)} accessibilityRole="button" hitSlop={8} style={({ pressed }) => [styles.linkRow, pressed && styles.linkRowPressed]}>
                <Feather name="bookmark" size={16} color={colors.textLink} />
                <Text style={styles.linkText}>Lưu địa chỉ này để dùng lại</Text>
              </Pressable>
            ) : null}
            {showSaveForm ? (
              <View style={styles.saveForm}>
                <TextField label="Tên gợi nhớ" placeholder="Vd Nhà, Công ty" value={newAddressLabel} onChangeText={setNewAddressLabel} maxLength={100} editable={!savingAddress} error={savedAddressError || undefined} />
                <View style={styles.rowButtons}>
                  <View style={styles.flex1}><Button variant="ghost" onPress={() => { setShowSaveForm(false); setNewAddressLabel(''); setSavedAddressError('') }} disabled={savingAddress}>Huỷ</Button></View>
                  <View style={styles.flex1}><Button onPress={() => void handleSaveCurrent()} loading={savingAddress}>Lưu</Button></View>
                </View>
              </View>
            ) : null}
            {!showSaveForm && savedAddresses.length >= MAX_SAVED_ADDRESSES ? (
              <Text style={styles.hint}>{`Đã lưu tối đa ${MAX_SAVED_ADDRESSES} địa chỉ. Xoá bớt địa chỉ cũ để lưu địa chỉ mới.`}</Text>
            ) : null}
            {!showSaveForm && savedAddressError ? <Text style={styles.errorText}>{savedAddressError}</Text> : null}
          </View>

          {/* Buoc 3: Thoi gian va chi phi */}
          <View style={[styles.stepBody, step !== 2 && styles.hidden]}>
            <DateField
              label="Ngày mong muốn"
              // Gio hen = gio Tasker CO MAT tai noi lam viec (quyet dinh nguoi dung 2026-11-04), dong bo voi PostTaskPage.tsx.
              hint={`Không bắt buộc · giờ Tasker có mặt tại nơi làm việc · cách hiện tại ít nhất ${formatLead(minLeadMinutes)}`}
              placeholder="Chưa chọn"
              value={scheduledDate}
              onChange={(v) => { setScheduledDate(v); clearError('scheduledAt') }}
              min={todayDateString()}
              clearable
              editable={!busy}
              error={errors.scheduledAt}
            />

            {scheduledDate ? (
              <View style={styles.timeRow}>
                <Text style={[styles.timeLabel, styles.flex1]}>Giờ mong muốn</Text>
                <TimeSelect value={scheduledTime} onChange={setScheduledTime} disabled={busy} />
              </View>
            ) : null}
            {/* Bao truoc viec gap (2026-11-15): gio hen da chon thuoc khoang gap thi viec se duoc gan nhan + bao Tasker. */}
            {isUrgentSchedule(buildScheduledAtIso(scheduledDate, scheduledTime), urgentWindowHours) ? (
              <Alert tone="info" title="Việc cần làm gấp">{URGENT_SCHEDULE_NOTE}</Alert>
            ) : null}

            <Field label="Ngân sách" hint={`Không bắt buộc, để trống hiển thị "thoả thuận". Đã nhập thì phải trong khoảng 100.000 đ – 50.000.000 đ.`} error={errors.budgetAmount}>
              {/* Poster go phan nghin, ".000 đ" co dinh ngay sau so nen doc duoc so tien that ngay khi go. */}
              <View style={[styles.budgetBox, budgetFocused && styles.budgetBoxFocused, !!errors.budgetAmount && styles.budgetBoxError]}>
                {budget ? (
                  // Nut cong nhanh chi cong them nen can 1 cho de xoa lai tu dau khi lo tay.
                  <Pressable onPress={() => { setBudget(''); clearError('budgetAmount') }} disabled={busy} hitSlop={12} accessibilityRole="button" accessibilityLabel="Xoá ngân sách đã nhập">
                    <Feather name="x-circle" size={20} color={colors.textMuted} />
                  </Pressable>
                ) : null}
                <TextInput
                  style={[styles.budgetInput, !budget && styles.budgetInputEmpty]}
                  value={budget ? Number(budget).toLocaleString('vi-VN') : ''}
                  onChangeText={(v) => { setBudget(v.replace(/\D/g, '')); clearError('budgetAmount') }}
                  onFocus={() => setBudgetFocused(true)}
                  onBlur={() => setBudgetFocused(false)}
                  keyboardType="numeric"
                  placeholder="350"
                  placeholderTextColor={colors.textFaint}
                  editable={!busy}
                  accessibilityLabel="Ngân sách, nhập theo nghìn đồng"
                />
                <Text style={[styles.budgetSuffix, !budget && styles.budgetSuffixEmpty]}>{'.000 đ'}</Text>
              </View>
              <QuickAmountChips value={budget} onChange={(v) => { setBudget(v); clearError('budgetAmount') }} disabled={busy} />
            </Field>
            {moneyCard}

            <Field label="Tình trạng vật tư" required error={errors.suppliesStatus}>
              <View style={styles.radioList} accessibilityRole="radiogroup">
                {SUPPLIES_OPTIONS.map((o) => {
                  const on = suppliesStatus === o.value
                  return (
                    <Pressable
                      key={o.value}
                      onPress={() => { setSuppliesStatus(o.value); clearError('suppliesStatus') }}
                      disabled={busy}
                      accessibilityRole="radio"
                      accessibilityState={{ checked: on }}
                      style={({ pressed }) => [styles.radioRow, on && styles.tileOn, pressed && !on && styles.tilePressed]}
                    >
                      <Feather name={o.icon} size={20} color={on ? colors.brand : colors.textMuted} />
                      <Text style={[styles.radioText, on && styles.tileTextOn]}>{o.label}</Text>
                      <View style={[styles.radioDot, on && styles.radioDotOn]}>{on ? <View style={styles.radioDotInner} /> : null}</View>
                    </Pressable>
                  )
                })}
              </View>
            </Field>
            {suppliesStatus === 'FULL' || suppliesStatus === 'PARTIAL' ? (
              <TextField
                label="Mô tả thêm (không bắt buộc)"
                placeholder="VD: đã có bồn cầu, thiếu gioăng và ống nối"
                value={suppliesNote}
                onChangeText={(v) => { setSuppliesNote(v); clearError('suppliesNote') }}
                multiline
                numberOfLines={3}
                editable={!busy}
                error={errors.suppliesNote}
                style={styles.multiline}
              />
            ) : null}
          </View>

          {/* Buoc 4: Xem lai */}
          <View style={[styles.stepBody, step !== LAST_STEP && styles.hidden]}>
            <View style={styles.reviewCard}>
              <ReviewSection title="Công việc" onEdit={() => setStep(0)}>
                <Text style={styles.reviewHeadline}>{title.trim()}</Text>
                <ReviewRow icon={(selectedCategory ? CATEGORY_ICON_BY_NAME[selectedCategory.name] ?? 'tool' : 'tool') as IconName} text={selectedCategory?.name ?? ''} />
                <ReviewRow icon="align-left" text={description.trim()} lines={3} />
                {images.length > 0 ? <ReviewRow icon="image" text={uploadingCount > 0 ? `Đang tải ${uploadingCount} ảnh…` : `${uploadedCount} ảnh đăng kèm`} /> : null}
              </ReviewSection>
              <View style={styles.reviewDivider} />
              <ReviewSection title="Nơi làm việc" onEdit={() => setStep(1)}>
                <ReviewRow icon="map-pin" text={addressText.trim()} />
                {locationType ? <ReviewRow icon="home" text={LOCATION_TYPE_LABELS[locationType]} /> : null}
                {arrivalNotes.trim() ? <ReviewRow icon="info" text={arrivalNotes.trim()} lines={2} /> : null}
              </ReviewSection>
              <View style={styles.reviewDivider} />
              <ReviewSection title="Thời gian và chi phí" onEdit={() => setStep(2)}>
                <ReviewRow icon="calendar" text={selectedDateLabel ? `${scheduledTime} · ${selectedDateLabel}` : 'Chưa chọn thời gian'} />
                <ReviewRow icon="credit-card" text={budgetNumber > 0 ? formatVnd(budgetNumber) : 'Ngân sách thoả thuận'} money={budgetNumber > 0} />
                {selectedSupplies ? <ReviewRow icon={selectedSupplies.icon} text={selectedSupplies.label} /> : null}
              </ReviewSection>
            </View>

            {moneyCard}

            <Pressable
              style={({ pressed }) => [styles.agreeRow, understandsEscrow && styles.tileOn, pressed && !understandsEscrow && styles.agreePressed]}
              onPress={() => !busy && setUnderstandsEscrow((v) => !v)}
              accessibilityRole="checkbox"
              accessibilityState={{ checked: understandsEscrow }}
            >
              <Feather name={understandsEscrow ? 'check-square' : 'square'} size={22} color={understandsEscrow ? colors.brand : colors.textMuted} />
              <View style={styles.flex1}>
                <Text style={styles.agreeTitle}>Tôi hiểu cách tiền lưu trên hệ thống hoạt động</Text>
                <Text style={styles.hint}>Sau khi bạn chọn Tasker, hai bên thanh toán theo cách bạn đã chọn (tiền mặt trực tiếp hoặc lưu tiền trên hệ thống). Nếu hai bên không thống nhất, hồ sơ chuyển sang khiếu nại.</Text>
              </View>
            </Pressable>

            <Alert tone="info" title="Việc của bạn hiển thị ngay">Công việc đăng xong hiển thị công khai cho Tasker ngay lập tức, không cần chờ duyệt.</Alert>
          </View>
        </ScrollView>

        <StickyActionBar>
          <View style={styles.flex1}>
            {step === LAST_STEP && !understandsEscrow ? <Text style={styles.barHint}>Đánh dấu ô "Tôi hiểu cách tiền lưu trên hệ thống hoạt động" để đăng việc.</Text> : null}
            <View style={styles.rowButtons}>
              {step > 0 ? <View style={styles.barBack}><Button variant="secondary" onPress={() => setStep(step - 1)} disabled={busy}>Quay lại</Button></View> : null}
              <View style={styles.flex1}>
                {step < LAST_STEP
                  ? <Button onPress={handleNext}>Tiếp tục</Button>
                  : <Button onPress={() => void handleSubmit()} loading={busy} disabled={!canSubmit}>{uploadingCount > 0 ? 'Đang tải ảnh…' : 'Đăng việc'}</Button>}
              </View>
            </View>
          </View>
        </StickyActionBar>
      </KeyboardSafeView>

      <VietmapPicker
        visible={showMapPicker}
        initialLat={locationLat}
        initialLng={locationLng}
        onClose={() => setShowMapPicker(false)}
        onConfirm={(lat, lng) => {
          setShowMapPicker(false)
          void applyPickedLocation(lat, lng)
        }}
      />

      <BottomSheet visible={confirmExit} title="Thoát đăng việc?" onClose={() => setConfirmExit(false)}>
        <Text style={styles.exitText}>Nội dung bạn đã nhập sẽ không được lưu. Công việc này chưa được đăng.</Text>
        <Button onPress={() => setConfirmExit(false)}>Tiếp tục đăng việc</Button>
        <Button variant="ghost" onPress={() => { setConfirmExit(false); navigation.goBack() }}>Thoát và bỏ nội dung</Button>
      </BottomSheet>

      <ClarifyAssistantSheet
        questions={clarifyQuestions}
        originalDescription={description}
        onClose={() => setClarifyQuestions(null)}
        onApply={(fullDescription) => {
          if (fullDescription) {
            setDescription(fullDescription)
            toast.success('Đã bổ sung câu trả lời vào mô tả.')
          }
          setClarifyQuestions(null)
        }}
      />
    </SafeAreaView>
  )
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: colors.bgApp },
  flex1: { flex: 1 },
  hidden: { display: 'none' },
  // Dau trang nen teal dam bo tron day, cung ngon ngu voi HomeHero o Tong quan.
  header: { gap: spacing.sp3, paddingHorizontal: spacing.gutterMobile, paddingBottom: spacing.sp4, backgroundColor: colors.brandDeep, borderBottomLeftRadius: radius.xl, borderBottomRightRadius: radius.xl },
  headerRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.sp3 },
  backBtn: { width: spacing.tapMin - 8, height: spacing.tapMin - 8, borderRadius: radius.pill, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.brandStrong },
  backBtnPressed: { backgroundColor: colors.brand },
  headerTitle: { fontFamily: typography.fontBlack, fontSize: typography.h3.fontSize, letterSpacing: typography.h3.letterSpacing, lineHeight: typography.h3.lineHeight, color: colors.onDeep },
  headerStep: { fontFamily: typography.fontCore, fontSize: typography.sm.fontSize, lineHeight: typography.sm.lineHeight, color: colors.onDeepMuted },
  progressRow: { flexDirection: 'row', gap: spacing.sp1 },
  progressSegment: { flex: 1, height: 4, borderRadius: radius.pill, backgroundColor: colors.brandStrong },
  progressSegmentOn: { backgroundColor: colors.teal300 },
  content: { padding: spacing.gutterMobile, paddingBottom: spacing.sp8, gap: spacing.sp4 },
  stepHead: { gap: spacing.sp1 },
  stepTitle: { fontFamily: typography.fontBlack, fontSize: typography.h2.fontSize, letterSpacing: typography.h2.letterSpacing, lineHeight: typography.h2.lineHeight, color: colors.textTitle },
  stepHint: { fontFamily: typography.fontCore, fontSize: typography.body.fontSize, lineHeight: typography.body.lineHeight, color: colors.textMuted },
  stepBody: { gap: spacing.sp5 },
  hint: { fontFamily: typography.fontCore, fontSize: typography.sm.fontSize, lineHeight: typography.sm.lineHeight, color: colors.textMuted },
  errorText: { fontFamily: typography.fontMedium, fontSize: typography.sm.fontSize, lineHeight: typography.sm.lineHeight, color: colors.danger },
  multiline: { minHeight: 104, textAlignVertical: 'top', paddingTop: spacing.sp3, paddingBottom: spacing.sp3 },
  chipWrap: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sp2 },
  aiRow: { gap: spacing.sp2, alignItems: 'flex-start' },
  rowButtons: { flexDirection: 'row', alignItems: 'flex-start', gap: spacing.sp2 },
  // Trang thai chon/nhan dung chung cho hang vat tu, o ngay va o tick tien tam giu.
  tileOn: { borderColor: colors.brand, backgroundColor: colors.brandTint },
  tilePressed: { backgroundColor: colors.bgSunken },
  tileTextOn: { fontFamily: typography.fontSemibold, color: colors.brandStrong },
  // Dai anh da chon: paddingTop/Right chua nut xoa (top/right -6) khong bi cat.
  photoStrip: { gap: spacing.sp3, paddingTop: spacing.sp2, paddingRight: spacing.sp2, paddingBottom: spacing.sp2 },
  photoActions: { flexDirection: 'row', gap: spacing.sp2 },
  photoAdd: { flex: 1, minHeight: spacing.controlHLg, flexDirection: 'row', gap: spacing.sp2, alignItems: 'center', justifyContent: 'center', borderRadius: radius.lg, borderWidth: borderWidth.base, borderStyle: 'dashed', borderColor: colors.teal300, backgroundColor: colors.brandTint },
  photoAddPressed: { backgroundColor: colors.brandTintStrong },
  photoAddText: { fontFamily: typography.fontMedium, fontSize: typography.sm.fontSize, lineHeight: typography.sm.lineHeight, color: colors.brandStrong },
  thumbWrap: { width: 88 },
  thumb: { width: 88, height: 88, borderRadius: radius.lg, backgroundColor: colors.bgSunken },
  thumbUploading: { opacity: 0.5 },
  thumbError: { borderWidth: borderWidth.base, borderColor: colors.danger },
  thumbSpinner: { position: 'absolute', top: 0, left: 0, width: 88, height: 88 },
  thumbRemove: { position: 'absolute', top: -6, right: -6, width: 26, height: 26, borderRadius: radius.pill, backgroundColor: colors.surfaceCard, borderWidth: borderWidth.hair, borderColor: colors.border, alignItems: 'center', justifyContent: 'center' },
  thumbErrorText: { marginTop: spacing.sp1, fontFamily: typography.fontCore, fontSize: typography.xs.fontSize, lineHeight: typography.xs.lineHeight, color: colors.danger },
  savedRow: { gap: spacing.sp3, alignItems: 'center', paddingVertical: spacing.sp1 },
  savedChipRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.sp1 },
  locateRow: { flexDirection: 'row', gap: spacing.sp2, marginTop: -spacing.sp2 },
  // Icon nam tren chu: nhan du cho tren may hep hoac chu he thong lon, khong bi cat "...".
  locateBtn: { flex: 1, minHeight: spacing.controlHLg, alignItems: 'center', justifyContent: 'center', gap: spacing.sp1, paddingHorizontal: spacing.sp2, paddingVertical: spacing.sp2, borderRadius: radius.lg, backgroundColor: colors.brandTint },
  locateBtnPressed: { backgroundColor: colors.brandTintStrong },
  locateBtnDisabled: { backgroundColor: colors.paper2 },
  locateText: { textAlign: 'center', fontFamily: typography.fontMedium, fontSize: typography.sm.fontSize, lineHeight: typography.sm.lineHeight, color: colors.brandStrong },
  linkRow: { flexDirection: 'row', alignItems: 'center', alignSelf: 'flex-start', gap: spacing.sp2, minHeight: spacing.controlHSm, paddingHorizontal: spacing.sp2, borderRadius: radius.sm },
  linkRowPressed: { backgroundColor: colors.bgSunken },
  linkText: { fontFamily: typography.fontSemibold, fontSize: typography.sm.fontSize, lineHeight: typography.sm.lineHeight, color: colors.textLink },
  saveForm: { gap: spacing.sp3 },
  timeRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.sp3, marginTop: -spacing.sp2 },
  timeLabel: { fontFamily: typography.fontMedium, fontSize: typography.label.fontSize, color: colors.textMuted },
  // O ngan sach: so lon, phan ".000 đ" co dinh sat ben phai, chi co mau tien khi da co gia tri (amber chi cho tien).
  budgetBox: { flexDirection: 'row', alignItems: 'center', minHeight: spacing.sp20, paddingHorizontal: spacing.sp4, borderRadius: radius.lg, borderWidth: borderWidth.hair, borderColor: colors.border, backgroundColor: colors.surfaceCard },
  budgetBoxFocused: { borderColor: colors.focusRing, borderWidth: borderWidth.base },
  budgetBoxError: { borderColor: colors.danger, borderWidth: borderWidth.base },
  // Cung lineHeight, bo padding font va padding mac dinh cua TextInput Android de so va phan duoi cung duong chan chu, khong ho.
  budgetInput: { flex: 1, minWidth: 0, textAlign: 'right', paddingVertical: 0, paddingHorizontal: 0, includeFontPadding: false, textAlignVertical: 'center', fontFamily: typography.fontBlack, fontSize: typography.amountLg.fontSize, lineHeight: typography.amountLg.lineHeight, color: colors.moneyStrong, fontVariant: ['tabular-nums'] },
  budgetInputEmpty: { fontFamily: typography.fontCore },
  budgetSuffix: { includeFontPadding: false, textAlignVertical: 'center', fontFamily: typography.fontBlack, fontSize: typography.amountLg.fontSize, lineHeight: typography.amountLg.lineHeight, color: colors.moneyStrong, fontVariant: ['tabular-nums'] },
  budgetSuffixEmpty: { fontFamily: typography.fontCore, color: colors.textFaint },
  radioList: { gap: spacing.sp2 },
  radioRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.sp3, minHeight: spacing.controlHLg, paddingHorizontal: spacing.sp3, paddingVertical: spacing.sp2, borderRadius: radius.lg, borderWidth: borderWidth.base, borderColor: colors.borderSubtle, backgroundColor: colors.surfaceCard },
  radioText: { flex: 1, fontFamily: typography.fontMedium, fontSize: typography.body.fontSize, lineHeight: typography.body.lineHeight, color: colors.textBody },
  radioDot: { width: 22, height: 22, borderRadius: radius.pill, borderWidth: borderWidth.base, borderColor: colors.border, alignItems: 'center', justifyContent: 'center' },
  radioDotOn: { borderColor: colors.brand },
  radioDotInner: { width: 10, height: 10, borderRadius: radius.pill, backgroundColor: colors.brand },
  reviewCard: { padding: spacing.sp4, gap: spacing.sp4, borderRadius: radius.xl, borderWidth: borderWidth.hair, borderColor: colors.borderSubtle, backgroundColor: colors.surfaceCard },
  reviewSection: { gap: spacing.sp2 },
  reviewHead: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: spacing.sp2 },
  reviewTitle: { flex: 1, fontFamily: typography.fontMedium, fontSize: typography.label.fontSize, lineHeight: typography.xs.lineHeight, color: colors.textMuted },
  reviewEdit: { flexDirection: 'row', alignItems: 'center', gap: spacing.sp1, paddingHorizontal: spacing.sp2, paddingVertical: 2, borderRadius: radius.sm },
  reviewEditPressed: { backgroundColor: colors.bgSunken },
  reviewEditText: { fontFamily: typography.fontSemibold, fontSize: typography.sm.fontSize, lineHeight: typography.sm.lineHeight, color: colors.textLink },
  reviewHeadline: { fontFamily: typography.fontBold, fontSize: typography.h3.fontSize, letterSpacing: typography.h3.letterSpacing, lineHeight: typography.h3.lineHeight, color: colors.textTitle },
  reviewRow: { flexDirection: 'row', alignItems: 'flex-start', gap: spacing.sp2 },
  reviewRowIcon: { marginTop: spacing.sp1 },
  reviewRowText: { flex: 1, fontFamily: typography.fontCore, fontSize: typography.body.fontSize, lineHeight: typography.body.lineHeight, color: colors.textBody },
  reviewRowMoney: { fontFamily: typography.fontBold, color: colors.moneyStrong, fontVariant: ['tabular-nums'] },
  reviewDivider: { height: borderWidth.hair, backgroundColor: colors.borderSubtle },
  moneyCard: { gap: spacing.sp2, padding: spacing.sp4, borderRadius: radius.lg, backgroundColor: colors.moneyTint },
  moneyCardLabel: { fontFamily: typography.fontMedium, fontSize: typography.sm.fontSize, lineHeight: typography.sm.lineHeight, color: colors.textBody },
  moneyCardValue: { fontFamily: typography.fontBlack, fontSize: typography.h2.fontSize, letterSpacing: typography.h2.letterSpacing, lineHeight: typography.h2.lineHeight, color: colors.moneyStrong, fontVariant: ['tabular-nums'] },
  moneyLine: { flexDirection: 'row', justifyContent: 'space-between', gap: spacing.sp3 },
  moneyLineLabel: { flex: 1, fontFamily: typography.fontCore, fontSize: typography.body.fontSize, lineHeight: typography.body.lineHeight, color: colors.textBody },
  moneyLineValue: { fontFamily: typography.fontMedium, fontSize: typography.body.fontSize, lineHeight: typography.body.lineHeight, color: colors.textBody, fontVariant: ['tabular-nums'] },
  moneyLineValueStrong: { fontFamily: typography.fontBold, fontSize: typography.body.fontSize, lineHeight: typography.body.lineHeight, color: colors.textTitle, fontVariant: ['tabular-nums'] },
  agreeRow: { flexDirection: 'row', gap: spacing.sp3, padding: spacing.sp4, borderRadius: radius.lg, borderWidth: borderWidth.base, borderColor: colors.borderSubtle, backgroundColor: colors.surfaceCard },
  agreePressed: { backgroundColor: colors.bgSunken },
  agreeTitle: { fontFamily: typography.fontSemibold, fontSize: typography.body.fontSize, lineHeight: typography.body.lineHeight, color: colors.textTitle },
  exitText: { fontFamily: typography.fontCore, fontSize: typography.body.fontSize, lineHeight: typography.body.lineHeight, color: colors.textBody },
  barHint: { marginBottom: spacing.sp2, fontFamily: typography.fontCore, fontSize: typography.xs.fontSize, lineHeight: typography.xs.lineHeight, color: colors.textMuted, textAlign: 'center' },
  barBack: { flex: 0.6 },
})

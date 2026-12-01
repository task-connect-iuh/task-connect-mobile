import { useCallback, useEffect, useState } from 'react'
import { ActivityIndicator, Image, ScrollView, StyleSheet, Text, View } from 'react-native'
import { Pressable } from '../../../components/Pressable'
import { SafeAreaView } from 'react-native-safe-area-context'
import { KeyboardSafeView } from '../../../components/KeyboardSafeView'
import type { NativeStackScreenProps } from '@react-navigation/native-stack'
import { Feather } from '@expo/vector-icons'
import { useFocusEffect } from '@react-navigation/native'
import { applyToTask, createInquiry, getFeedTask } from '../../../api/tasks'
import { getMyProfile, getMySkills } from '../../../api/users'
import { useBankLinked } from '../../../hooks/useBankLinked'
import { BankLinkNotice } from '../../../components/BankLinkNotice'
import type { KycStatus, TaskerSkillResponse } from '../../../api/users'
import type { ApplyToTaskPayload, TaskFeedItemResponse } from '../../../api/tasks'
import { ApiError } from '../../../api/client'
import type { NotificationType } from '../../../api/notifications'
import { useNotificationRefresh } from '../../../hooks/useNotificationRefresh'
import { Alert } from '../../../components/Alert'
import { toast } from '../../../stores/toastStore'
import { PosterAvatarButton } from '../../profile/components/PosterProfileModal'
import { Badge } from '../../../components/Badge'
import { UrgentBadge } from '../../../components/UrgentBadge'
import { Button } from '../../../components/Button'
import { Card } from '../../../components/Card'
import { BottomSheet } from '../../../components/BottomSheet'
import { StickyActionBar } from '../../../components/StickyActionBar'
import { TextField } from '../../../components/TextField'
import { QuickAmountChips } from '../../../components/QuickAmountChips'
import { colors, radius, spacing, typography } from '../../../theme/tokens'
import { formatDistance } from '../../../utils/distance'
import { confirmDespiteScheduleConflict } from '../../../utils/scheduleConflict'
import { BUDGET_MAX_THOUSAND, BUDGET_MIN_THOUSAND, BUDGET_RANGE_MESSAGE, formatThousandVnd } from '../../../utils/taskForm'
import { formatVnd } from '../applicationStatus'

type Props = NativeStackScreenProps<any, 'TaskerJobDetail'>

const SUPPLIES_LABEL = {
  FULL: 'Poster chuẩn bị đủ',
  PARTIAL: 'Tasker tự chuẩn bị một phần',
  UNKNOWN: 'Chưa rõ',
}

// Loai push lam doi dieu kien ung tuyen (KYC/chung chi duoc duyet hoac bi tu choi) - xem useNotificationRefresh.
const ELIGIBILITY_REFRESH_TYPES = new Set<NotificationType>([
  'KYC_APPROVED', 'KYC_REJECTED', 'CERTIFICATION_APPROVED', 'CERTIFICATION_REJECTED',
])

export function TaskerJobDetailScreen({ route, navigation }: Props) {
  const taskId = route.params?.taskId as string | undefined

  const [task, setTask] = useState<TaskFeedItemResponse | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')

  const [applying, setApplying] = useState(false)
  const [inquiring, setInquiring] = useState(false)

  const [showApplyForm, setShowApplyForm] = useState(false)
  const [message, setMessage] = useState('')
  // Khop TaskerJobDetailPage.tsx (web): 'accept' = nhan dung ngan sach (khong gui proposedPrice/priceReason),
  // 'propose' = de nghi muc khac, BAT BUOC ca gia (don vi NGHIN dong) va ly do.
  const [priceChoice, setPriceChoice] = useState<'accept' | 'propose'>('accept')
  const [proposedPrice, setProposedPrice] = useState('')
  const [priceReason, setPriceReason] = useState('')

  const [showInquiryForm, setShowInquiryForm] = useState(false)
  const [inquiryMessage, setInquiryMessage] = useState('')

  // Dieu kien ung tuyen khop TaskerJobDetailPage.tsx (web): KYC VERIFIED + co ky nang VERIFIED dung nhom dich vu cua viec.
  // null = chua tai xong (chua chan, backend van la noi thuc thi that khi bam gui).
  const [kycStatus, setKycStatus] = useState<KycStatus | null>(null)
  const [skills, setSkills] = useState<TaskerSkillResponse[] | null>(null)
  // Khop web: BE chan Gui ung tuyen (khong chan Hoi them) khi chua co tai khoan ngan hang VERIFIED.
  const { bankMissing } = useBankLinked()

  useEffect(() => {
    if (!taskId) {
      setError('Không tìm thấy công việc.')
      setLoading(false)
      return
    }

    let cancelled = false
    getFeedTask(taskId)
      .then((data) => {
        if (!cancelled) {
          setTask(data)
          setError('')
        }
      })
      .catch((err) => {
        if (!cancelled) {
          setError(err instanceof ApiError ? err.message : 'Không tải được chi tiết công việc.')
        }
      })
      .finally(() => {
        if (!cancelled) setLoading(false)
      })

    return () => {
      cancelled = true
    }
  }, [taskId])

  const loadEligibility = useCallback(() => {
    getMyProfile().then((p) => setKycStatus(p.kycStatus)).catch(() => {})
    getMySkills().then(setSkills).catch(() => {})
  }, [])

  // Tai lai ca khi quay lai man hinh (vd tu khung chat) - hook useNotificationRefresh chi chay khi man hinh dang
  // focus, nen thong bao KYC/chung chi den luc man nay bi che phai duoc bu bang lan focus lai (2026-10-28).
  useFocusEffect(useCallback(() => { loadEligibility() }, [loadEligibility]))

  // KYC/chung chi vua duoc duyet hoac bi tu choi luc Tasker dang mo san chi tiet viec (WebSocket) - tai lai
  // de nut Ung tuyen mo/khoa ngay (2026-10-28).
  useNotificationRefresh(ELIGIBILITY_REFRESH_TYPES, loadEligibility)

  const kycOk = kycStatus == null || kycStatus === 'VERIFIED'
  const certOk = task == null || skills == null
    || skills.some((sk) => sk.categoryId === task.categoryId && sk.verificationStatus === 'VERIFIED')
  const canApply = kycOk && certOk
  // Gia de nghi ngoai khoang 100.000 d - 50.000.000 d hoac thieu ly do thi chan nut Gui (BE van chan lai lan nua).
  const proposedThousand = Number(proposedPrice)
  const proposedOutOfRange = proposedPrice.trim() !== ''
    && (Number.isNaN(proposedThousand) || proposedThousand < BUDGET_MIN_THOUSAND || proposedThousand > BUDGET_MAX_THOUSAND)
  const priceProposalValid = priceChoice !== 'propose'
    || (proposedPrice.trim() !== '' && !proposedOutOfRange && priceReason.trim().length > 0)

  const handleApply = useCallback(async () => {
    if (!taskId) return
    // Canh bao mem trung gio truoc khi gui ung tuyen that (xem confirmDespiteScheduleConflict).
    if (!(await confirmDespiteScheduleConflict(taskId))) return
    setApplying(true)

    const payload: ApplyToTaskPayload = {}
    if (message.trim()) payload.message = message.trim()
    if (priceChoice === 'propose') {
      payload.proposedPrice = Number(proposedPrice) * 1000
      payload.priceReason = priceReason.trim()
    }

    try {
      await applyToTask(taskId, payload)
      toast.success('Đã gửi ứng tuyển. Chờ người đăng xác nhận.')
      navigation.goBack()
    } catch (err) {
      toast.danger(err instanceof ApiError ? err.message : 'Không ứng tuyển được. Thử lại sau.')
    } finally {
      setApplying(false)
    }
  }, [taskId, message, priceChoice, proposedPrice, priceReason, navigation])

  const handleInquiry = useCallback(async () => {
    if (!taskId || !inquiryMessage.trim()) return
    setInquiring(true)

    try {
      await createInquiry(taskId, inquiryMessage.trim())
      toast.success('Đã gửi yêu cầu hỏi thêm.')
      navigation.goBack()
    } catch (err) {
      toast.danger(err instanceof ApiError ? err.message : 'Không gửi được tin nhắn. Thử lại sau.')
    } finally {
      setInquiring(false)
    }
  }, [taskId, inquiryMessage, navigation])

  if (loading) {
    return (
      <SafeAreaView style={styles.container} edges={['top', 'bottom', 'left', 'right']}>
        <View style={styles.centerFill}>
          <ActivityIndicator size="large" color={colors.brand} />
          <Text style={styles.loadingText}>Đang tải...</Text>
        </View>
      </SafeAreaView>
    )
  }

  if (error || !task) {
    return (
      <SafeAreaView style={styles.container} edges={['top', 'bottom', 'left', 'right']}>
        <View style={styles.content}>
          <Alert tone="danger" title="Không tải được công việc">{error}</Alert>
          <Button onPress={() => navigation.goBack()}>Quay lại</Button>
        </View>
      </SafeAreaView>
    )
  }

  return (
    <SafeAreaView style={styles.container} edges={['top', 'left', 'right']}>
      <KeyboardSafeView>
      <ScrollView contentContainerStyle={styles.scrollContent} keyboardShouldPersistTaps="handled" automaticallyAdjustKeyboardInsets>
        <View style={styles.header}>
          <Pressable onPress={() => navigation.goBack()} hitSlop={12} style={({ pressed }) => [styles.backBtn, pressed && styles.backBtnPressed]} accessibilityLabel="Quay lại">
            <Feather name="arrow-left" size={22} color={colors.textTitle} />
          </Pressable>
          <Text style={styles.headerTitle}>Chi tiết công việc</Text>
          <View style={styles.headerSpacer} />
        </View>

        {task.imageUrls.length > 0 && (
          <View style={styles.imagesContainer}>
            <ScrollView horizontal pagingEnabled showsHorizontalScrollIndicator={false}>
              {task.imageUrls.map((url, index) => (
                <Image
                  key={index}
                  source={{ uri: url }}
                  style={styles.taskImage}
                  resizeMode="cover"
                />
              ))}
            </ScrollView>
          </View>
        )}

        <Card>
          <View style={styles.cardGap}>
            <View>
              <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
                <Badge tone="brand">{task.categoryName}</Badge>
                {task.urgent ? <UrgentBadge /> : null}
              </View>
              <Text style={styles.taskTitle}>{task.title}</Text>
            </View>

            {task.budgetAmount ? (
              <View style={styles.priceRow}>
                <Text style={styles.priceText}>{formatVnd(task.budgetAmount)}</Text>
              </View>
            ) : (
              <Text style={styles.priceNegotiable}>Giá thoả thuận</Text>
            )}

            <View style={styles.divider} />

            <View style={styles.infoRow}>
              <Feather name="map-pin" size={18} color={colors.textMuted} />
              <Text style={styles.infoText}>{task.addressText}</Text>
            </View>

            {task.distanceKm != null && (
              <View style={styles.infoRow}>
                <Feather name="navigation" size={18} color={colors.textMuted} />
                <Text style={styles.infoText}>Cách bạn {formatDistance(task.distanceKm)}</Text>
              </View>
            )}

            {task.scheduledAt && (
              <View style={styles.infoRow}>
                <Feather name="clock" size={18} color={colors.textMuted} />
                <Text style={styles.infoText}>
                  {new Date(task.scheduledAt).toLocaleString('vi-VN', {
                    day: '2-digit',
                    month: '2-digit',
                    year: 'numeric',
                    hour: '2-digit',
                    minute: '2-digit',
                  })}
                </Text>
              </View>
            )}

            <View style={styles.divider} />

            <View>
              <Text style={styles.sectionLabel}>Mô tả công việc</Text>
              <Text style={styles.description}>{task.description}</Text>
            </View>

            <View>
              <Text style={styles.sectionLabel}>Dụng cụ & vật tư</Text>
              <Text style={styles.bodyText}>{SUPPLIES_LABEL[task.suppliesStatus]}</Text>
              {task.suppliesNote && <Text style={styles.mutedText}>{task.suppliesNote}</Text>}
            </View>

            {task.locationType && (
              <View>
                <Text style={styles.sectionLabel}>Loại địa điểm</Text>
                <Text style={styles.bodyText}>
                  {task.locationType === 'NHA_RIENG' && 'Nhà riêng'}
                  {task.locationType === 'CAN_HO_CHUNG_CU' && 'Chung cư'}
                  {task.locationType === 'VAN_PHONG' && 'Văn phòng'}
                  {task.locationType === 'CUA_HANG' && 'Cửa hàng'}
                </Text>
              </View>
            )}

            {task.arrivalNotes && (
              <View>
                <Text style={styles.sectionLabel}>Lưu ý khi tới</Text>
                <Text style={styles.bodyText}>{task.arrivalNotes}</Text>
              </View>
            )}

            <View style={styles.divider} />

            <View style={styles.posterRow}>
              <PosterAvatarButton accountId={task.posterId} name={task.posterName ?? 'Poster'} src={task.posterAvatarUrl} size={48} />
              <View style={styles.posterInfo}>
                <Text style={styles.posterLabel}>Người đăng</Text>
                <Text style={styles.posterName}>{task.posterName ?? 'Người dùng'}</Text>
                <Text style={styles.posterDate}>
                  Đăng {new Date(task.createdAt).toLocaleDateString('vi-VN')}
                </Text>
              </View>
            </View>
          </View>
        </Card>

        {!kycOk ? (
          <Alert
            tone="warning"
            title="Cần xác minh danh tính"
            footer={<Button variant="secondary" onPress={() => navigation.navigate('TaskerKyc')}>Đến xác minh</Button>}
          >
            Bạn cần xác minh danh tính (KYC) trước khi ứng tuyển hay nhắn hỏi thêm.
          </Alert>
        ) : !certOk ? (
          <Alert
            tone="warning"
            title="Cần chứng chỉ phù hợp"
            footer={<Button variant="secondary" onPress={() => navigation.navigate('TaskerSkills')}>Khai báo kỹ năng</Button>}
          >
            {`Việc thuộc nhóm "${task.categoryName}" — bạn cần có chứng chỉ đã xác minh ở nhóm này mới ứng tuyển được.`}
          </Alert>
        ) : bankMissing ? <BankLinkNotice showAction={false} /> : null}

      </ScrollView>
      {task ? (
        <StickyActionBar>
          {canApply ? (
            <>
              {/* Chi 2 nut: ngan sach da hien to o dau trang nen khong lap lai o day. */}
              <Pressable
                onPress={() => { setShowInquiryForm(true) }}
                accessibilityRole="button"
                accessibilityLabel="Nhắn hỏi thêm người đăng"
                style={({ pressed }) => [styles.askBtn, pressed && styles.askBtnPressed]}
              >
                <Feather name="message-circle" size={18} color={colors.brandStrong} />
                <Text style={styles.askBtnText} numberOfLines={1}>Hỏi thêm</Text>
              </Pressable>
              {bankMissing ? (
                // Chua co tai khoan ngan hang VERIFIED: thay nut Ung tuyen bang nut mo man lien ket (2026-11-02).
                <Pressable onPress={() => navigation.navigate('TaskerBankLink')} accessibilityRole="button" style={({ pressed }) => [styles.applyBtn, styles.applyBtnWide, pressed && styles.applyBtnPressed]}>
                  <Feather name="credit-card" size={18} color={colors.textOnBrand} />
                  <Text style={styles.applyBtnText} numberOfLines={1}>Liên kết ngân hàng</Text>
                </Pressable>
              ) : (
                <Pressable onPress={() => { setShowApplyForm(true) }} accessibilityRole="button" style={({ pressed }) => [styles.applyBtn, styles.applyBtnWide, pressed && styles.applyBtnPressed]}>
                  <Feather name="send" size={18} color={colors.textOnBrand} />
                  <Text style={styles.applyBtnText} numberOfLines={1}>Ứng tuyển ngay</Text>
                </Pressable>
              )}
            </>
          ) : (
            <>
              {/* Chua du dieu kien: noi ro ly do + nut dan toi dung cho can bo sung, thay vi 2 nut xam bi khoa. */}
              <View style={styles.barReason}>
                <Feather name="lock" size={18} color={colors.amber700} />
                <Text style={styles.barReasonText} numberOfLines={2}>
                  {!kycOk ? 'Cần xác minh danh tính để ứng tuyển' : 'Cần chứng chỉ nhóm này để ứng tuyển'}
                </Text>
              </View>
              <Pressable
                onPress={() => navigation.navigate(!kycOk ? 'TaskerKyc' : 'TaskerSkills')}
                accessibilityRole="button"
                style={({ pressed }) => [styles.applyBtn, styles.fixBtn, pressed && styles.applyBtnPressed]}
              >
                <Text style={styles.applyBtnText} numberOfLines={1}>{!kycOk ? 'Xác minh' : 'Khai báo'}</Text>
                <Feather name="arrow-right" size={18} color={colors.textOnBrand} />
              </Pressable>
            </>
          )}
        </StickyActionBar>
      ) : null}
      </KeyboardSafeView>

      <BottomSheet visible={showApplyForm} title="Ứng tuyển công việc này" onClose={() => !applying && setShowApplyForm(false)}>
        <Text style={styles.sheetLabel}>Mức tiền bạn nhận</Text>
        {([
          {
            value: 'accept' as const,
            title: task?.budgetAmount != null ? `Nhận đúng ${formatVnd(task.budgetAmount)} như người đăng ghi` : 'Thoả thuận giá sau',
            desc: task?.budgetAmount != null
              ? 'Không cần lý do. Người đăng chọn bạn là giá chốt ngay.'
              : 'Trao đổi giá phù hợp với người đăng sau khi ứng tuyển.',
          },
          {
            value: 'propose' as const,
            title: 'Đề nghị một mức khác',
            desc: 'Không giới hạn mức đề nghị, nhưng bắt buộc kèm lý do — người đăng thấy cả hai con số và lý do của bạn.',
          },
        ]).map((opt) => {
          const on = priceChoice === opt.value
          return (
            <Pressable
              key={opt.value}
              onPress={() => !applying && setPriceChoice(opt.value)}
              accessibilityRole="radio"
              accessibilityState={{ checked: on }}
              style={({ pressed }) => [styles.choice, on && styles.choiceOn, pressed && !on && styles.choicePressed]}
            >
              <View style={[styles.radio, on && styles.radioOn]}>{on ? <View style={styles.radioDot} /> : null}</View>
              <View style={styles.choiceBody}>
                <Text style={styles.choiceTitle}>{opt.title}</Text>
                <Text style={styles.choiceDesc}>{opt.desc}</Text>
              </View>
            </Pressable>
          )
        })}

        {priceChoice === 'propose' ? (
          <View style={styles.proposeBox}>
            <TextField
              label="Mức bạn đề nghị (nghìn đồng)"
              placeholder="Vd 250 nghĩa là 250.000 đ"
              value={proposedPrice}
              onChangeText={(v) => setProposedPrice(v.replace(/\D/g, ''))}
              keyboardType="numeric"
              editable={!applying}
              error={proposedOutOfRange ? BUDGET_RANGE_MESSAGE : undefined}
            />
            {proposedPrice && !proposedOutOfRange ? <Text style={styles.proposeAmount}>{formatThousandVnd(proposedPrice)}</Text> : null}
            <QuickAmountChips value={proposedPrice} onChange={setProposedPrice} disabled={applying} />
            <TextField
              label="Lý do đề nghị khác mức người đăng ghi *"
              placeholder="Vòi gắn tường phải tháo cả cụm, mất thêm khoảng 1 tiếng…"
              value={priceReason}
              onChangeText={setPriceReason}
              multiline
              numberOfLines={2}
              editable={!applying}
              style={styles.multiline}
            />
            <Text style={styles.sheetHint}>Bắt buộc. Lý do này được lưu vào lịch sử giá của công việc.</Text>
          </View>
        ) : null}

        <TextField
          label="Lời nhắn ngắn"
          placeholder="Tôi làm điện nước 6 năm, có thể tới đúng giờ…"
          value={message}
          onChangeText={setMessage}
          multiline
          numberOfLines={3}
          editable={!applying}
          style={styles.multiline}
        />

        <Button onPress={() => void handleApply()} loading={applying} disabled={!priceProposalValid}>Gửi ứng tuyển</Button>
      </BottomSheet>

      <BottomSheet visible={showInquiryForm} title="Nhắn tin hỏi thêm" onClose={() => !inquiring && setShowInquiryForm(false)}>
        <Text style={styles.sheetHint}>Câu hỏi được gửi vào khung chat với người đăng. Bạn ứng tuyển chính thức sau khi trao đổi xong.</Text>
        <TextField
          label="Câu hỏi của bạn"
          placeholder="Hỏi về thời gian, địa điểm, yêu cầu công việc..."
          value={inquiryMessage}
          onChangeText={setInquiryMessage}
          multiline
          numberOfLines={3}
          editable={!inquiring}
          style={styles.multiline}
        />
        <Button onPress={() => void handleInquiry()} loading={inquiring} disabled={!inquiryMessage.trim()}>Gửi tin nhắn</Button>
      </BottomSheet>
    </SafeAreaView>
  )
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: colors.bgApp,
  },
  centerFill: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    gap: spacing.sp3,
  },
  loadingText: {
    fontFamily: typography.fontCore,
    fontSize: typography.body.fontSize, lineHeight: typography.body.lineHeight,
    color: colors.textMuted,
  },
  content: {
    flex: 1,
    padding: spacing.gutterMobile,
    gap: spacing.sp4,
  },
  scrollContent: {
    padding: spacing.gutterMobile,
    gap: spacing.sp4,
  },
  cardGap: {
    gap: spacing.sp4,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  backBtn: { width: spacing.tapMin - 4, height: spacing.tapMin - 4, borderRadius: radius.pill, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.bgSunken },
  // Giu tieu de can giua, khong ve nen de khong thanh nut trong khong bam duoc.
  headerSpacer: { width: spacing.tapMin - 4, height: spacing.tapMin - 4 },
  backBtnPressed: { backgroundColor: colors.paper2 },
  barItem: { flex: 1 },
  askBtn: { flex: 1, minHeight: spacing.controlHLg, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: spacing.sp2, borderRadius: radius.pill, backgroundColor: colors.brandTint },
  askBtnPressed: { backgroundColor: colors.brandTintStrong },
  askBtnText: { fontFamily: typography.fontBold, fontSize: typography.body.fontSize, lineHeight: typography.body.lineHeight, color: colors.brandStrong },
  applyBtn: { minHeight: spacing.controlHLg, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: spacing.sp2, paddingHorizontal: spacing.sp5, borderRadius: radius.pill, backgroundColor: colors.brand },
  applyBtnPressed: { backgroundColor: colors.brandStrong },
  applyBtnText: { fontFamily: typography.fontBold, fontSize: typography.body.fontSize, lineHeight: typography.body.lineHeight, color: colors.textOnBrand },
  fixBtn: { paddingHorizontal: spacing.sp4 },
  // Nut chinh rong hon nut phu (1.4 : 1) de "Ung tuyen ngay" noi bat hon "Hoi them".
  applyBtnWide: { flex: 1.4 },
  sheetLabel: { fontFamily: typography.fontSemibold, fontSize: typography.sm.fontSize, lineHeight: typography.sm.lineHeight, color: colors.textMuted },
  sheetHint: { fontFamily: typography.fontCore, fontSize: typography.sm.fontSize, lineHeight: typography.sm.lineHeight, color: colors.textMuted },
  choice: { flexDirection: 'row', alignItems: 'flex-start', gap: spacing.sp3, padding: spacing.sp4, borderRadius: radius.lg, backgroundColor: colors.surfaceCard, borderWidth: 1, borderColor: colors.border },
  choiceOn: { backgroundColor: colors.brandTint, borderColor: colors.borderBrand, borderWidth: 2 },
  choicePressed: { backgroundColor: colors.bgSunken },
  radio: { width: 22, height: 22, marginTop: 2, borderRadius: 11, borderWidth: 2, borderColor: colors.border, alignItems: 'center', justifyContent: 'center' },
  radioOn: { borderColor: colors.brand },
  radioDot: { width: 10, height: 10, borderRadius: 5, backgroundColor: colors.brand },
  choiceBody: { flex: 1, gap: 2 },
  choiceTitle: { fontFamily: typography.fontSemibold, fontSize: typography.body.fontSize, lineHeight: typography.body.lineHeight, color: colors.textTitle },
  choiceDesc: { fontFamily: typography.fontCore, fontSize: typography.sm.fontSize, lineHeight: typography.sm.lineHeight, color: colors.textMuted },
  proposeBox: { gap: spacing.sp3, padding: spacing.sp4, borderRadius: radius.lg, backgroundColor: colors.bgSunken },
  proposeAmount: { fontFamily: typography.fontBold, fontSize: typography.body.fontSize, lineHeight: typography.body.lineHeight, color: colors.moneyStrong, fontVariant: ['tabular-nums'] },
  multiline: { minHeight: 88, textAlignVertical: 'top', paddingTop: spacing.sp3 },
  barReason: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: spacing.sp2 },
  barReasonText: { flex: 1, fontFamily: typography.fontSemibold, fontSize: typography.sm.fontSize, lineHeight: typography.sm.lineHeight, color: colors.textBody },
  headerTitle: {
    fontFamily: typography.fontBold,
    fontSize: typography.h3.fontSize, lineHeight: typography.h3.lineHeight, letterSpacing: typography.h3.letterSpacing,
    color: colors.textTitle,
  },
  imagesContainer: {
    height: 250,
    borderRadius: radius.xl,
    overflow: 'hidden',
  },
  taskImage: {
    width: 350,
    height: 250,
    marginRight: spacing.sp2,
  },
  taskTitle: {
    fontFamily: typography.fontBold,
    fontSize: typography.h2.fontSize, lineHeight: typography.h2.lineHeight, letterSpacing: typography.h2.letterSpacing,
    color: colors.textTitle,
    marginTop: spacing.sp2,
  },
  priceRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sp2,
  },
  priceText: {
    fontFamily: typography.fontBlack,
    fontSize: typography.h2.fontSize, lineHeight: typography.h2.lineHeight, letterSpacing: typography.h2.letterSpacing,
    color: colors.moneyStrong,
    fontVariant: ['tabular-nums'],
  },
  priceNegotiable: {
    fontFamily: typography.fontSemibold,
    fontSize: typography.bodyLg.fontSize, lineHeight: typography.bodyLg.lineHeight,
    color: colors.textMuted,
  },
  divider: {
    borderTopWidth: 1,
    borderTopColor: colors.borderSubtle,
  },
  infoRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sp3,
  },
  infoText: {
    fontFamily: typography.fontCore,
    fontSize: typography.body.fontSize, lineHeight: typography.body.lineHeight,
    color: colors.textBody,
    flex: 1,
  },
  sectionLabel: {
    fontFamily: typography.fontSemibold,
    fontSize: typography.sm.fontSize, lineHeight: typography.sm.lineHeight,
    color: colors.textMuted,
    marginBottom: spacing.sp1,
  },
  description: {
    fontFamily: typography.fontCore,
    fontSize: typography.body.fontSize,
    color: colors.textBody,
    lineHeight: typography.body.lineHeight,
  },
  bodyText: {
    fontFamily: typography.fontCore,
    fontSize: typography.body.fontSize, lineHeight: typography.body.lineHeight,
    color: colors.textBody,
  },
  mutedText: {
    fontFamily: typography.fontCore,
    fontSize: typography.sm.fontSize, lineHeight: typography.sm.lineHeight,
    color: colors.textMuted,
    marginTop: spacing.sp1,
  },
  posterRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sp3,
  },
  posterInfo: {
    flex: 1,
    gap: spacing.sp1,
  },
  posterLabel: {
    fontFamily: typography.fontCore,
    fontSize: typography.xs.fontSize, lineHeight: typography.xs.lineHeight,
    color: colors.textMuted,
  },
  posterName: {
    fontFamily: typography.fontSemibold,
    fontSize: typography.body.fontSize, lineHeight: typography.body.lineHeight,
    color: colors.textTitle,
  },
  posterDate: {
    fontFamily: typography.fontCore,
    fontSize: typography.sm.fontSize, lineHeight: typography.sm.lineHeight,
    color: colors.textMuted,
  },
  formTitle: {
    fontFamily: typography.fontBold,
    fontSize: typography.h3.fontSize, lineHeight: typography.h3.lineHeight, letterSpacing: typography.h3.letterSpacing,
    color: colors.textTitle,
  },
  actionsRow: {
    flexDirection: 'row',
    gap: spacing.sp3,
  },
})

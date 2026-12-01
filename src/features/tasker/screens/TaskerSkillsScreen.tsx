import { useCallback, useState } from 'react'
import { ActivityIndicator, Modal, RefreshControl, ScrollView, StyleSheet, Text, View } from 'react-native'
import { Pressable } from '../../../components/Pressable'
import { SafeAreaView } from 'react-native-safe-area-context'
import { useFocusEffect } from '@react-navigation/native'
import type { NotificationType } from '../../../api/notifications'
import { useNotificationRefresh } from '../../../hooks/useNotificationRefresh'
import type { NativeStackScreenProps } from '@react-navigation/native-stack'
import { Feather } from '@expo/vector-icons'
import { cancelMyCertification, getMyLatestKyc, getMySkills, listServiceCategories } from '../../../api/users'
import type { KycStatusResponse, ServiceCategoryResponse, TaskerSkillResponse } from '../../../api/users'
import { ApiError } from '../../../api/client'
import { useProfileBadgeStore } from '../../../stores/profileBadgeStore'
import { toast } from '../../../stores/toastStore'
import { confirmAlert } from '../../../stores/confirmStore'
import { Alert } from '../../../components/Alert'
import { Button } from '../../../components/Button'
import { Card } from '../../../components/Card'
import { FilterPills } from '../../../components/FilterPills'
import { borderWidth, colors, radius, spacing, typography } from '../../../theme/tokens'
import { formatDate } from '../../../utils/verificationFormat'
import type { TaskerStackParamList } from '../../../app/navigation/types'
import { CATEGORY_ICON, SkillStatusBadge } from '../skillStatus'

type Props = NativeStackScreenProps<TaskerStackParamList, 'TaskerSkills'>
type CertTab = 'all' | 'todo' | 'verified'

/**
 * Ky nang & chung chi (UC04) cho Tasker - port TaskerSkillsPage.tsx (web), mo tu khoi "Nang luc"
 * o tab Ho so. Liet ke 5 nhom dich vu kem trang thai ho so ky nang tung nhom; form khai bao/nop
 * lai (TaskerSkillForm) va lich su nop (TaskerSkillDetail) tach thanh man rieng trong stack thay
 * vi form inline + dialog cua web. Gate giu dung web/BE: chua tung nop KYC -> chan, chi hien nut
 * dan sang man KYC (requireKycSubmitted); da nop nhung chua VERIFIED -> van khai bao duoc, chi
 * nhac ho so se duoc duyet sau khi KYC xong (requireKycVerified luc Admin duyet).
 */
// Loai push khien trang thai KYC/chung chi doi trong luc Tasker dang mo san man hinh nay (xem useNotificationRefresh).
const SKILLS_REFRESH_TYPES = new Set<NotificationType>([
  'KYC_APPROVED', 'KYC_REJECTED', 'CERTIFICATION_APPROVED', 'CERTIFICATION_REJECTED',
])

export function TaskerSkillsScreen({ navigation, route }: Props) {
  const [loading, setLoading] = useState(true)
  const [refreshing, setRefreshing] = useState(false)
  const [kyc, setKyc] = useState<KycStatusResponse | null>(null)
  const [categories, setCategories] = useState<ServiceCategoryResponse[]>([])
  const [skills, setSkills] = useState<TaskerSkillResponse[]>([])
  const [loadError, setLoadError] = useState('')
  const [certTab, setCertTab] = useState<CertTab>('all')
  const [cancellingCategoryId, setCancellingCategoryId] = useState<string | null>(null)
  const [infoOpen, setInfoOpen] = useState(false)

  // (Thong bao thanh cong cua TaskerSkillForm/huy ho so di qua toast toan cuc, khong con luu o day.)

  /** Tai trang thai KYC (404 = chua tung nop), danh muc dich vu va ho so ky nang cua chinh minh. */
  const load = useCallback(async () => {
    setLoadError('')
    try {
      const latestKyc = await getMyLatestKyc().catch((error) => {
        if (error instanceof ApiError && error.code === 'USR-404-KYC_NOT_FOUND') return null
        throw error
      })
      setKyc(latestKyc)
      const [categoryList, skillList] = await Promise.all([listServiceCategories(), getMySkills()])
      setCategories(categoryList)
      setSkills(skillList)
      // Dong bo badge "!" o tab Ho so (TaskerTabs.tsx) - man nay tai lai moi lan focus, ke ca khi
      // vua nop/huy chung chi o TaskerSkillForm quay ve.
      useProfileBadgeStore.getState().setKycStatus(latestKyc ? latestKyc.status : 'NOT_SUBMITTED')
      useProfileBadgeStore.getState().setSkills(skillList)
    } catch (error) {
      setLoadError(error instanceof ApiError ? error.message : 'Không tải được dữ liệu. Kiểm tra mạng rồi thử lại.')
    }
  }, [])

  useFocusEffect(
    useCallback(() => {
      let active = true
      void load().finally(() => { if (active) setLoading(false) })
      return () => { active = false }
    }, [load]),
  )

  // Admin vua duyet/tu choi KYC hoac chung chi luc Tasker dang mo san man hinh nay (WebSocket) - tu lam moi (2026-10-28).
  useNotificationRefresh(SKILLS_REFRESH_TYPES, () => { void load() })

  /** Keo de lam moi, xoa luon thong bao cu. */
  async function handleRefresh() {
    setRefreshing(true)
    await load()
    setRefreshing(false)
  }

  /** Hoi xac nhan roi huy lan nop chung chi dang cho duyet cua 1 nhom dich vu (latestCertificationId). */
  function confirmCancel(category: ServiceCategoryResponse, skill: TaskerSkillResponse) {
    if (!skill.latestCertificationId) return
    const certificationId = skill.latestCertificationId
    confirmAlert(
      'Huỷ hồ sơ kỹ năng đang chờ duyệt?',
      `Bạn sẽ cần khai báo lại từ đầu cho nhóm "${category.name}" nếu muốn nộp lại.`,
      [
        { text: 'Đóng', style: 'cancel' },
        {
          text: 'Huỷ hồ sơ',
          style: 'destructive',
          onPress: () => void (async () => {
            setCancellingCategoryId(category.id)
            try {
              await cancelMyCertification(certificationId)
              toast.success('Đã huỷ hồ sơ kỹ năng.')
              await load()
            } catch (error) {
              toast.danger(error instanceof ApiError ? error.message : 'Không huỷ được hồ sơ. Kiểm tra mạng rồi thử lại.')
            } finally {
              setCancellingCategoryId(null)
            }
          })(),
        },
      ],
    )
  }

  const header = (
    <View style={styles.header}>
      <Pressable onPress={() => navigation.goBack()} hitSlop={12} accessibilityLabel="Quay lại">
        <Feather name="arrow-left" size={24} color={colors.textTitle} />
      </Pressable>
      <Text style={styles.headerTitle}>Kỹ năng & chứng chỉ</Text>
      {kyc != null && !loading
        ? (
            <Pressable
              onPress={() => setInfoOpen(true)}
              hitSlop={8}
              accessibilityRole="button"
              accessibilityLabel="Xác minh chứng chỉ để nhận việc"
              style={({ pressed }) => [styles.infoButton, pressed && { opacity: 0.7 }]}
            >
              <Feather name="info" size={18} color={colors.info} />
            </Pressable>
          )
        : <View style={styles.headerSpacer} />}
    </View>
  )

  if (loading) {
    return (
      <SafeAreaView style={styles.container} edges={['top', 'bottom', 'left', 'right']}>
        <View style={styles.headerWrap}>{header}</View>
        <View style={styles.centerFill}><ActivityIndicator size="large" color={colors.brand} /></View>
      </SafeAreaView>
    )
  }

  const hasSubmittedKyc = kyc != null
  const kycVerified = kyc?.status === 'VERIFIED'
  const skillByCategory = new Map(skills.map((skill) => [skill.categoryId, skill]))

  // "Can xu ly" chi tinh ho so DA NOP con vuong (PENDING/REJECTED/CANCELLED), giong web.
  const verifiedCount = skills.filter((s) => s.verificationStatus === 'VERIFIED').length
  const pendingCount = skills.filter((s) => s.verificationStatus === 'PENDING').length
  const rejectedCount = skills.filter((s) => s.verificationStatus === 'REJECTED').length
  const todoCount = skills.filter((s) => s.verificationStatus !== 'VERIFIED').length
  const visibleCategories = categories.filter((category) => {
    if (certTab === 'all') return true
    const status = skillByCategory.get(category.id)?.verificationStatus
    if (certTab === 'verified') return status === 'VERIFIED'
    return status === 'PENDING' || status === 'REJECTED' || status === 'CANCELLED'
  })

  return (
    <SafeAreaView style={styles.container} edges={['top', 'bottom', 'left', 'right']}>
      <ScrollView
        contentContainerStyle={styles.content}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={() => void handleRefresh()} colors={[colors.brand]} tintColor={colors.brand} />}
      >
        {header}
        <Text style={styles.subtitle}>Chứng chỉ hành nghề theo nhóm dịch vụ.</Text>

        {loadError ? <Alert tone="danger" title="Không tải được dữ liệu">{loadError}</Alert> : null}

        {!hasSubmittedKyc && !loadError
          ? (
              <Card>
                <View style={styles.emptyState}>
                  <View style={styles.emptyIcon}><Feather name="shield" size={28} color={colors.brand} /></View>
                  <Text style={styles.emptyTitle}>Cần xác thực danh tính trước</Text>
                  <Text style={styles.emptyBody}>
                    Nộp xác thực danh tính (KYC) trước khi khai báo kỹ năng và nộp chứng chỉ hành nghề — chỉ cần nộp xong, chưa cần chờ được duyệt.
                  </Text>
                  <Button onPress={() => navigation.navigate('TaskerKyc')}>Xác thực danh tính ngay</Button>
                </View>
              </Card>
            )
          : hasSubmittedKyc && (
            <>
              {!kycVerified && (
                <Alert tone="warning" title="Đang chờ xác thực danh tính">
                  Bạn đã nộp KYC nên khai báo được kỹ năng và nộp chứng chỉ ngay, nhưng hồ sơ chỉ được duyệt sau khi xác thực danh tính (KYC) hoàn tất.
                </Alert>
              )}

              <Card>
                <View style={styles.summaryRow}>
                  <View style={styles.summaryItem}>
                    <Text style={styles.summaryValue}>{verifiedCount}/{categories.length}</Text>
                    <Text style={styles.summaryLabel}>Đã xác minh</Text>
                  </View>
                  <View style={styles.summaryDivider} />
                  <View style={styles.summaryItem}>
                    <Text style={styles.summaryValue}>{pendingCount}</Text>
                    <Text style={styles.summaryLabel}>Đang chờ duyệt</Text>
                  </View>
                  <View style={styles.summaryDivider} />
                  <View style={styles.summaryItem}>
                    <Text style={styles.summaryValue}>{rejectedCount}</Text>
                    <Text style={styles.summaryLabel}>Bị từ chối</Text>
                  </View>
                </View>
              </Card>

              <View style={styles.pillBleed}>
                <FilterPills
                  value={certTab}
                  onChange={setCertTab}
                  items={[
                    { value: 'all', label: 'Tất cả', count: categories.length },
                    { value: 'todo', label: 'Cần xử lý', count: todoCount, alert: todoCount > 0 },
                    { value: 'verified', label: 'Đã xác minh', count: verifiedCount },
                  ]}
                />
              </View>

              {visibleCategories.map((category) => {
                const skill = skillByCategory.get(category.id)
                const canDeclare = !skill || skill.verificationStatus === 'REJECTED' || skill.verificationStatus === 'CANCELLED'
                return (
                  <Card key={category.id}>
                    <View style={styles.cardGap}>
                      {/* Badge dat duoi ten nhom (khong canh phai) de ten dai khong bi bop xuong dong khi co chu lon. */}
                      <View style={styles.categoryTitleRow}>
                        <View style={styles.categoryIcon}>
                          <Feather name={CATEGORY_ICON[category.code] ?? 'briefcase'} size={20} color={colors.brand} />
                        </View>
                        <View style={styles.categoryText}>
                          <Text style={styles.categoryName}>{category.name}</Text>
                          {skill?.latestIssuingAuthority ? <Text style={styles.mutedText}>{skill.latestIssuingAuthority}</Text> : null}
                          <SkillStatusBadge skill={skill} />
                        </View>
                      </View>

                      {skill && (
                        <View style={styles.metaRow}>
                          <View>
                            <Text style={styles.metaLabel}>Số hiệu</Text>
                            <Text style={styles.metaValue}>{skill.latestCertificateNumber || '—'}</Text>
                          </View>
                          <View>
                            <Text style={styles.metaLabel}>Ngày cấp</Text>
                            <Text style={styles.metaValue}>{skill.latestIssuedDate ? formatDate(skill.latestIssuedDate) : '—'}</Text>
                          </View>
                        </View>
                      )}

                      {skill?.verificationStatus === 'VERIFIED' && skill.verifiedAt ? (
                        <Text style={styles.hintText}>Xác minh bởi TaskConnect · {formatDate(skill.verifiedAt)}</Text>
                      ) : null}
                      {skill?.verificationStatus === 'REJECTED' && skill.latestCertificationRejectionReason ? (
                        <Alert tone="danger" title="Cần nộp lại">{skill.latestCertificationRejectionReason}</Alert>
                      ) : null}
                      {skill?.verificationStatus === 'PENDING' ? (
                        <Alert tone="info" title="Thời gian thẩm định">Chứng chỉ được đối chiếu với cơ quan cấp, thường trong 1–3 ngày làm việc.</Alert>
                      ) : null}

                      <View style={styles.actionsRow}>
                        {skill && (
                          <View style={styles.flexGrow}>
                            <Button variant="secondary" onPress={() => navigation.navigate('TaskerSkillDetail', { categoryId: category.id })}>Xem chi tiết</Button>
                          </View>
                        )}
                        {canDeclare && (
                          <View style={styles.flexGrow}>
                            <Button variant={skill ? 'secondary' : 'primary'} onPress={() => navigation.navigate('TaskerSkillForm', { categoryId: category.id })}>
                              {skill ? 'Nộp lại' : 'Khai báo kỹ năng'}
                            </Button>
                          </View>
                        )}
                        {skill?.verificationStatus === 'PENDING' && (
                          <View style={styles.flexGrow}>
                            <Button variant="danger" onPress={() => confirmCancel(category, skill)} loading={cancellingCategoryId === category.id}>Huỷ</Button>
                          </View>
                        )}
                      </View>
                    </View>
                  </Card>
                )
              })}
              {visibleCategories.length === 0 && (
                <Text style={styles.emptyListText}>Không có nhóm dịch vụ nào ở mục này.</Text>
              )}
            </>
          )}
      </ScrollView>

      <Modal visible={infoOpen} transparent animationType="fade" onRequestClose={() => setInfoOpen(false)}>
        <View style={styles.popupRoot}>
          <Pressable noFeedback style={styles.popupBackdrop} onPress={() => setInfoOpen(false)} accessibilityLabel="Đóng" />
          <View style={styles.popupCard}>
            <View style={styles.popupHead}>
              <View style={styles.popupIcon}><Feather name="info" size={20} color={colors.info} /></View>
              <Text style={styles.popupTitle}>Xác minh chứng chỉ để nhận việc</Text>
              <Pressable onPress={() => setInfoOpen(false)} hitSlop={12} accessibilityLabel="Đóng">
                <Feather name="x" size={22} color={colors.textMuted} />
              </Pressable>
            </View>
            <ScrollView>
              <Text style={styles.infoSheetText}>
                Mỗi nhóm dịch vụ cần một hồ sơ kỹ năng kèm chứng chỉ hành nghề riêng. Chỉ khi chứng chỉ của nhóm nào được duyệt, bạn mới nhận được các công việc thuộc nhóm đó.
              </Text>
            </ScrollView>
          </View>
        </View>
      </Modal>
    </SafeAreaView>
  )
}

const styles = StyleSheet.create({
  // Keo dai tran vien de dai pill cuon sat mep man hinh, bu lai padding ngang cua content.
  pillBleed: { marginHorizontal: -spacing.gutterMobile },
  container: { flex: 1, backgroundColor: colors.bgApp },
  centerFill: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  headerWrap: { padding: spacing.gutterMobile },
  content: { padding: spacing.gutterMobile, gap: spacing.sp4, paddingBottom: spacing.sp10 },
  header: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  headerTitle: { fontFamily: typography.fontBold, fontSize: typography.h3.fontSize, lineHeight: typography.h3.lineHeight, letterSpacing: typography.h3.letterSpacing, color: colors.textTitle },
  headerSpacer: { width: 24 },
  subtitle: { fontFamily: typography.fontCore, fontSize: typography.sm.fontSize, lineHeight: typography.sm.lineHeight, color: colors.textMuted, marginTop: -spacing.sp2 },
  infoButton: { width: 32, height: 32, borderRadius: 16, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.infoTint, borderWidth: borderWidth.base, borderColor: colors.info },
  // Popup giua man hinh: gioi han chieu rong + chieu cao, noi dung cuon duoc nen khong bi tran/cat tren man nho.
  popupRoot: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: spacing.gutterMobile },
  popupBackdrop: { ...StyleSheet.absoluteFill, backgroundColor: 'rgba(20,32,28,0.45)' },
  popupCard: { width: '100%', maxWidth: 420, maxHeight: '80%', backgroundColor: colors.surfaceCard, borderRadius: radius.xl, borderWidth: borderWidth.base, borderColor: colors.border, padding: spacing.sp4, gap: spacing.sp3 },
  popupHead: { flexDirection: 'row', alignItems: 'center', gap: spacing.sp3 },
  popupIcon: { width: 32, height: 32, borderRadius: 16, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.infoTint },
  popupTitle: { flex: 1, fontFamily: typography.fontBold, fontSize: typography.bodyLg.fontSize, lineHeight: typography.bodyLg.lineHeight, color: colors.textTitle },
  infoSheetText: { fontFamily: typography.fontCore, fontSize: typography.body.fontSize, lineHeight: typography.body.lineHeight, color: colors.textBody },
  cardGap: { gap: spacing.sp3 },
  flexGrow: { flex: 1 },
  chipWrap: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sp2 },
  mutedText: { fontFamily: typography.fontCore, fontSize: typography.sm.fontSize, lineHeight: typography.sm.lineHeight, color: colors.textMuted },
  hintText: { fontFamily: typography.fontCore, fontSize: typography.xs.fontSize, lineHeight: typography.xs.lineHeight, color: colors.textFaint },

  emptyState: { alignItems: 'center', gap: spacing.sp3, paddingVertical: spacing.sp4 },
  emptyIcon: { width: 56, height: 56, borderRadius: 28, backgroundColor: colors.brandTint, alignItems: 'center', justifyContent: 'center' },
  emptyTitle: { fontFamily: typography.fontBold, fontSize: typography.bodyLg.fontSize, lineHeight: typography.bodyLg.lineHeight, color: colors.textTitle, textAlign: 'center' },
  emptyBody: { fontFamily: typography.fontCore, fontSize: typography.sm.fontSize, color: colors.textMuted, textAlign: 'center', lineHeight: typography.sm.lineHeight },
  emptyListText: { fontFamily: typography.fontCore, fontSize: typography.sm.fontSize, lineHeight: typography.sm.lineHeight, color: colors.textMuted, textAlign: 'center', paddingVertical: spacing.sp4 },

  summaryRow: { flexDirection: 'row', alignItems: 'center' },
  summaryItem: { flex: 1, alignItems: 'center', gap: spacing.sp1 },
  summaryValue: { fontFamily: typography.fontBlack, fontSize: typography.h3.fontSize, lineHeight: typography.h3.lineHeight, letterSpacing: typography.h3.letterSpacing, color: colors.textTitle },
  summaryLabel: { fontFamily: typography.fontCore, fontSize: typography.xs.fontSize, lineHeight: typography.xs.lineHeight, color: colors.textMuted, textAlign: 'center' },
  summaryDivider: { width: 1, alignSelf: 'stretch', backgroundColor: colors.borderSubtle },

  categoryTitleRow: { flexDirection: 'row', alignItems: 'flex-start', gap: spacing.sp3 },
  categoryIcon: { width: 40, height: 40, borderRadius: 20, backgroundColor: colors.brandTint, alignItems: 'center', justifyContent: 'center' },
  categoryText: { flex: 1, gap: spacing.sp1, alignItems: 'flex-start' },
  categoryName: { fontFamily: typography.fontBold, fontSize: typography.bodyLg.fontSize, lineHeight: typography.bodyLg.lineHeight, color: colors.textTitle },
  metaRow: { flexDirection: 'row', gap: spacing.sp6 },
  metaLabel: { fontFamily: typography.fontMedium, fontSize: typography.label.fontSize, color: colors.textMuted },
  metaValue: { fontFamily: typography.fontSemibold, fontSize: typography.sm.fontSize, lineHeight: typography.sm.lineHeight, color: colors.textBody },
  actionsRow: { flexDirection: 'row', gap: spacing.sp2 },
})

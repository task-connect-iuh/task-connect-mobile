import { useCallback, useState } from 'react'
import { ActivityIndicator, Linking, RefreshControl, ScrollView, StyleSheet, Text, View } from 'react-native'
import { Pressable } from '../../../components/Pressable'
import { SafeAreaView } from 'react-native-safe-area-context'
import { useFocusEffect } from '@react-navigation/native'
import type { NativeStackScreenProps } from '@react-navigation/native-stack'
import { Feather } from '@expo/vector-icons'
import { getMyCertifications, getMySkills, listCertificateRequirements, listServiceCategories } from '../../../api/users'
import type { CertificationDetailResponse, ServiceCategoryResponse, TaskerSkillResponse } from '../../../api/users'
import { ApiError } from '../../../api/client'
import { Alert } from '../../../components/Alert'
import { Badge } from '../../../components/Badge'
import { Button } from '../../../components/Button'
import { Card } from '../../../components/Card'
import { colors, radius, spacing, typography } from '../../../theme/tokens'
import { formatDate } from '../../../utils/verificationFormat'
import type { TaskerStackParamList } from '../../../app/navigation/types'
import {
  CERTIFICATION_STATUS_ICON, CERTIFICATION_STATUS_LABEL, CERTIFICATION_STATUS_TONE, SkillStatusBadge, formatPriceRange,
} from '../skillStatus'

type Props = NativeStackScreenProps<TaskerStackParamList, 'TaskerSkillDetail'>

/** Mot dong nhan - gia tri trong the lich su, tuong duong DataRow cua @ds. */
function DataRow({ label, value }: { label: string, value: string }) {
  return (
    <View style={styles.dataRow}>
      <Text style={styles.dataLabel}>{label}</Text>
      <Text style={styles.dataValue}>{value}</Text>
    </View>
  )
}

/**
 * Chi tiet ky nang 1 nhom dich vu - port SkillDetailsDialog trong TaskerSkillsPage.tsx (web),
 * mo duoc voi moi trang thai (ke ca VERIFIED, de xem lai sau khi da duyet). Hien thong tin da
 * khai (kinh nghiem, gia, xac minh luc nao) va toan bo lich su nop chung chi kem ly do tu choi;
 * "Xem file chung chi" mo presigned URL bang trinh xem cua he dieu hanh (anh hoac PDF).
 */
export function TaskerSkillDetailScreen({ navigation, route }: Props) {
  const { categoryId } = route.params

  const [loading, setLoading] = useState(true)
  const [refreshing, setRefreshing] = useState(false)
  const [loadError, setLoadError] = useState('')
  const [category, setCategory] = useState<ServiceCategoryResponse | null>(null)
  const [skill, setSkill] = useState<TaskerSkillResponse | undefined>(undefined)
  const [certifications, setCertifications] = useState<CertificationDetailResponse[]>([])
  const [certTypeNameById, setCertTypeNameById] = useState<Map<string, string>>(new Map())
  const [openError, setOpenError] = useState('')

  /** Tai nhom dich vu, ho so ky nang, lich su nop va ten loai chung chi (de tra ten theo certificateTypeId). */
  const load = useCallback(async () => {
    setLoadError('')
    try {
      const [categoryList, skillList, certificationList] = await Promise.all([
        listServiceCategories(),
        getMySkills(),
        getMyCertifications(categoryId),
      ])
      setCategory(categoryList.find((c) => c.id === categoryId) ?? null)
      setSkill(skillList.find((s) => s.categoryId === categoryId))
      setCertifications(certificationList)
      listCertificateRequirements(categoryId)
        .then((list) => setCertTypeNameById(new Map(list.map((r) => [r.certificateTypeId, r.certificateTypeName]))))
        .catch(() => { /* chi mat dong "Loai chung chi" */ })
    } catch (error) {
      setLoadError(error instanceof ApiError ? error.message : 'Không tải được lịch sử nộp chứng chỉ.')
    }
  }, [categoryId])

  useFocusEffect(
    useCallback(() => {
      let active = true
      void load().finally(() => { if (active) setLoading(false) })
      return () => { active = false }
    }, [load]),
  )

  /** Keo de lam moi lich su nop. */
  async function handleRefresh() {
    setRefreshing(true)
    await load()
    setRefreshing(false)
  }

  /** Mo file chung chi (presigned URL, het han sau it phut) bang ung dung xem mac dinh cua may. */
  async function openFile(url: string) {
    setOpenError('')
    try {
      await Linking.openURL(url)
    } catch {
      setOpenError('Không mở được file chứng chỉ. Kéo xuống để tải lại rồi thử lại.')
    }
  }

  const priceRange = skill ? formatPriceRange(skill) : null

  return (
    <SafeAreaView style={styles.container} edges={['top', 'bottom', 'left', 'right']}>
      <ScrollView
        contentContainerStyle={styles.content}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={() => void handleRefresh()} colors={[colors.brand]} tintColor={colors.brand} />}
      >
        <View style={styles.header}>
          <Pressable onPress={() => navigation.goBack()} hitSlop={12} accessibilityLabel="Quay lại">
            <Feather name="arrow-left" size={24} color={colors.textTitle} />
          </Pressable>
          <Text style={styles.headerTitle}>Chi tiết kỹ năng</Text>
          <View style={styles.headerSpacer} />
        </View>
        {category ? <Text style={styles.subtitle}>{category.name}</Text> : null}

        {loading ? <ActivityIndicator size="large" color={colors.brand} /> : null}
        {loadError ? <Alert tone="danger" title="Không tải được dữ liệu">{loadError}</Alert> : null}
        {openError ? <Alert tone="danger" title="Không mở được file">{openError}</Alert> : null}

        {!loading && skill && (
          <Card>
            <View style={styles.cardGap}>
              <SkillStatusBadge skill={skill} />
              <DataRow label="Số năm kinh nghiệm" value={`${skill.yearsExperience} năm`} />
              {priceRange ? <DataRow label="Khoảng giá đã khai" value={priceRange} /> : null}
              {skill.verificationStatus === 'VERIFIED' && skill.verifiedAt ? (
                <DataRow label="Xác minh bởi" value={`TaskConnect · ${formatDate(skill.verifiedAt)}`} />
              ) : null}
            </View>
          </Card>
        )}

        {!loading && !loadError && (
          <>
            <Text style={styles.sectionLabel}>LỊCH SỬ NỘP CHỨNG CHỈ</Text>
            {certifications.length === 0 && <Text style={styles.mutedText}>Chưa có lần nộp nào.</Text>}
            {certifications.map((item) => {
              const certTypeName = certTypeNameById.get(item.certificateTypeId)
              return (
                <View key={item.id} style={styles.historyCard}>
                  <View style={styles.historyHeader}>
                    <Badge tone={CERTIFICATION_STATUS_TONE[item.status]} icon={CERTIFICATION_STATUS_ICON[item.status]}>
                      {CERTIFICATION_STATUS_LABEL[item.status]}
                    </Badge>
                    <View style={styles.dateRow}>
                      <Feather name="clock" size={13} color={colors.textMuted} />
                      <Text style={styles.mutedText}>{formatDate(item.submittedAt)}</Text>
                    </View>
                  </View>
                  <View style={styles.historyBody}>
                    {certTypeName ? <DataRow label="Loại chứng chỉ" value={certTypeName} /> : null}
                    {item.certificateNumber ? <DataRow label="Số hiệu chứng chỉ" value={item.certificateNumber} /> : null}
                    {item.issuingAuthority ? <DataRow label="Nơi cấp" value={item.issuingAuthority} /> : null}
                    {item.issuedDate ? <DataRow label="Ngày cấp" value={formatDate(item.issuedDate)} /> : null}
                    {item.expiryDate ? <DataRow label="Ngày hết hạn" value={formatDate(item.expiryDate)} /> : null}
                    {item.rejectionReason ? <Alert tone="danger" title="Lý do từ chối">{item.rejectionReason}</Alert> : null}
                    <Button variant="secondary" onPress={() => void openFile(item.fileViewUrl)}>Xem file chứng chỉ</Button>
                  </View>
                </View>
              )
            })}
          </>
        )}
      </ScrollView>
    </SafeAreaView>
  )
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: colors.bgApp },
  content: { padding: spacing.gutterMobile, gap: spacing.sp4, paddingBottom: spacing.sp10 },
  header: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  headerTitle: { fontFamily: typography.fontBold, fontSize: typography.h3.fontSize, lineHeight: typography.h3.lineHeight, letterSpacing: typography.h3.letterSpacing, color: colors.textTitle },
  headerSpacer: { width: 24 },
  subtitle: { fontFamily: typography.fontMedium, fontSize: typography.sm.fontSize, lineHeight: typography.sm.lineHeight, color: colors.textMuted, marginTop: -spacing.sp2 },
  cardGap: { gap: spacing.sp2 },
  sectionLabel: { fontFamily: typography.fontMedium, fontSize: typography.label.fontSize, color: colors.textMuted },
  mutedText: { fontFamily: typography.fontCore, fontSize: typography.sm.fontSize, lineHeight: typography.sm.lineHeight, color: colors.textMuted },

  historyCard: { backgroundColor: colors.surfaceCard, borderWidth: 2, borderColor: colors.border, borderRadius: radius.lg, overflow: 'hidden' },
  historyHeader: {
    flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center',
    paddingHorizontal: spacing.sp4, paddingVertical: spacing.sp3, backgroundColor: colors.bgSunken,
    borderBottomWidth: 1, borderBottomColor: colors.borderSubtle,
  },
  dateRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.sp1 },
  historyBody: { padding: spacing.sp4, gap: spacing.sp3 },

  dataRow: { flexDirection: 'row', justifyContent: 'space-between', gap: spacing.sp3 },
  dataLabel: { fontFamily: typography.fontMedium, fontSize: typography.sm.fontSize, lineHeight: typography.sm.lineHeight, color: colors.textMuted, flexShrink: 0 },
  dataValue: { fontFamily: typography.fontSemibold, fontSize: typography.sm.fontSize, lineHeight: typography.sm.lineHeight, color: colors.textBody, flex: 1, textAlign: 'right' },
})

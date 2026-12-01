import { useCallback, useEffect, useState } from 'react'
import { ActivityIndicator, Modal, StyleSheet, Switch, Text, View } from 'react-native'
import { Pressable } from '../../components/Pressable'
import { Feather } from '@expo/vector-icons'
import { changePassword, forgotPassword, listSessions, logout as logoutApi, resetPassword, revokeOtherSessions, revokeSession, updateLoginAlert, updateTwoFactor } from '../../api/auth'
import type { AuthSessionResponse, SecuritySettingsResponse } from '../../api/auth'
import { ApiError } from '../../api/client'
import { toast } from '../../stores/toastStore'
import { useAuthStore } from '../../stores/authStore'
import { Alert } from '../../components/Alert'
import { Badge } from '../../components/Badge'
import { Button } from '../../components/Button'
import { Card } from '../../components/Card'
import { TextField } from '../../components/TextField'
import { colors, radius, spacing, typography } from '../../theme/tokens'
import { EmailChangeModal } from './EmailChangeModal'

const PASSWORD_PATTERN = /^(?=.*[a-z])(?=.*[A-Z])(?=.*\d).{8,}$/
const APP_LABEL: Record<string, string> = { client: 'Web', mobile: 'Ứng dụng di động', admin: 'Trang quản trị' }

/** "vừa xong" / "12 phút trước" / ngay cu the - giong relativeTime() cua web SecurityTab.tsx. */
function relativeTime(iso: string): string {
  const diffMinutes = Math.round((Date.now() - new Date(iso).getTime()) / 60000)
  if (diffMinutes < 2) return 'vừa xong'
  if (diffMinutes < 60) return `${diffMinutes} phút trước`
  const hours = Math.round(diffMinutes / 60)
  if (hours < 24) return `${hours} giờ trước`
  const days = Math.round(hours / 24)
  if (days < 7) return `${days} ngày trước`
  return new Date(iso).toLocaleDateString('vi-VN')
}

interface SecuritySectionProps {
  security: SecuritySettingsResponse | null
  loadError: string
  onSecurityChange: (next: SecuritySettingsResponse) => void
}

/**
 * Cai dat -> Tai khoan & bao mat (mobile, port tu task-connect-fe/src/features/settings/SecurityTab.tsx, 2026-11-09):
 * email dang nhap (doi email qua EmailChangeModal - luong 4 buoc OTP nhu web, port 2026-11-11), doi mat khau, xac thuc hai lop qua email,
 * thiet bi dang dang nhap (dang xuat tung thiet bi / moi thiet bi khac).
 */
export function SecuritySection({ security, loadError, onSecurityChange }: SecuritySectionProps) {
  const logout = useAuthStore((state) => state.logout)

  const [showEmailModal, setShowEmailModal] = useState(false)
  // Doi/dat mat khau xong: hien dialog bao da bi dang xuat khoi moi thiet bi, bam xac nhan moi thuc su dang xuat may nay.
  const [passwordChangedNotice, setPasswordChangedNotice] = useState<string | null>(null)

  const [showPasswordForm, setShowPasswordForm] = useState(false)
  const [currentPassword, setCurrentPassword] = useState('')
  const [newPassword, setNewPassword] = useState('')
  const [confirmNewPassword, setConfirmNewPassword] = useState('')
  const [passwordErrors, setPasswordErrors] = useState<{ currentPassword?: string, newPassword?: string, confirm?: string }>({})
  const [passwordFormError, setPasswordFormError] = useState('')
  const [passwordBusy, setPasswordBusy] = useState(false)

  // Tai khoan Google chua co mat khau: "Quen mat khau" ngay tai day (gui ma toi email dang nhap, nhap ma + mat khau moi
  // inline) - AuthStack chi render khi chua dang nhap nen khong dung lai ForgotPassword/ResetPassword screen duoc.
  const [showResetForm, setShowResetForm] = useState(false)
  const [resetOtp, setResetOtp] = useState('')
  const [resetNewPassword, setResetNewPassword] = useState('')
  const [resetConfirm, setResetConfirm] = useState('')
  const [resetErrors, setResetErrors] = useState<{ otp?: string, newPassword?: string, confirm?: string }>({})
  const [resetFormError, setResetFormError] = useState('')
  const [resetInfo, setResetInfo] = useState('')
  const [resetBusy, setResetBusy] = useState(false)
  const [resendCooldown, setResendCooldown] = useState(0)

  useEffect(() => {
    if (resendCooldown === 0) return
    const timer = setTimeout(() => setResendCooldown((s) => s - 1), 1000)
    return () => clearTimeout(timer)
  }, [resendCooldown])

  const [loginAlertBusy, setLoginAlertBusy] = useState(false)

  const [twoFactorTarget, setTwoFactorTarget] = useState<boolean | null>(null)
  const [twoFactorPassword, setTwoFactorPassword] = useState('')
  const [twoFactorError, setTwoFactorError] = useState('')
  const [twoFactorBusy, setTwoFactorBusy] = useState(false)

  const [sessions, setSessions] = useState<AuthSessionResponse[]>([])
  const [sessionsLoading, setSessionsLoading] = useState(true)
  const [sessionsError, setSessionsError] = useState('')
  const [sessionBusyId, setSessionBusyId] = useState<string | null>(null)

  const loadSessions = useCallback(async () => {
    setSessionsLoading(true)
    setSessionsError('')
    try {
      setSessions(await listSessions())
    } catch (error) {
      setSessionsError(error instanceof ApiError ? error.message : 'Không tải được danh sách thiết bị.')
    } finally {
      setSessionsLoading(false)
    }
  }, [])

  useEffect(() => { void loadSessions() }, [loadSessions])

  /** Doi mat khau - backend thu hoi moi phien nen dang xuat ngay tren may nay. */
  async function handleChangePassword() {
    const next: typeof passwordErrors = {}
    if (!currentPassword) next.currentPassword = 'Nhập mật khẩu hiện tại.'
    if (!newPassword) next.newPassword = 'Nhập mật khẩu mới.'
    else if (!PASSWORD_PATTERN.test(newPassword)) next.newPassword = 'Cần ít nhất 8 ký tự, có chữ hoa, chữ thường và số.'
    if (!confirmNewPassword) next.confirm = 'Nhập lại mật khẩu mới.'
    else if (confirmNewPassword !== newPassword) next.confirm = 'Hai mật khẩu chưa khớp nhau.'
    setPasswordErrors(next)
    if (Object.keys(next).length > 0) return
    setPasswordFormError('')
    setPasswordBusy(true)
    try {
      await changePassword({ currentPassword, newPassword, confirmNewPassword })
      // Chua logout() o day: store ve null se go man hinh nay truoc khi dialog kip hien. Dang xuat khi bam xac nhan.
      setPasswordChangedNotice('Đã đổi mật khẩu')
    } catch (error) {
      setPasswordFormError(error instanceof ApiError ? error.message : 'Không đổi được mật khẩu. Kiểm tra mạng rồi thử lại.')
    } finally {
      setPasswordBusy(false)
    }
  }

  /** Bam xac nhan o dialog sau khi doi/dat mat khau: dang xuat may nay (backend da thu hoi moi phien) ve man dang nhap. */
  async function confirmPasswordChanged() {
    setPasswordChangedNotice(null)
    logout()
    await logoutApi()
  }

  /** Gui (hoac gui lai) ma dat lai mat khau toi email dang nhap. */
  async function handleSendResetCode() {
    if (!security) return
    setResetFormError('')
    setResetInfo('')
    setResetBusy(true)
    try {
      const response = await forgotPassword({ email: security.email })
      setResendCooldown(response.retryAfterSeconds)
      setShowResetForm(true)
      setResetInfo(`Đã gửi mã 6 số tới ${security.email}.`)
    } catch (error) {
      const message = error instanceof ApiError ? error.message : 'Không gửi được mã. Kiểm tra mạng rồi thử lại.'
      if (showResetForm) setResetFormError(message)
      else toast.danger(message)
    } finally {
      setResetBusy(false)
    }
  }

  /** Dat mat khau lan dau - backend thu hoi moi phien nen dang xuat ngay tren may nay (giong handleChangePassword). */
  async function handleResetPassword() {
    if (!security) return
    const next: typeof resetErrors = {}
    if (!/^\d{6}$/.test(resetOtp)) next.otp = 'Nhập đủ 6 chữ số.'
    if (!resetNewPassword) next.newPassword = 'Nhập mật khẩu mới.'
    else if (!PASSWORD_PATTERN.test(resetNewPassword)) next.newPassword = 'Cần ít nhất 8 ký tự, có chữ hoa, chữ thường và số.'
    if (!resetConfirm) next.confirm = 'Nhập lại mật khẩu mới.'
    else if (resetConfirm !== resetNewPassword) next.confirm = 'Hai mật khẩu chưa khớp nhau.'
    setResetErrors(next)
    if (Object.keys(next).length > 0) return
    setResetFormError('')
    setResetBusy(true)
    try {
      await resetPassword({ email: security.email, otp: resetOtp, newPassword: resetNewPassword, confirmNewPassword: resetConfirm })
      setPasswordChangedNotice('Đã đặt mật khẩu')
    } catch (error) {
      setResetFormError(error instanceof ApiError ? error.message : 'Không đặt được mật khẩu. Kiểm tra mạng rồi thử lại.')
    } finally {
      setResetBusy(false)
    }
  }

  function closeResetForm() {
    setShowResetForm(false)
    setResetOtp('')
    setResetNewPassword('')
    setResetConfirm('')
    setResetErrors({})
    setResetFormError('')
    setResetInfo('')
  }

  /** Bat/tat email canh bao dang nhap la - luu ngay, khong can xac nhan mat khau. */
  async function handleToggleLoginAlert(enabled: boolean) {
    setLoginAlertBusy(true)
    try {
      const next = await updateLoginAlert(enabled)
      onSecurityChange(next)
      toast.success(next.loginAlertEnabled ? 'Đã bật email cảnh báo đăng nhập lạ.' : 'Đã tắt email cảnh báo đăng nhập lạ.')
    } catch (error) {
      toast.danger(error instanceof ApiError ? error.message : 'Không lưu được. Kiểm tra mạng rồi thử lại.')
    } finally {
      setLoginAlertBusy(false)
    }
  }

  async function handleConfirmTwoFactor() {
    if (twoFactorTarget === null) return
    if (!twoFactorPassword) {
      setTwoFactorError('Nhập mật khẩu hiện tại.')
      return
    }
    setTwoFactorBusy(true)
    setTwoFactorError('')
    try {
      const next = await updateTwoFactor(twoFactorTarget, twoFactorPassword)
      onSecurityChange(next)
      setTwoFactorTarget(null)
      setTwoFactorPassword('')
      toast.success(next.twoFactorEnabled ? 'Đã bật xác thực hai lớp qua email.' : 'Đã tắt xác thực hai lớp.')
    } catch (error) {
      setTwoFactorError(error instanceof ApiError ? error.message : 'Không lưu được. Kiểm tra mạng rồi thử lại.')
    } finally {
      setTwoFactorBusy(false)
    }
  }

  async function handleRevoke(session: AuthSessionResponse) {
    setSessionBusyId(session.sessionId)
    try {
      await revokeSession(session.sessionId)
      setSessions((prev) => prev.filter((s) => s.sessionId !== session.sessionId))
      toast.success(`Đã đăng xuất ${session.deviceLabel}.`)
    } catch (error) {
      toast.danger(error instanceof ApiError ? error.message : 'Không đăng xuất được thiết bị.')
      void loadSessions()
    } finally {
      setSessionBusyId(null)
    }
  }

  async function handleRevokeOthers() {
    setSessionBusyId('others')
    try {
      const count = await revokeOtherSessions()
      setSessions((prev) => prev.filter((s) => s.current))
      toast.success(count > 0 ? `Đã đăng xuất ${count} thiết bị khác.` : 'Không có thiết bị nào khác đang đăng nhập.')
    } catch (error) {
      toast.danger(error instanceof ApiError ? error.message : 'Không đăng xuất được các thiết bị khác.')
    } finally {
      setSessionBusyId(null)
    }
  }

  const hasPassword = security?.hasPassword ?? true
  const otherSessions = sessions.filter((s) => !s.current)

  return (
    <View style={styles.gap}>
      {loadError ? <Alert tone="danger" title="Không tải được thông tin bảo mật">{loadError}</Alert> : null}

      <Card>
        <View style={styles.gap}>
          <Text style={styles.cardTitle}>Thông tin đăng nhập</Text>
          <View style={styles.smallGap}>
            <Text style={styles.label}>Email đăng nhập</Text>
            <Text style={styles.value}>{security?.email ?? '—'}</Text>
            <Text style={styles.hint}>Nhận biên nhận thanh toán, mã đăng nhập và thông báo bảo mật.</Text>
            <Button variant="secondary" disabled={!security} onPress={() => setShowEmailModal(true)}>Đổi email</Button>
          </View>

          <View style={styles.divider} />

          {showResetForm && !hasPassword
            ? (
                <View style={styles.gap}>
                  <Text style={styles.label}>Đặt mật khẩu</Text>
                  {resetInfo && !resetFormError ? <Alert tone="info" title="Đã gửi mã">{resetInfo}</Alert> : null}
                  {resetFormError ? <Alert tone="danger" title="Không đặt được mật khẩu">{resetFormError}</Alert> : null}
                  <TextField label="Mã xác minh" keyboardType="number-pad" maxLength={6} value={resetOtp} onChangeText={(v) => setResetOtp(v.replace(/\D/g, '').slice(0, 6))} error={resetErrors.otp} editable={!resetBusy} />
                  <TextField label="Mật khẩu mới" isPassword value={resetNewPassword} onChangeText={setResetNewPassword} error={resetErrors.newPassword} editable={!resetBusy} />
                  <TextField label="Nhập lại mật khẩu mới" isPassword value={resetConfirm} onChangeText={setResetConfirm} error={resetErrors.confirm} editable={!resetBusy} />
                  <Button onPress={() => void handleResetPassword()} loading={resetBusy}>Đặt mật khẩu</Button>
                  <Button variant="ghost" disabled={resetBusy || resendCooldown > 0} onPress={() => void handleSendResetCode()}>
                    {resendCooldown > 0 ? `Gửi lại mã (${resendCooldown}s)` : 'Gửi lại mã'}
                  </Button>
                  <Button variant="ghost" disabled={resetBusy} onPress={closeResetForm}>Huỷ</Button>
                </View>
              )
            : !showPasswordForm
            ? (
                <View style={styles.smallGap}>
                  <Text style={styles.label}>Mật khẩu</Text>
                  {hasPassword
                    ? <Text style={styles.value}>••••••••••</Text>
                    : (
                        <View style={styles.inlineRow}>
                          <Text style={styles.value}>Chưa đặt</Text>
                          <Badge tone="neutral">Đăng nhập bằng Google</Badge>
                        </View>
                      )}
                  {hasPassword
                    ? <Button variant="secondary" onPress={() => setShowPasswordForm(true)}>Đổi mật khẩu</Button>
                    : (
                        <>
                          <Text style={styles.hint}>Bấm "Quên mật khẩu" để nhận mã qua email và đặt mật khẩu. Đặt xong bạn sẽ phải đăng nhập lại trên mọi thiết bị.</Text>
                          <Button variant="secondary" disabled={!security} loading={resetBusy} onPress={() => void handleSendResetCode()}>Quên mật khẩu</Button>
                        </>
                      )}
                </View>
              )
            : (
                <View style={styles.gap}>
                  {passwordFormError ? <Alert tone="danger" title="Không đổi được mật khẩu">{passwordFormError}</Alert> : null}
                  <TextField label="Mật khẩu hiện tại" isPassword value={currentPassword} onChangeText={setCurrentPassword} error={passwordErrors.currentPassword} editable={!passwordBusy} />
                  <TextField label="Mật khẩu mới" isPassword value={newPassword} onChangeText={setNewPassword} error={passwordErrors.newPassword} editable={!passwordBusy} />
                  <TextField label="Nhập lại mật khẩu mới" isPassword value={confirmNewPassword} onChangeText={setConfirmNewPassword} error={passwordErrors.confirm} editable={!passwordBusy} />
                  <Button onPress={() => void handleChangePassword()} loading={passwordBusy}>Cập nhật mật khẩu</Button>
                  <Button variant="ghost" disabled={passwordBusy} onPress={() => { setShowPasswordForm(false); setPasswordErrors({}); setPasswordFormError('') }}>Huỷ</Button>
                </View>
              )}

          <View style={styles.divider} />

          <View style={styles.switchRow}>
            <View style={styles.flex1}>
              <Text style={styles.value}>Xác thực hai lớp qua email</Text>
              <Text style={styles.hint}>
                {hasPassword
                  ? 'Mỗi lần đăng nhập bằng mật khẩu phải nhập thêm mã 6 số gửi tới email.'
                  : 'Tài khoản chỉ đăng nhập bằng Google — không cần thêm lớp này.'}
              </Text>
            </View>
            <Switch
              value={security?.twoFactorEnabled ?? false}
              disabled={!security || !hasPassword}
              onValueChange={(value) => { setTwoFactorTarget(value); setTwoFactorPassword(''); setTwoFactorError('') }}
              trackColor={{ true: colors.brand, false: colors.border }}
            />
          </View>

          <View style={styles.switchRow}>
            <View style={styles.flex1}>
              <Text style={styles.value}>Email cảnh báo khi có đăng nhập lạ</Text>
              <Text style={styles.hint}>Gửi email khi tài khoản được đăng nhập từ thiết bị chưa từng dùng — cả đăng nhập bằng mật khẩu và Google.</Text>
            </View>
            <Switch
              value={security?.loginAlertEnabled ?? false}
              disabled={!security || loginAlertBusy}
              onValueChange={(value) => void handleToggleLoginAlert(value)}
              trackColor={{ true: colors.brand, false: colors.border }}
            />
          </View>
        </View>
      </Card>

      <Card>
        <View style={styles.gap}>
          <View>
            <Text style={styles.cardTitle}>Thiết bị đang đăng nhập</Text>
            <Text style={styles.hint}>Thấy thiết bị lạ? Đăng xuất nó rồi đổi mật khẩu.</Text>
          </View>
          {sessionsError ? <Alert tone="danger" title="Không tải được thiết bị">{sessionsError}</Alert> : null}
          {sessionsLoading && sessions.length === 0 ? <ActivityIndicator color={colors.brand} /> : null}
          {sessions.map((session) => (
            // Ten thiet bi/meta chiem tron chieu ngang con lai (khong con badge/nut ben phai) - ten dai nhu
            // "2201117TG (Android 13)" hay "Chrome · Windows" tu xuong dong thay vi bi cat "...".
            <View key={session.sessionId} style={styles.sessionRow}>
              <View style={[styles.sessionIcon, session.current && styles.sessionIconCurrent]}>
                <Feather name={session.deviceType === 'MOBILE' ? 'smartphone' : 'monitor'} size={18} color={session.current ? colors.brandStrong : colors.textMuted} />
              </View>
              <View style={[styles.flex1, styles.sessionBody]}>
                <Text style={styles.value} numberOfLines={2}>{session.deviceLabel}</Text>
                <Text style={styles.hint}>
                  {[session.app ? APP_LABEL[session.app] ?? session.app : null, session.current ? 'đang dùng' : `hoạt động ${relativeTime(session.lastActiveAt)}`].filter(Boolean).join(' · ')}
                </Text>
                {session.ipAddress ? <Text style={styles.hint} numberOfLines={1}>IP {session.ipAddress}</Text> : null}
                <View style={styles.sessionAction}>
                  {session.current
                    ? <Badge tone="success" icon="check">Máy này</Badge>
                    : (
                        <Pressable hitSlop={8} disabled={sessionBusyId !== null} onPress={() => void handleRevoke(session)}>
                          {sessionBusyId === session.sessionId
                            ? <ActivityIndicator size="small" color={colors.brand} />
                            : <Text style={[styles.linkDanger, sessionBusyId !== null && styles.linkDisabled]}>Đăng xuất thiết bị này</Text>}
                        </Pressable>
                      )}
                </View>
              </View>
            </View>
          ))}
          {otherSessions.length > 0
            ? <Button variant="secondary" disabled={sessionBusyId !== null} onPress={() => void handleRevokeOthers()}>Đăng xuất tất cả thiết bị khác</Button>
            : !sessionsLoading && sessions.length > 0 ? <Text style={styles.hint}>Chỉ có máy này đang đăng nhập.</Text> : null}
        </View>
      </Card>

      <Modal visible={passwordChangedNotice !== null} transparent animationType="fade" onRequestClose={() => void confirmPasswordChanged()}>
        <View style={styles.overlay}>
          <View style={styles.modal}>
            <Text style={styles.cardTitle}>{passwordChangedNotice}</Text>
            <Text style={styles.hint}>Bạn đã được đăng xuất khỏi tất cả thiết bị. Hãy đăng nhập lại bằng mật khẩu mới.</Text>
            <Button onPress={() => void confirmPasswordChanged()}>Đăng nhập lại</Button>
          </View>
        </View>
      </Modal>

      <EmailChangeModal
        visible={showEmailModal}
        currentEmail={security?.email ?? ''}
        onClose={() => setShowEmailModal(false)}
        onChanged={(newEmail) => {
          if (security) onSecurityChange({ ...security, email: newEmail })
          toast.success('Đã đổi email thành công.')
        }}
      />

      <Modal visible={twoFactorTarget !== null} transparent animationType="fade" onRequestClose={() => !twoFactorBusy && setTwoFactorTarget(null)}>
        <View style={styles.overlay}>
          <View style={styles.modal}>
            <Text style={styles.cardTitle}>{twoFactorTarget ? 'Bật xác thực hai lớp' : 'Tắt xác thực hai lớp'}</Text>
            <Text style={styles.hint}>
              {twoFactorTarget ? 'Lần đăng nhập tới, sau mật khẩu bạn sẽ được hỏi mã 6 số gửi qua email.' : 'Tài khoản sẽ chỉ còn được bảo vệ bằng mật khẩu.'}
            </Text>
            <TextField label="Mật khẩu hiện tại" isPassword value={twoFactorPassword} onChangeText={setTwoFactorPassword} error={twoFactorError || undefined} editable={!twoFactorBusy} />
            <Button variant={twoFactorTarget ? 'primary' : 'danger'} onPress={() => void handleConfirmTwoFactor()} loading={twoFactorBusy}>{twoFactorTarget ? 'Bật' : 'Tắt'}</Button>
            <Button variant="ghost" disabled={twoFactorBusy} onPress={() => setTwoFactorTarget(null)}>Huỷ</Button>
          </View>
        </View>
      </Modal>
    </View>
  )
}

const styles = StyleSheet.create({
  gap: { gap: spacing.sp4 },
  smallGap: { gap: spacing.sp2 },
  flex1: { flex: 1 },
  cardTitle: { fontFamily: typography.fontBold, fontSize: typography.bodyLg.fontSize, lineHeight: typography.bodyLg.lineHeight, color: colors.textTitle },
  label: { fontFamily: typography.fontMedium, fontSize: typography.sm.fontSize, lineHeight: typography.sm.lineHeight, color: colors.textMuted },
  value: { fontFamily: typography.fontSemibold, fontSize: typography.body.fontSize, lineHeight: typography.body.lineHeight, color: colors.textBody },
  hint: { fontFamily: typography.fontCore, fontSize: typography.xs.fontSize, lineHeight: typography.xs.lineHeight, color: colors.textMuted, marginTop: 2 },
  divider: { borderTopWidth: 1, borderTopColor: colors.borderSubtle },
  switchRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.sp3 },
  inlineRow: { flexDirection: 'row', alignItems: 'center', flexWrap: 'wrap', gap: spacing.sp2 },
  sessionRow: { flexDirection: 'row', alignItems: 'flex-start', gap: spacing.sp3, paddingTop: spacing.sp3, borderTopWidth: 1, borderTopColor: colors.borderSubtle },
  sessionBody: { gap: 2 },
  sessionAction: { flexDirection: 'row', marginTop: spacing.sp2 },
  linkDanger: { fontFamily: typography.fontSemibold, fontSize: typography.sm.fontSize, lineHeight: typography.sm.lineHeight, color: colors.danger },
  linkDisabled: { color: colors.textFaint },
  sessionIcon: { width: 36, height: 36, borderRadius: radius.md, backgroundColor: colors.bgSunken, alignItems: 'center', justifyContent: 'center' },
  sessionIconCurrent: { backgroundColor: colors.brandTint },
  overlay: { flex: 1, backgroundColor: 'rgba(0,0,0,0.5)', justifyContent: 'center', padding: spacing.gutterMobile },
  modal: { backgroundColor: colors.surfaceCard, borderRadius: radius.lg, padding: spacing.sp5, gap: spacing.sp3 },
})

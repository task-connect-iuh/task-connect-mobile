import { useEffect, useState } from 'react'
import { ScrollView, StyleSheet, Text, View } from 'react-native'
import { Pressable } from '../../components/Pressable'
import { SafeAreaView } from 'react-native-safe-area-context'
import { useRoute } from '@react-navigation/native'
import type { RouteProp } from '@react-navigation/native'
import { getSecuritySettings } from '../../api/auth'
import type { SecuritySettingsResponse } from '../../api/auth'
import { ApiError } from '../../api/client'
import { KeyboardSafeView } from '../../components/KeyboardSafeView'
import { colors, radius, spacing, typography } from '../../theme/tokens'
import type { SettingsParams } from '../../app/navigation/types'
import { PersonalInfoSection } from './PersonalInfoSection'
import { SecuritySection } from './SecuritySection'

type Tab = 'personal' | 'security'

/**
 * Cai dat tai khoan (mobile, doi ung SettingsPage.tsx web, 2026-11-09): mo tu ProfileScreen (nut "Sua thong tin" /
 * hang "Cai dat"). 2 tab dang segmented: Thong tin ca nhan va Tai khoan & bao mat. Dang ky o ca PosterStack lan
 * TaskerStack vi dung chung cho 2 vai tro.
 */
export function SettingsScreen() {
  const route = useRoute<RouteProp<{ Settings: SettingsParams }, 'Settings'>>()
  const [tab, setTab] = useState<Tab>(route.params?.tab ?? 'personal')
  const [security, setSecurity] = useState<SecuritySettingsResponse | null>(null)
  const [securityError, setSecurityError] = useState('')

  useEffect(() => {
    let cancelled = false
    getSecuritySettings()
      .then((response) => { if (!cancelled) setSecurity(response) })
      .catch((error) => { if (!cancelled) setSecurityError(error instanceof ApiError ? error.message : 'Không tải được thông tin bảo mật.') })
    return () => { cancelled = true }
  }, [])

  return (
    <SafeAreaView style={styles.flex} edges={['bottom', 'left', 'right']}>
      <KeyboardSafeView>
        <ScrollView automaticallyAdjustKeyboardInsets keyboardShouldPersistTaps="handled" contentContainerStyle={styles.content}>
          <View style={styles.track}>
            {([
              { value: 'personal' as const, label: 'Thông tin cá nhân' },
              { value: 'security' as const, label: 'Tài khoản & bảo mật' },
            ]).map((item) => {
              const on = tab === item.value
              return (
                <Pressable
                  key={item.value}
                  onPress={() => setTab(item.value)}
                  accessibilityRole="tab"
                  accessibilityState={{ selected: on }}
                  style={[styles.seg, on && styles.segOn]}
                >
                  <Text style={[styles.segText, on && styles.segTextOn]} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.85}>{item.label}</Text>
                </Pressable>
              )
            })}
          </View>

          {tab === 'personal'
            ? <PersonalInfoSection security={security} focusAddress={route.params?.focusField === 'address'} />
            : <SecuritySection security={security} loadError={securityError} onSecurityChange={setSecurity} />}
        </ScrollView>
      </KeyboardSafeView>
    </SafeAreaView>
  )
}

const styles = StyleSheet.create({
  flex: { flex: 1, backgroundColor: colors.bgApp },
  content: { padding: spacing.gutterMobile, gap: spacing.sp4 },
  track: { flexDirection: 'row', padding: spacing.sp1, borderRadius: radius.pill, backgroundColor: colors.bgSunken },
  seg: { flex: 1, minHeight: spacing.controlH - 4, alignItems: 'center', justifyContent: 'center', paddingHorizontal: spacing.sp2, borderRadius: radius.pill },
  segOn: { backgroundColor: colors.brand },
  segText: { fontFamily: typography.fontSemibold, fontSize: typography.sm.fontSize, lineHeight: typography.sm.lineHeight, color: colors.textMuted },
  segTextOn: { color: colors.textOnBrand },
})

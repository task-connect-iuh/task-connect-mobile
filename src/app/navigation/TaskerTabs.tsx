import { createBottomTabNavigator } from '@react-navigation/bottom-tabs'
import { StyleSheet, Text, View } from 'react-native'
import { logout as logoutApi } from '../../api/auth'
import { Button } from '../../components/Button'
import { useAuthStore } from '../../stores/authStore'
import { colors, spacing, typography } from '../../theme/tokens'
import type { TaskerTabParamList } from './types'

const Tab = createBottomTabNavigator<TaskerTabParamList>()

/** Man hinh tam - chi de xac nhan khung dieu huong theo vai tro hoat dong duoc. Cac man
 *  hinh nghiep vu thuc cua feature "tasker" (tim + ung tuyen viec) lam sau. */
function TaskerHomeScreen() {
  const session = useAuthStore((state) => state.session)
  const setActiveRole = useAuthStore((state) => state.setActiveRole)
  const logout = useAuthStore((state) => state.logout)
  const hasPosterRole = session?.account.roles.includes('poster')

  async function handleLogout() {
    logout()
    await logoutApi()
  }

  return (
    <View style={styles.container}>
      <Text style={styles.title}>Tổng quan Tasker</Text>
      <Text style={styles.subtitle}>Khung điều hướng vai trò Tasker - màn hình nghiệp vụ thật chưa có.</Text>

      {hasPosterRole ? (
        <Button onPress={() => setActiveRole('poster')} variant="ghost">Chuyển sang Task Poster</Button>
      ) : null}

      <Button onPress={handleLogout} variant="danger">Đăng xuất</Button>
    </View>
  )
}

export function TaskerTabs() {
  return (
    <Tab.Navigator
      screenOptions={{
        tabBarActiveTintColor: colors.brand,
        tabBarInactiveTintColor: colors.textFaint,
        tabBarStyle: { backgroundColor: colors.surfaceCard, borderTopColor: colors.border },
        headerStyle: { backgroundColor: colors.brandDeep },
        headerTintColor: colors.onDeep,
        headerTitleStyle: { fontFamily: typography.fontSemibold },
      }}
    >
      <Tab.Screen name="TaskerHome" component={TaskerHomeScreen} options={{ title: 'Tổng quan' }} />
    </Tab.Navigator>
  )
}

const styles = StyleSheet.create({
  container: { flex: 1, justifyContent: 'center', backgroundColor: colors.bgApp, padding: spacing.gutterMobile, gap: spacing.sp4 },
  title: { fontFamily: typography.fontBlack, fontSize: typography.h2.fontSize, color: colors.textTitle },
  subtitle: { fontFamily: typography.fontCore, fontSize: typography.body.fontSize, color: colors.textMuted },
})

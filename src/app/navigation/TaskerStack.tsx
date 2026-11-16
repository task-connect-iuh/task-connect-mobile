import { createNativeStackNavigator } from '@react-navigation/native-stack'
import { TaskerTabs } from './TaskerTabs'
import { TaskerMyJobDetailScreen } from '../../features/tasker/screens/TaskerMyJobDetailScreen'
import { ChatDetailScreen } from '../../features/chat/screens/ChatDetailScreen'
import { KycScreen } from '../../features/kyc/screens/KycScreen'
import { TaskerSkillsScreen } from '../../features/tasker/screens/TaskerSkillsScreen'
import { TaskerSkillFormScreen } from '../../features/tasker/screens/TaskerSkillFormScreen'
import { TaskerSkillDetailScreen } from '../../features/tasker/screens/TaskerSkillDetailScreen'
import { NotificationsScreen } from '../../features/notifications/screens/NotificationsScreen'
import { TaskerJobDetailScreen } from '../../features/tasker/screens/TaskerJobDetailScreen'
import { TaskerEarningsScreen } from '../../features/tasker/screens/TaskerEarningsScreen'
import { TaskerBankLinkScreen } from '../../features/tasker/screens/TaskerBankLinkScreen'
import { colors, typography } from '../../theme/tokens'
import { SettingsScreen } from '../../features/settings/SettingsScreen'
import type { TaskerStackParamList } from './types'

const Stack = createNativeStackNavigator<TaskerStackParamList>()

export function TaskerStack() {
  return (
    <Stack.Navigator screenOptions={{ headerShown: false }}>
      <Stack.Screen name="TaskerTabs" component={TaskerTabs} />
      <Stack.Screen name="TaskerMyJobDetail" component={TaskerMyJobDetailScreen} />
      <Stack.Screen name="TaskerJobDetail" component={TaskerJobDetailScreen} />
      <Stack.Screen
        name="Notifications"
        component={NotificationsScreen}
        options={{
          headerShown: true,
          title: 'Thông báo',
          headerStyle: { backgroundColor: colors.bgApp },
          headerShadowVisible: false,
          headerTintColor: colors.textTitle,
          headerTitleStyle: { fontFamily: typography.fontBold, fontSize: typography.h3.fontSize },
        }}
      />
      <Stack.Screen
        name="ChatDetail"
        component={ChatDetailScreen}
        options={{ headerShown: false }}
      />
      <Stack.Screen name="TaskerKyc" component={KycScreen} />
      <Stack.Screen name="TaskerSkills" component={TaskerSkillsScreen} />
      <Stack.Screen name="TaskerSkillForm" component={TaskerSkillFormScreen} />
      <Stack.Screen name="TaskerSkillDetail" component={TaskerSkillDetailScreen} />
      <Stack.Screen name="TaskerEarnings" component={TaskerEarningsScreen} />
      <Stack.Screen name="TaskerBankLink" component={TaskerBankLinkScreen} />
      <Stack.Screen
        name="Settings"
        component={SettingsScreen}
        options={{
          headerShown: true,
          title: 'Cài đặt',
          headerStyle: { backgroundColor: colors.bgApp },
          headerShadowVisible: false,
          headerTintColor: colors.textTitle,
          headerTitleStyle: { fontFamily: typography.fontBold, fontSize: typography.h3.fontSize },
        }}
      />
    </Stack.Navigator>
  )
}

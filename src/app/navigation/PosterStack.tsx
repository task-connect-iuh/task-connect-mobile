import { createNativeStackNavigator } from '@react-navigation/native-stack'
import { PosterTabs } from './PosterTabs'
import { PosterTaskDetailScreen } from '../../features/poster/screens/PosterTaskDetailScreen'
import { PosterEscrowPaymentScreen } from '../../features/poster/screens/PosterEscrowPaymentScreen'
import { PosterSuggestedTaskersScreen } from '../../features/poster/screens/PosterSuggestedTaskersScreen'
import { ChatDetailScreen } from '../../features/chat/screens/ChatDetailScreen'
import { NotificationsScreen } from '../../features/notifications/screens/NotificationsScreen'
import { PosterPostTaskScreen } from '../../features/poster/screens/PosterPostTaskScreen'
import { colors, typography } from '../../theme/tokens'
import { SettingsScreen } from '../../features/settings/SettingsScreen'
import type { PosterStackParamList } from './types'

const Stack = createNativeStackNavigator<PosterStackParamList>()

export function PosterStack() {
  return (
    <Stack.Navigator screenOptions={{ headerShown: false }}>
      <Stack.Screen name="PosterTabs" component={PosterTabs} />
      <Stack.Screen name="PosterTaskDetail" component={PosterTaskDetailScreen} />
      <Stack.Screen name="PosterEscrowPayment" component={PosterEscrowPaymentScreen} />
      <Stack.Screen name="PosterSuggestedTaskers" component={PosterSuggestedTaskersScreen} />
      <Stack.Screen name="PosterPostTask" component={PosterPostTaskScreen} />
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

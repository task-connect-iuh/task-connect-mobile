import { Feather } from '@expo/vector-icons'
import { createBottomTabNavigator } from '@react-navigation/bottom-tabs'
import { HeaderBell } from '../../components/HeaderBell'
import { ProfileScreen } from '../../features/profile/screens/ProfileScreen'
import { PosterMyTasksScreen } from '../../features/poster/screens/PosterMyTasksScreen'
import { InboxScreen } from '../../features/chat/screens/InboxScreen'
import { useChatStore } from '../../stores/chatStore'
import { useChatUnreadSync } from '../../hooks/useChatUnreadSync'
import { useJobsBadgeSync } from '../../hooks/useJobsBadgeSync'
import { useNotificationSocket } from '../../hooks/useNotificationSocket'
import { usePendingNotificationTarget } from '../../hooks/usePendingNotificationTarget'
import { useJobsBadgeStore } from '../../stores/jobsBadgeStore'
import { colors, spacing, typography } from '../../theme/tokens'
import { AppTabBar } from './AppTabBar'
import { PosterHomeScreen } from '../../features/home/screens/PosterHomeScreen'
import type { PosterTabParamList } from './types'

const Tab = createBottomTabNavigator<PosterTabParamList>()

/** Tab giua chi la nut hanh dong "Dang viec" (tabPress mo man trong stack), khong bao gio render noi dung. */
function PostActionPlaceholder() {
  return null
}

export function PosterTabs() {
  useChatUnreadSync()
  const chatUnreadCount = useChatStore((state) => state.totalUnreadCount)
  useJobsBadgeSync('poster')
  useNotificationSocket()
  usePendingNotificationTarget('poster')
  const jobsNeedsActionCount = useJobsBadgeStore((state) => state.needsActionCount)

  return (
    <Tab.Navigator
      tabBar={(props) => <AppTabBar {...props} />}
      screenOptions={{
        headerStyle: { backgroundColor: colors.bgApp },
        headerShadowVisible: false,
        headerTintColor: colors.textTitle,
        headerTitleStyle: { fontFamily: typography.fontBold, fontSize: typography.h2.fontSize },
        headerTitleAlign: 'left',
        headerRight: () => <HeaderBell />,
      }}
    >
      <Tab.Screen
        name="PosterHome"
        component={PosterHomeScreen}
        options={{ title: 'Tổng quan', headerShown: false, tabBarIcon: ({ color, size }) => <Feather name="home" color={color} size={size} /> }}
      />
      <Tab.Screen
        name="PosterMyTasks"
        component={PosterMyTasksScreen}
        options={{
          title: 'Công việc',
          tabBarIcon: ({ color, size }) => <Feather name="list" color={color} size={size} />,
          tabBarBadge: jobsNeedsActionCount > 0 ? jobsNeedsActionCount : undefined,
        }}
      />
      <Tab.Screen
        name="PosterPost"
        component={PostActionPlaceholder}
        listeners={({ navigation }) => ({
          tabPress: (e) => {
            e.preventDefault()
            ;(navigation as any).navigate('PosterPostTask')
          },
        })}
        options={{ title: 'Đăng việc', headerShown: false, tabBarIcon: ({ color, size }) => <Feather name="plus" color={color} size={size} /> }}
      />
      <Tab.Screen
        name="Inbox"
        component={InboxScreen}
        options={{
          title: 'Tin nhắn',
          tabBarIcon: ({ color, size }) => <Feather name="message-square" color={color} size={size} />,
          tabBarBadge: chatUnreadCount > 0 ? chatUnreadCount : undefined,
        }}
      />
      <Tab.Screen
        name="Profile"
        component={ProfileScreen}
        options={{ title: 'Hồ sơ', tabBarIcon: ({ color, size }) => <Feather name="user" color={color} size={size} /> }}
      />
    </Tab.Navigator>
  )
}

import { Feather } from '@expo/vector-icons'
import { createBottomTabNavigator } from '@react-navigation/bottom-tabs'
import { HeaderBell } from '../../components/HeaderBell'
import { Badge } from '../../components/Badge'
import { ProfileScreen } from '../../features/profile/screens/ProfileScreen'
import { TaskerFeedScreen } from '../../features/tasker/screens/TaskerFeedScreen'
import { TaskerMyJobsScreen } from '../../features/tasker/screens/TaskerMyJobsScreen'
import { InboxScreen } from '../../features/chat/screens/InboxScreen'
import { useChatStore } from '../../stores/chatStore'
import { useChatUnreadSync } from '../../hooks/useChatUnreadSync'
import { useJobsBadgeSync } from '../../hooks/useJobsBadgeSync'
import { useNotificationSocket } from '../../hooks/useNotificationSocket'
import { usePendingNotificationTarget } from '../../hooks/usePendingNotificationTarget'
import { useProfileBadgeSync } from '../../hooks/useProfileBadgeSync'
import { profileNeedsActionReason } from '../../features/tasker/profileNeedsAction'
import { useJobsBadgeStore } from '../../stores/jobsBadgeStore'
import { useProfileBadgeStore } from '../../stores/profileBadgeStore'
import { colors, spacing, typography } from '../../theme/tokens'
import { AppTabBar } from './AppTabBar'
import { TaskerHomeScreen } from '../../features/home/screens/TaskerHomeScreen'
import type { TaskerTabParamList } from './types'

const Tab = createBottomTabNavigator<TaskerTabParamList>()

export function TaskerTabs() {
  useChatUnreadSync()
  const chatUnreadCount = useChatStore((state) => state.totalUnreadCount)
  useJobsBadgeSync('tasker')
  useNotificationSocket()
  usePendingNotificationTarget('tasker')
  const jobsNeedsActionCount = useJobsBadgeStore((state) => state.needsActionCount)
  useProfileBadgeSync()
  const profileNeedsAction = useProfileBadgeStore((state) => profileNeedsActionReason(state.kycStatus, state.skills))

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
        name="TaskerHome"
        component={TaskerHomeScreen}
        options={{ title: 'Tổng quan', headerShown: false, tabBarIcon: ({ color, size }) => <Feather name="home" color={color} size={size} /> }}
      />
      <Tab.Screen
        name="TaskerFeed"
        component={TaskerFeedScreen}
        options={{ title: 'Tìm việc', tabBarIcon: ({ color, size }) => <Feather name="search" color={color} size={size} /> }}
      />
      <Tab.Screen
        name="TaskerMyJobs"
        component={TaskerMyJobsScreen}
        options={{
          title: 'Công việc',
          tabBarIcon: ({ color, size }) => <Feather name="list" color={color} size={size} />,
          tabBarBadge: jobsNeedsActionCount > 0 ? jobsNeedsActionCount : undefined,
        }}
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
        options={{
          title: 'Hồ sơ',
          tabBarIcon: ({ color, size }) => <Feather name="user" color={color} size={size} />,
          // "!" khi con viec KYC/ky nang phai lam - cung logic badge tab Ho so o web (AppShell.tsx).
          tabBarBadge: profileNeedsAction ? '!' : undefined,
          tabBarAccessibilityLabel: profileNeedsAction ? `Hồ sơ, ${profileNeedsAction}` : undefined,
        }}
      />
    </Tab.Navigator>
  )
}

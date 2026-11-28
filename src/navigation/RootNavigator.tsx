import { Ionicons } from '@expo/vector-icons';
import { createBottomTabNavigator } from '@react-navigation/bottom-tabs';
import { createStaticNavigation, type StaticParamList } from '@react-navigation/native';
import { createNativeStackNavigator } from '@react-navigation/native-stack';
import type { ComponentProps } from 'react';
import { C } from '../components/ui';
import { useIsAdmin, useIsIno, useIsOfficer, useIsSignedOut, useIsStudent } from '../lib/auth';

import LoginScreen from '../screens/auth/LoginScreen';
import RegisterScreen from '../screens/auth/RegisterScreen';
import AdminInfoScreen from '../screens/common/AdminInfoScreen';
import ProfileScreen from '../screens/common/ProfileScreen';
import RequestChatScreen from '../screens/common/RequestChatScreen';
import InboxScreen from '../screens/ino/InboxScreen';
import InoRequestScreen from '../screens/ino/InoRequestScreen';
import ScanScreen from '../screens/officer/ScanScreen';
import VerifyResultScreen from '../screens/officer/VerifyResultScreen';
import NewRequestScreen from '../screens/student/NewRequestScreen';
import StudentHomeScreen from '../screens/student/StudentHomeScreen';
import StudentRequestScreen from '../screens/student/StudentRequestScreen';

type IconName = ComponentProps<typeof Ionicons>['name'];
function tabIcon(name: IconName) {
  function TabIcon({ color, size }: { color: string; size: number }) {
    return <Ionicons name={name} color={color} size={size} />;
  }
  return TabIcon;
}

const header = {
  headerStyle: { backgroundColor: C.card },
  headerTintColor: C.primary,
  headerTitleStyle: { fontWeight: '700' as const, color: C.text },
};

const tabOptions = {
  ...header,
  tabBarActiveTintColor: C.primary,
  tabBarInactiveTintColor: C.muted,
};

// ---------- Bottom tabs, one set per role ----------
const StudentTabs = createBottomTabNavigator({
  screenOptions: tabOptions,
  screens: {
    MyRequests: {
      screen: StudentHomeScreen,
      options: { title: 'My Verifications', tabBarLabel: 'Requests', tabBarIcon: tabIcon('document-text-outline') },
    },
    StudentProfile: {
      screen: ProfileScreen,
      options: { title: 'Profile', tabBarIcon: tabIcon('person-circle-outline') },
    },
  },
});

const InoTabs = createBottomTabNavigator({
  screenOptions: tabOptions,
  screens: {
    Inbox: {
      screen: InboxScreen,
      options: { title: 'Verification Inbox', tabBarLabel: 'Inbox', tabBarIcon: tabIcon('file-tray-full-outline') },
    },
    InoProfile: {
      screen: ProfileScreen,
      options: { title: 'Profile', tabBarIcon: tabIcon('person-circle-outline') },
    },
  },
});

const OfficerTabs = createBottomTabNavigator({
  screenOptions: tabOptions,
  screens: {
    Scan: {
      screen: ScanScreen,
      options: { title: 'Verify Certificate', tabBarLabel: 'Scan', tabBarIcon: tabIcon('qr-code-outline') },
    },
    OfficerProfile: {
      screen: ProfileScreen,
      options: { title: 'Profile', tabBarIcon: tabIcon('person-circle-outline') },
    },
  },
});

// ---------- Root stack: which group is mounted depends on login + role ----------
const RootStack = createNativeStackNavigator({
  screenOptions: { ...header, contentStyle: { backgroundColor: C.bg } },
  groups: {
    SignedOut: {
      if: useIsSignedOut,
      screenOptions: { headerShown: false },
      screens: {
        Login: LoginScreen,
        Register: RegisterScreen,
      },
    },
    Student: {
      if: useIsStudent,
      screens: {
        StudentTabs: { screen: StudentTabs, options: { headerShown: false } },
        NewRequest: { screen: NewRequestScreen, options: { title: 'New Request' } },
        StudentRequest: {
          screen: StudentRequestScreen,
          options: { title: 'Request Details' },
          linking: 'student/request/:requestId',
        },
        // Same screen is registered in the Ino group too; only one group is mounted at a time
        RequestChat: { screen: RequestChatScreen, options: { title: 'Messages' }, linking: 'chat/:requestId' },
      },
    },
    Ino: {
      if: useIsIno,
      screens: {
        InoTabs: { screen: InoTabs, options: { headerShown: false } },
        InoRequest: {
          screen: InoRequestScreen,
          options: { title: 'Review Request' },
          linking: 'ino/request/:requestId',
        },
        RequestChat: { screen: RequestChatScreen, options: { title: 'Messages' }, linking: 'chat/:requestId' },
      },
    },
    Officer: {
      if: useIsOfficer,
      screens: {
        OfficerTabs: { screen: OfficerTabs, options: { headerShown: false } },
        VerifyResult: { screen: VerifyResultScreen, options: { title: 'Verification Result' } },
      },
    },
    Admin: {
      if: useIsAdmin,
      screens: {
        AdminInfo: { screen: AdminInfoScreen, options: { title: 'Administrator' } },
      },
    },
  },
});

export const Navigation = createStaticNavigation(RootStack);

// Global typing: makes useNavigation()/navigate() type-check route names and params
type RootStackParamList = StaticParamList<typeof RootStack>;
declare global {
  namespace ReactNavigation {
    // eslint-disable-next-line @typescript-eslint/no-empty-object-type
    interface RootParamList extends RootStackParamList {}
  }
}

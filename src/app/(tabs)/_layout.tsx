import { Feather } from '@react-native-vector-icons/feather';
import { Tabs } from 'expo-router';

import { PermissionGate } from '../../components/PermissionGate';
import { useTheme } from '../../hooks/useTheme';

export default function TabLayout() {
  const { colors } = useTheme();

  return (
    <PermissionGate>
      <Tabs
        screenOptions={{
          headerShown: false,
          tabBarActiveTintColor: colors.accent,
          tabBarInactiveTintColor: colors.textDim,
          tabBarStyle: {
            backgroundColor: colors.surface,
            borderTopColor: colors.border,
          },
          tabBarLabelStyle: { fontSize: 11 },
        }}
      >
        <Tabs.Screen
          name="index"
          options={{
            title: 'Tune',
            tabBarButtonTestID: 'tab-tune',
            tabBarIcon: ({ color, size }) => <Feather name="music" size={size} color={color} />,
          }}
        />
        <Tabs.Screen
          name="practice"
          options={{
            title: 'Practice',
            tabBarButtonTestID: 'tab-practice',
            tabBarIcon: ({ color, size }) => <Feather name="activity" size={size} color={color} />,
          }}
        />
        <Tabs.Screen
          name="progress"
          options={{
            title: 'Progress',
            tabBarButtonTestID: 'tab-progress',
            tabBarIcon: ({ color, size }) => <Feather name="bar-chart-2" size={size} color={color} />,
          }}
        />
      </Tabs>
    </PermissionGate>
  );
}

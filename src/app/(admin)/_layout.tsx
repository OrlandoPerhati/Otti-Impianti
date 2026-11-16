import { Redirect, Stack } from 'expo-router';
import { Platform, StyleSheet, View } from 'react-native';
import { useAuth } from '@/context/AuthContext';
import { WebSidebar } from '@/components/WebSidebar';
import { glassStyle, useTheme, makeThemedStyles, ThemeColors } from '@/theme';
import { WorkspaceBackdrop } from '@/components/WorkspaceBackdrop';
import { useReducedMotion } from '@/hooks/useReducedMotion';
import { useResponsiveLayout } from '@/hooks/useResponsiveLayout';

export default function AdminLayout() {
  const styles = useStyles();

  const { user, recoveringPassword } = useAuth();
  const { isDesktopWeb } = useResponsiveLayout();
  const reduced = useReducedMotion();

  if (recoveringPassword) return <Redirect href="/recover-password" />;

  if (user?.mustChangePassword) return <Redirect href="/change-password" />;
  if (!user) return <Redirect href="/login" />;
  if (user.role === 'worker') return <Redirect href="/" />;

  const navigator = (
    <Stack
      screenOptions={{
        headerShown: false,
        gestureEnabled: true,
        gestureDirection: 'horizontal',
        fullScreenGestureEnabled: false,
        contentStyle: { backgroundColor: 'transparent' },
        animation: Platform.OS === 'web' || reduced ? 'none' : 'fade_from_bottom'
      }}
    >
      <Stack.Screen name="(tabs)" />
      <Stack.Screen name="cantiere/[id]" />
      <Stack.Screen name="cantiere/new" />
      <Stack.Screen name="cantiere/manage/[id]" />
      <Stack.Screen name="report/[id]" />
      <Stack.Screen name="worker/[workerId]" />
      <Stack.Screen name="worker/new" />
      <Stack.Screen name="worker/profile/[workerId]" />
      <Stack.Screen name="inventory/new" />
      <Stack.Screen name="inventory/[id]" />
      <Stack.Screen name="activity" />
    </Stack>
  );

  if (!isDesktopWeb) {
    return navigator;
  }

  return (
    <View style={styles.webShell}>
      <WorkspaceBackdrop />
      <View style={[styles.frame, glassStyle]}>
      <WebSidebar role="admin" />
      <View style={styles.webContent}>
        {navigator}
      </View>
      </View>
    </View>
  );
}

const useStyles = makeThemedStyles((colors) => StyleSheet.create({
  webShell: {
    flex: 1,
    padding: 18,
    backgroundColor: colors.bg
  },
  frame: {
    flex: 1,
    flexDirection: 'row',
    overflow: 'hidden',
    borderRadius: 28,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.frameGlass
  },
  webContent: {
    flex: 1,
    minWidth: 0,
    backgroundColor: colors.workspaceGlass
  }
}));

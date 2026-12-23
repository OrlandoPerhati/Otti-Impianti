import { Redirect, Stack, usePathname } from 'expo-router';
import { Platform, StyleSheet, View } from 'react-native';
import { useAuth } from '@/context/AuthContext';
import { LoadingScreen } from '@/components/LoadingScreen';
import { WebSidebar } from '@/components/WebSidebar';
import { pageForSide } from '@/lib/navigation';
import { glassStyle, useTheme, makeThemedStyles, ThemeColors } from '@/theme';
import { useReducedMotion } from '@/hooks/useReducedMotion';
import { useResponsiveLayout } from '@/hooks/useResponsiveLayout';

export default function AdminLayout() {
  const styles = useStyles();

  const { user, loading, recoveringPassword } = useAuth();
  const pathname = usePathname();
  const { isDesktopWeb } = useResponsiveLayout();
  const reduced = useReducedMotion();

  if (recoveringPassword) return <Redirect href="/recover-password" />;
  // After a refresh this page opens before the saved sign-in is read. Without waiting,
  // everyone looked signed out and ended up on Home.
  if (loading && !user) return <LoadingScreen />;

  if (user?.mustChangePassword) return <Redirect href="/change-password" />;
  if (!user) return <Redirect href="/login" />;
  if (user.role === 'worker') return <Redirect href={pageForSide('(worker)', pathname)} />;

  const pages = (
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
      <Stack.Screen name="accounts" />
      <Stack.Screen name="edit-account" />
    </Stack>
  );

  // Phone and computer widths share one structure. With two, turning a tablet or resizing
  // the window rebuilt the open page, and photos not sent yet were lost.
  return (
    <View style={isDesktopWeb ? styles.webShell : styles.fill}>
      <View style={isDesktopWeb ? [styles.frame, glassStyle] : styles.fill}>
        {isDesktopWeb && <WebSidebar role="admin" />}
        <View style={isDesktopWeb ? styles.webContent : styles.fill}>{pages}</View>
      </View>
    </View>
  );
}

const useStyles = makeThemedStyles((colors) => StyleSheet.create({
  fill: { flex: 1, minWidth: 0 },
  webShell: {
    flex: 1,
    padding: 18,
    backgroundColor: "transparent"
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

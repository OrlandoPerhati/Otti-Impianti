import { Redirect } from 'expo-router';
import { LoadingScreen } from '@/components/LoadingScreen';
import { useAuth } from '@/context/AuthContext';

export default function Index() {
  const { user, loading, recoveringPassword } = useAuth();

  if (loading) return <LoadingScreen />;

  if (recoveringPassword) return <Redirect href="/recover-password" />;

  if (!user) return <Redirect href="/login" />;

  if (user.mustChangePassword) return <Redirect href="/change-password" />;

  if (user.role === 'worker') {
    return <Redirect href="/(worker)/(tabs)/home" />;
  }

  return <Redirect href="/(admin)/(tabs)/dashboard" />;
}

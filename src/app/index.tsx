import { ActivityIndicator, StyleSheet, View } from 'react-native';
import { Redirect } from 'expo-router';
import { useAuth } from '@/context/AuthContext';
import { useTheme, makeThemedStyles, ThemeColors } from '@/theme';

export default function Index() {
  const { colors } = useTheme();
  const styles = useStyles();

  const { user, loading, recoveringPassword } = useAuth();

  if (loading) {
    return (
      <View style={styles.center}>
        <ActivityIndicator size="large" color={colors.blue} />
      </View>
    );
  }

  if (recoveringPassword) return <Redirect href="/recover-password" />;

  if (!user) return <Redirect href="/login" />;

  if (user.mustChangePassword) return <Redirect href="/change-password" />;

  if (user.role === 'worker') {
    return <Redirect href="/(worker)/(tabs)/home" />;
  }

  return <Redirect href="/(admin)/(tabs)/dashboard" />;
}

const useStyles = makeThemedStyles((colors) => StyleSheet.create({
  center: {
    flex: 1,
    backgroundColor: colors.bg,
    alignItems: 'center',
    justifyContent: 'center'
  }
}));

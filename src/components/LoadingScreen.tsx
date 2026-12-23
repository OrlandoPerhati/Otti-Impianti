import { ActivityIndicator, View } from "react-native";
import { useTheme } from "@/theme";

/** Shown while the app reads the saved sign-in, before it knows which page this person may see. */
export function LoadingScreen() {
  const { colors } = useTheme();
  return (
    <View style={{ flex: 1, alignItems: "center", justifyContent: "center", backgroundColor: colors.bg }}>
      <ActivityIndicator size="large" color={colors.blue} />
    </View>
  );
}

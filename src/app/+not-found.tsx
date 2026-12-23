import { View } from "react-native";
import { router } from "expo-router";
import { SafeAreaView } from "react-native-safe-area-context";
import { AppText as Text } from "@/components/AppText";
import { BrandLogo } from "@/components/BrandLogo";
import { Card, PrimaryButton } from "@/components/ui";
import { useLanguage } from "@/context/LanguageContext";
import { useTheme } from "@/theme";

/** An address that does not exist: a mistyped or old link. */
export default function NotFound() {
  const { colors } = useTheme();
  const { t } = useLanguage();
  return (
    <SafeAreaView style={{ flex: 1, padding: 20, alignItems: "center", justifyContent: "center" }}>
      <Card style={{ width: "100%", maxWidth: 420, gap: 16, padding: 22 }}>
        <View style={{ flexDirection: "row", alignItems: "center", gap: 12 }}>
          <BrandLogo size={42} />
          <Text style={{ fontWeight: "800", fontSize: 18 }}>Otti Impianti</Text>
        </View>
        <Text accessibilityRole="header" style={{ fontSize: 24, fontWeight: "800" }}>{t("notFound.title")}</Text>
        <Text style={{ color: colors.muted, lineHeight: 21 }}>{t("notFound.body")}</Text>
        <PrimaryButton label={t("notFound.home")} onPress={() => router.replace("/")} />
      </Card>
    </SafeAreaView>
  );
}

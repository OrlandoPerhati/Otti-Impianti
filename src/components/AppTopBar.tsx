import React from "react";
import { Pressable, View } from "react-native";
import { AppText as Text } from "@/components/AppText";
import { router } from "expo-router";
import { MaterialCommunityIcons } from "@expo/vector-icons";
import { useAuth } from "@/context/AuthContext";
import { useLanguage } from "@/context/LanguageContext";
import { BrandLogo } from "./BrandLogo";
import { useBusinessDate } from "@/hooks/useBusinessDate";
import { formatDate } from "@/lib/date";
import { glassStyle, useTheme, makeThemedStyles, ThemeColors } from "@/theme";
import { ReportReminder } from "./ReportReminder";
import { useResponsiveLayout } from "@/hooks/useResponsiveLayout";

export function AppTopBar() {
  const { colors } = useTheme();

  const { user } = useAuth();
  const { t } = useLanguage();
  const date = useBusinessDate();
  const { isDesktopWeb } = useResponsiveLayout();
  if (!user) return null;
  const group = user.role === "worker" ? "(worker)" : "(admin)";
  return (
    <View style={{ gap: 8, paddingBottom: 14 }}>
      <View
        style={{
          minHeight: 48,
          flexDirection: "row",
          alignItems: "center",
          justifyContent: "space-between",
        }}
      >
        {isDesktopWeb && <Text style={{color: colors.mutedOnBackdrop, fontSize: 12, fontWeight: "600"}}>{formatDate(date)}</Text>}
        {!isDesktopWeb ? (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={t("common.home")}
            onPress={() =>
              router.navigate(
                `/${group}/(tabs)/${user.role === "worker" ? "home" : "dashboard"}` as never,
              )
            }
            style={{
              flexDirection: "row",
              alignItems: "center",
              gap: 10,
              minHeight: 48,
              flex: 1,
              minWidth: 0,
              marginRight: 12,
            }}
          >
            <BrandLogo size={36} />
            <Text
              style={{ color: colors.onBackdrop, fontSize: 17, fontWeight: "800", flexShrink: 1 }}
            >
              Otti Impianti
            </Text>
          </Pressable>
        ) : null}
        
      </View>
      {user.role === "worker" ? <ReportReminder /> : null}
    </View>
  );
}

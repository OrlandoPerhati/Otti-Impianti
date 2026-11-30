import { GlassLayer } from "@/components/Glass";
import { Tabs } from "expo-router";
import { Platform } from "react-native";
import { MaterialCommunityIcons } from "@expo/vector-icons";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useLanguage } from "@/context/LanguageContext";
import { useReducedMotion } from "@/hooks/useReducedMotion";
import { glassStyle, useTheme, makeThemedStyles, ThemeColors } from "@/theme";
import { useResponsiveLayout } from "@/hooks/useResponsiveLayout";

export default function AdminTabsLayout() {
  const { colors } = useTheme();

  const { t, language } = useLanguage();
  const reduced = useReducedMotion();
  const insets = useSafeAreaInsets();
  const { isDesktopWeb, isCompact } = useResponsiveLayout();
  const bottomPadding = Math.max(insets.bottom, 10);

  return (
    <Tabs
      screenOptions={{
        headerShown: false,
        tabBarLabelPosition: "below-icon",
        sceneStyle: { backgroundColor: "transparent" },
        animation: reduced ? "none" : "fade",
        tabBarActiveTintColor: colors.accent,
        tabBarInactiveTintColor: colors.mutedOnBackdrop,
        tabBarHideOnKeyboard: true,
        tabBarBackground: () => <GlassLayer dark intensity={28} radius={0}/>,
        tabBarStyle: isDesktopWeb
          ? { display: "none" }
          : {
              height: 64 + bottomPadding,
              paddingTop: 7,
              paddingBottom: bottomPadding,
              borderTopWidth: 1,
              borderTopColor: "rgba(255,255,255,0.18)",
              backgroundColor: colors.navigationGlass,
              ...glassStyle,
            },
        tabBarItemStyle: {
          borderRadius: 14,
        },
        tabBarLabelStyle: {
          fontSize: isCompact ? 9 : 10,
          fontWeight: "800",
          marginTop: 1,
        },
      }}
    >
      <Tabs.Screen
        name="dashboard"
        options={{
          title: t("common.home"),
          tabBarIcon: ({ color, size, focused }) => (
            <MaterialCommunityIcons
              name={focused ? "home" : "home-outline"}
              color={color}
              size={focused ? size + 1 : size}
            />
          ),
        }}
      />

      <Tabs.Screen
        name="cantieri"
        options={{
          title: t("common.jobSites"),
          tabBarIcon: ({ color, size, focused }) => (
            <MaterialCommunityIcons
              name={focused ? "map-marker-radius" : "map-marker-radius-outline"}
              color={color}
              size={focused ? size + 1 : size}
            />
          ),
        }}
      />

      <Tabs.Screen
        name="magazzino"
        options={{
          title: t("common.inventory"),
          tabBarLabel: isCompact ? (language === "it" ? "Scorte" : "Stock") : t("common.inventory"),
          tabBarAccessibilityLabel: t("common.inventory"),
          tabBarIcon: ({ color, size, focused }) => (
            <MaterialCommunityIcons
              name={focused ? "package-variant-closed" : "package-variant"}
              color={color}
              size={focused ? size + 1 : size}
            />
          ),
        }}
      />

      <Tabs.Screen
        name="reports"
        options={{
          title: t("common.reports"),
          tabBarIcon: ({ color, size, focused }) => (
            <MaterialCommunityIcons
              name={focused ? "file-document" : "file-document-outline"}
              color={color}
              size={focused ? size + 1 : size}
            />
          ),
        }}
      />

      <Tabs.Screen
        name="operai"
        options={{
          title: t("common.workers"),
          tabBarIcon: ({ color, size, focused }) => (
            <MaterialCommunityIcons
              name={focused ? "account-group" : "account-group-outline"}
              color={color}
              size={focused ? size + 1 : size}
            />
          ),
        }}
      />

      <Tabs.Screen
        name="profile"
        options={{
          title: t("common.account"),
          tabBarIcon: ({ color, size, focused }) => (
            <MaterialCommunityIcons
              name={focused ? "account-circle" : "account-circle-outline"}
              color={color}
              size={focused ? size + 1 : size}
            />
          ),
        }}
      />
    </Tabs>
  );
}

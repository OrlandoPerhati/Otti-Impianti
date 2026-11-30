import { GlassLayer } from "@/components/Glass";
import { Tabs } from "expo-router";
import { Platform } from "react-native";
import { MaterialCommunityIcons } from "@expo/vector-icons";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useLanguage } from "@/context/LanguageContext";
import { glassStyle, useTheme, makeThemedStyles, ThemeColors } from "@/theme";
import { useResponsiveLayout } from "@/hooks/useResponsiveLayout";
import { useReducedMotion } from "@/hooks/useReducedMotion";

export default function WorkerTabsLayout() {
  const { colors } = useTheme();

  const { t } = useLanguage();
  const reduced = useReducedMotion();
  const insets = useSafeAreaInsets();
  const { isDesktopWeb, isCompact } = useResponsiveLayout();
  const bottomPadding = Math.max(insets.bottom, 10);

  return (
    <Tabs
      screenOptions={{
        headerShown: false,
        sceneStyle: { backgroundColor: "transparent" },
        animation: reduced ? "none" : "fade",
        tabBarLabelPosition: "below-icon",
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
        tabBarLabelStyle: {
          fontSize: isCompact ? 10 : 11,
          fontWeight: "800",
          marginTop: 1,
        },
      }}
    >
      <Tabs.Screen
        name="home"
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
        name="report"
        options={{
          title: t("common.reports"),
          tabBarIcon: ({ color, size, focused }) => (
            <MaterialCommunityIcons
              name={focused ? "clipboard-text" : "clipboard-text-outline"}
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

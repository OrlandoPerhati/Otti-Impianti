import React, { useEffect, useMemo, useRef, useState } from "react";
import { Animated, Pressable, StyleSheet, View } from "react-native";
import { AppText as Text } from "@/components/AppText";
import { MaterialCommunityIcons } from "@expo/vector-icons";
import { router, usePathname } from "expo-router";
import { useLanguage } from "@/context/LanguageContext";
import { useAuth } from "@/context/AuthContext";
import { useReducedMotion } from "@/hooks/useReducedMotion";
import { glassStyle, glassHoverStyle, useTheme, makeThemedStyles, ThemeColors } from "@/theme";
import { BrandLogo } from "@/components/BrandLogo";

type Icon = React.ComponentProps<typeof MaterialCommunityIcons>["name"];
export function WebSidebar({ role }: {role: "admin" | "worker"}) {
  const { colors } = useTheme();
  const styles = useStyles();

  const { t, language } = useLanguage();
  const { user } = useAuth();
  const pathname = usePathname();
  const reduced = useReducedMotion();
  const [collapsed, setCollapsed] = useState(false);
  const width = useRef(new Animated.Value(234)).current;
  const selection = useRef(new Animated.Value(0)).current;
  const items = useMemo<Array<{label: string; icon: Icon; href: string; prefixes: string[]}>>(() => role === "admin" ? [
    {label: t("common.home"), icon: "view-dashboard-outline", href: "/(admin)/(tabs)/dashboard", prefixes: ["/dashboard"]},
    {label: t("common.jobSites"), icon: "office-building-marker-outline", href: "/(admin)/(tabs)/cantieri", prefixes: ["/cantieri", "/cantiere"]},
    {label: t("common.inventory"), icon: "package-variant-closed", href: "/(admin)/(tabs)/magazzino", prefixes: ["/magazzino", "/inventory"]},
    {label: t("common.reports"), icon: "file-document-outline", href: "/(admin)/(tabs)/reports", prefixes: ["/reports", "/report", "/monthly-hours"]},
    {label: t("common.workers"), icon: "account-group-outline", href: "/(admin)/(tabs)/operai", prefixes: ["/operai", "/worker"]},
    // The database shows the log to the owner only: for a supervisor it is always empty.
    ...(user?.role === "admin" ? [{label: t("common.activityLog"), icon: "history" as const, href: "/(admin)/activity", prefixes: ["/activity"]}] : []),
  ] : [
    {label: t("common.home"), icon: "view-dashboard-outline", href: "/(worker)/(tabs)/home", prefixes: ["/home"]},
    {label: t("common.reports"), icon: "file-document-outline", href: "/(worker)/(tabs)/report", prefixes: ["/report"]},
  ], [role, t, user?.role]);
  const activeIndex = items.findIndex(item => item.prefixes.some(prefix => pathname.startsWith(prefix)));
  useEffect(() => {
    const animation = Animated.timing(width, {toValue: collapsed ? 82 : 234, duration: reduced ? 0 : 230, useNativeDriver: false});
    animation.start();
    return () => animation.stop();
  }, [collapsed, reduced, width]);
  useEffect(() => {
    const animation = Animated.spring(selection, {toValue: Math.max(activeIndex, 0) * 56, damping: 23, stiffness: 230, mass: 0.8, useNativeDriver: true});
    if (reduced) selection.setValue(Math.max(activeIndex, 0) * 56);
    else animation.start();
    return () => animation.stop();
  }, [activeIndex, selection, reduced]);

  return <Animated.View style={[styles.sidebar, glassStyle, {width}]}>
    <View style={[styles.brandRow, collapsed && styles.collapsedBrand]}>
      <Pressable accessibilityRole="button" accessibilityLabel={t("common.home")}
        onPress={() => router.navigate(items[0].href as never)} style={styles.brandLink}>
        <BrandLogo size={38} iconSize={21} />
        {!collapsed && <Text numberOfLines={1} style={styles.brand}>Otti Impianti</Text>}
      </Pressable>
      {!collapsed && <Pressable accessibilityRole="button" accessibilityLabel={language === "it" ? "Riduci menu" : "Collapse menu"} onPress={() => setCollapsed(true)} style={styles.toggle}>
        <MaterialCommunityIcons name="chevron-left" size={20} color={colors.mutedOnBackdrop} />
      </Pressable>}
    </View>
    {collapsed && <Pressable accessibilityRole="button" accessibilityLabel={language === "it" ? "Espandi menu" : "Expand menu"} onPress={() => setCollapsed(false)} style={[styles.toggle, {alignSelf: "center", marginBottom: 16}]}>
      <MaterialCommunityIcons name="menu" size={20} color={colors.mutedOnBackdrop} />
    </Pressable>}
    <View style={styles.navigation}>
      {activeIndex >= 0 && <Animated.View pointerEvents="none" style={[styles.highlight, {transform: [{translateY: selection}]}]} />}
      {items.map((item, index) => <Pressable key={item.href} accessibilityRole="button" accessibilityLabel={item.label}
        accessibilityState={{selected: activeIndex === index}}
        onPress={() => router.navigate(item.href as never)}
        style={({hovered, pressed}: {hovered?: boolean; pressed: boolean}) => [styles.item, glassHoverStyle, hovered && styles.hover, pressed && styles.pressed, collapsed && {justifyContent: "center", paddingHorizontal: 0}]}>
        <MaterialCommunityIcons name={item.icon} size={21} color={activeIndex === index ? colors.accent : colors.mutedOnBackdrop} />
        {!collapsed && <Text numberOfLines={1} style={[styles.label, activeIndex === index && styles.selectedLabel]}>{item.label}</Text>}
      </Pressable>)}
    </View>
    <View style={styles.space} />
    <View style={styles.divider} />
    <Pressable accessibilityRole="button" accessibilityLabel={t("common.account")} accessibilityState={{selected: pathname === "/profile"}} onPress={() => router.navigate(`/${role === "admin" ? "(admin)" : "(worker)"}/(tabs)/profile` as never)} style={({hovered, pressed}: {hovered?: boolean; pressed: boolean}) => [styles.footer, (hovered || pathname === "/profile") && styles.hover, pressed && styles.pressed, collapsed && {justifyContent:"center",paddingHorizontal:0}]}>
      <View style={styles.avatar}><Text style={styles.initial}>{user?.fullName.slice(0, 1).toUpperCase()}</Text></View>
      {!collapsed && <View style={{flex: 1, minWidth: 0}}>
        <Text numberOfLines={1} style={styles.user}>{user?.fullName}</Text>
        <Text style={styles.role}>{t("common.account")} · {t("common.settings")}</Text>
      </View>}
    </Pressable>
  </Animated.View>;
}
const useStyles = makeThemedStyles((colors) => StyleSheet.create({
  sidebar: {height: "100%", paddingHorizontal: 16, paddingVertical: 22, backgroundColor: colors.sidebarGlass, borderRightWidth: 1, borderRightColor: colors.border, overflow: "hidden"},
  brandRow: {height: 48, flexDirection: "row", alignItems: "center", gap: 6, marginBottom: 38},
  collapsedBrand: {marginBottom: 10, justifyContent: "center"},
  brandLink: {flex: 1, flexDirection: "row", alignItems: "center", gap: 10, minWidth: 0},
  brand: {color: colors.onBackdrop, fontSize: 15, fontWeight: "700", letterSpacing: -0.4},
  toggle: {width: 28, height: 32, justifyContent: "center", alignItems: "center", borderRadius: 9, backgroundColor: colors.navigationHover},
  navigation: {position: "relative", gap: 8},
  highlight: {position: "absolute", top: 0, left: 0, right: 0, height: 48, borderRadius: 13, borderWidth: 1, borderColor: "rgba(53,194,255,0.35)", backgroundColor: colors.navigationSelected},
  item: {height: 48, paddingHorizontal: 12, flexDirection: "row", alignItems: "center", gap: 12, borderRadius: 13},
  hover: {backgroundColor: colors.navigationHover},
  label: {fontSize: 13, fontWeight: "500", color: colors.mutedOnBackdrop, flex: 1},
  selectedLabel: {color: colors.linkOnBackdrop, fontWeight: "700"},
  space: {flex: 1, minHeight: 25},
  // The line sits outside the account card, so the card's highlight has even space around the avatar.
  divider: {height: 1, backgroundColor: "rgba(255,255,255,0.16)", marginBottom: 12},
  // Same height as the menu items; 6 px at the sides keeps the avatar in line with the menu icons.
  footer: {minHeight: 48, borderRadius: 14, paddingHorizontal: 6, paddingVertical: 7, flexDirection: "row", alignItems: "center", gap: 10},
  avatar: {width: 34, height: 34, borderRadius: 12, backgroundColor: colors.cream, alignItems: "center", justifyContent: "center"},
  initial: {color: colors.onCream, fontWeight: "800"},
  user: {color: colors.onBackdrop, fontSize: 12, fontWeight: "700"},
  role: {color: colors.mutedOnBackdrop, fontSize: 10, marginTop: 3},
  pressed: {opacity: 0.72},
}));

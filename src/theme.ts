import 'expo-sqlite/localStorage/install';
import React, { createContext, createElement, PropsWithChildren, useContext, useEffect, useMemo } from "react";
import { Appearance, Platform, ViewStyle } from "react-native";

/** Midnight Glass with frosted white surfaces: one theme across web and native. */
export const referencePalette = {
  ink: "#071728",
  deep: "#0E3A5F",
  slate: "#174D78",
  steel: "#26869C",
  mist: "#B7D9FF",
  cloud: "#E8F3FF",
  bright: "#3B8DFF",
};
export const colors = {
  navy: "#0E2942",
  navyDeep: referencePalette.ink,
  navySoft: "rgba(18,54,84,0.12)",
  blue: "#155878",
  blueDark: referencePalette.deep,
  blueSoft: "rgba(214,236,247,0.88)",
  primary: referencePalette.deep,
  primaryHover: "#1B4C70",
  primaryText: "#FFFFFF",
  cream: "#F5F9FC",
  creamMuted: referencePalette.cloud,
  onCream: "#112A3F",
  brandSurface: referencePalette.deep,
  bg: referencePalette.ink,
  card: "rgba(255,255,255,0.76)",
  surface: "rgba(243,249,255,0.78)",
  input: "rgba(255,255,255,0.86)",
  text: "#112A3F",
  muted: "#354C60",
  onBackdrop: "#FFFFFF",
  mutedOnBackdrop: "#E8F3FF",
  linkOnBackdrop: "#CCF0FF",
  accent: "#35C2FF",
  bright: referencePalette.bright,
  frosted: referencePalette.mist,
  ice: referencePalette.cloud,
  glass: "rgba(255,255,255,0.10)",
  border: "rgba(255,255,255,0.60)",
  borderSubtle: "rgba(29,65,94,0.22)",
  frameGlass: "rgba(255,255,255,0.035)",
  workspaceGlass: "rgba(7,23,40,0.12)",
  sidebarGlass: "rgba(7,23,40,0.58)",
  navigationGlass: "rgba(7,23,40,0.86)",
  navigationHover: "rgba(255,255,255,0.09)",
  navigationSelected: "rgba(53,194,255,0.16)",
  overlay: "rgba(3,12,24,0.72)",
  green: "#166345", greenSoft: "rgba(221,246,234,0.95)",
  orange: "#805010", orangeSoft: "rgba(255,241,212,0.96)",
  red: "#B42339", redSoft: "rgba(255,235,239,0.97)",
  danger: "#BC3044", dangerHover: "#9E2337", dangerText: "#FFFFFF",
  dangerBorder: "rgba(188,48,68,0.48)",
  redOnBackdrop: "#FFD4DB",
  greenOnBackdrop: "#B4F1D5",
  orangeOnBackdrop: "#FFE2AE",
  shadow: "#020C18",
  hover: "rgba(213,240,255,0.96)",
  hoverBorder: "#2481AB",
  focus: "#156E99",
  backdropStart: referencePalette.ink,
  backdropMid: referencePalette.deep,
  backdropEnd: referencePalette.steel,
  backdropBottom: "#102E49",
  glow: "rgba(183,217,255,0.16)",
  blueGlow: "rgba(59,141,255,0.24)",
  chartLight: "#65C3DC",
  chartDark: "#1D6387",
};
export type ThemeColors = { [K in keyof typeof colors]: string };
const fixedTheme = {colors};
const ThemeContext = createContext<typeof fixedTheme | null>(null);
export function AppThemeProvider({children}: PropsWithChildren) {
  useEffect(() => {
    // Retire the discarded appearance chooser without touching account/session data.
    try { globalThis.localStorage?.removeItem("otti.appearance.v1"); } catch {}
    if (Platform.OS !== "web") Appearance.setColorScheme("light");
  }, []);
  return createElement(ThemeContext.Provider, {value:fixedTheme}, children);
}
export function useTheme() {
  const value = useContext(ThemeContext);
  if (!value) throw new Error("useTheme must be used inside AppThemeProvider");
  return value;
}
export function makeThemedStyles<T>(factory: (colors: ThemeColors) => T) {
  return function useThemedStyles(): T {
    const {colors} = useTheme();
    return useMemo(() => factory(colors), [colors]);
  };
}
export const glassStyle: ViewStyle = Platform.OS === "web"
  ? {backdropFilter: "blur(24px) saturate(130%)", WebkitBackdropFilter: "blur(24px) saturate(130%)"} as ViewStyle : {};
export const glassHoverStyle: ViewStyle = Platform.OS === "web"
  ? {transitionProperty: "background-color, border-color, box-shadow, transform", transitionDuration: "180ms", transitionTimingFunction: "ease-out"} as ViewStyle : {};
/** Space between the hover/focus ring and the text of a `bleed` row (HoverableRow),
 * and the matching room a scroll area makes with `rowRoom` (AppScrollView). */
export const ROW_BLEED = 12;

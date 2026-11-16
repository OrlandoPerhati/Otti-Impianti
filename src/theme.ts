import 'expo-sqlite/localStorage/install';
import React, { createContext, createElement, PropsWithChildren, useContext, useEffect, useMemo } from "react";
import { Appearance, Platform, ViewStyle } from "react-native";

/** The single palette chosen by the user. Dark ink is reserved for emphasis. */
export const referencePalette = {
  ink: "#06141B",
  deep: "#11212D",
  slate: "#253745",
  steel: "#4A5C6A",
  mist: "#9BA8AB",
  cloud: "#CCD0CF",
};
export const colors = {
  navy: referencePalette.deep,
  navyDeep: referencePalette.ink,
  navySoft: "rgba(155,168,171,0.25)",
  blue: referencePalette.slate,
  blueDark: referencePalette.deep,
  blueSoft: "rgba(155,168,171,0.24)",
  primary: referencePalette.slate,
  primaryText: "#F3F5F3",
  cream: "#F3F5F3",
  creamMuted: referencePalette.cloud,
  onCream: referencePalette.deep,
  brandSurface: referencePalette.slate,
  bg: referencePalette.cloud,
  card: "rgba(245,247,245,0.58)",
  surface: "rgba(216,222,219,0.42)",
  text: referencePalette.deep,
  muted: "#3E505D",
  border: "rgba(250,251,250,0.76)",
  borderSubtle: "rgba(74,92,106,0.24)",
  frameGlass: "rgba(204,208,207,0.16)",
  workspaceGlass: "rgba(232,235,232,0.24)",
  sidebarGlass: "rgba(204,208,207,0.54)",
  overlay: "rgba(6,20,27,0.58)",
  green: "#21533F", greenSoft: "rgba(213,232,218,0.78)",
  orange: "#774713", orangeSoft: "rgba(244,230,206,0.82)",
  red: "#963244", redSoft: "rgba(242,221,226,0.84)",
  shadow: referencePalette.slate,
  hover: "rgba(74,92,106,0.12)",
  hoverBorder: referencePalette.steel,
  focus: referencePalette.slate,
  backdropStart: "#C5CECC",
  backdropMid: referencePalette.cloud,
  backdropEnd: "#E5E8E5",
  backdropBottom: "#C4CDCB",
  glow: "rgba(243,246,243,0.28)",
  blueGlow: "rgba(74,92,106,0.09)",
  chartLight: referencePalette.mist,
  chartDark: referencePalette.steel,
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
  ? {backdropFilter: "blur(28px) saturate(105%)", WebkitBackdropFilter: "blur(28px) saturate(105%)"} as ViewStyle : {};
export const glassHoverStyle: ViewStyle = Platform.OS === "web"
  ? {transitionProperty: "background-color, border-color, box-shadow", transitionDuration: "140ms"} as ViewStyle : {};

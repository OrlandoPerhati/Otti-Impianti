import * as SystemUI from "expo-system-ui";
import { useEffect } from "react";
import { Platform, View } from "react-native";
import { DefaultTheme, ThemeProvider, Stack } from "expo-router";
import { StatusBar } from "expo-status-bar";
import { SafeAreaProvider } from "react-native-safe-area-context";
import { AuthProvider } from "@/context/AuthContext";
import { LanguageProvider } from "@/context/LanguageContext";
import { AppThemeProvider, useTheme } from "@/theme";
import { StorageNotice } from "@/components/StorageNotice";

function AppNavigator() {
  const {colors} = useTheme();
  useEffect(() => {
    if (Platform.OS !== "web") {
      void SystemUI.setBackgroundColorAsync(colors.bg).catch(() => {});
      return;
    }
    if (typeof document === "undefined") return;
    document.documentElement.style.colorScheme = "light";
    document.documentElement.style.backgroundColor = colors.bg;
    document.body.style.backgroundColor = colors.bg;
    document.body.style.color = colors.text;
    document.querySelector('meta[name="viewport"]')?.setAttribute("content", "width=device-width, initial-scale=1, viewport-fit=cover");
    for (const [name, content] of [["color-scheme", "light"], ["theme-color", colors.bg]]) {
      let meta = document.querySelector(`meta[name="${name}"]`);
      if (!meta) { meta = document.createElement("meta"); meta.setAttribute("name", name); document.head.appendChild(meta); }
      meta.setAttribute("content", content);
    }
    let motion = document.getElementById("otti-appearance-motion");
    if (!motion) {
      motion = document.createElement("style"); motion.id = "otti-appearance-motion";
      motion.textContent = '@media(prefers-reduced-motion:no-preference){body{transition:background-color 180ms ease,color 180ms ease}}';
      document.head.appendChild(motion);
    }
  }, [colors]);
  const navigationTheme = DefaultTheme;
  return <View style={{flex:1, minWidth:0, backgroundColor:colors.bg}}>
    <StatusBar style="dark"/>
    <ThemeProvider value={{...navigationTheme, colors:{...navigationTheme.colors, background:"transparent", card:"transparent", text:colors.text, primary:colors.primary, border:colors.border}}}>
      <Stack screenOptions={{headerShown:false, contentStyle:{backgroundColor:"transparent"}}}>
        <Stack.Screen name="index"/>
        <Stack.Screen name="login"/>
        <Stack.Screen name="change-password"/>
        <Stack.Screen name="recover-password"/>
        <Stack.Screen name="auth-callback"/>
        <Stack.Screen name="(worker)"/>
        <Stack.Screen name="(admin)"/>
      </Stack>
      <StorageNotice/>
    </ThemeProvider>
  </View>;
}
export default function RootLayout() {
  return <SafeAreaProvider><AppThemeProvider><LanguageProvider><AuthProvider><AppNavigator/></AuthProvider></LanguageProvider></AppThemeProvider></SafeAreaProvider>;
}

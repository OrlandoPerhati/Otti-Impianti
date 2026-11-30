import React from "react";
import { Platform, View } from "react-native";
import { usePathname } from "expo-router";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useAppUpdates } from "@/hooks/useAppUpdates";
import { useHasUpdateBlockers } from "@/hooks/useUpdateBlocker";
import { isUpdateSafeRoute } from "@/lib/appUpdateSafety";
import { useLanguage } from "@/context/LanguageContext";
import { useResponsiveLayout } from "@/hooks/useResponsiveLayout";
import { useTheme } from "@/theme";
import { Card, SecondaryButton } from "./ui";
import { AppText as Text } from "./AppText";

export function UpdateNotice() {
  const path = usePathname();
  const {pending, applying, apply} = useAppUpdates(path);
  const blocked = useHasUpdateBlockers();
  const {language} = useLanguage(); const it = language === "it";
  const {colors} = useTheme(); const insets = useSafeAreaInsets();
  const {isDesktopWeb} = useResponsiveLayout();
  if (!pending || blocked || !isUpdateSafeRoute(path)) return null;
  return <View pointerEvents="box-none" style={{position:"absolute",left:12,right:12,
    bottom:isDesktopWeb ? 24 : Math.max(insets.bottom,10)+80,alignItems:"center"}}>
    <Card style={{width:"100%",maxWidth:460,padding:16,gap:10,borderColor:colors.accent}}>
      <Text accessibilityLiveRegion="polite" style={{fontWeight:"800"}}>{it ? "Aggiornamento pronto" : "Update ready"}</Text>
      <Text style={{fontSize:13,lineHeight:19,color:colors.muted}}>{Platform.OS === "web"
        ? (it ? "Si applica durante una pausa, senza interrompere i tuoi rapporti." : "Applies while you're idle, without interrupting your reports.")
        : (it ? "Si applica al prossimo avvio. Puoi riavviare anche adesso." : "Applies on the next launch. You can also restart now.")}</Text>
      <SecondaryButton label={applying ? (it ? "Aggiornamento…" : "Updating…") : (it ? "Aggiorna ora" : "Update now")}
        onPress={apply} disabled={applying}/>
    </Card>
  </View>;
}

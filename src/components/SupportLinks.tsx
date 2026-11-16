import React from "react";
import { Pressable, View } from "react-native";
import { router } from "expo-router";
import { useTheme } from "@/theme";
import { useLanguage } from "@/context/LanguageContext";
import { AppText as Text } from "./AppText";

export function SupportLinks() {
  const {colors}=useTheme(); const {language}=useLanguage(); const it=language==="it";
  return <View style={{marginVertical:8,gap:4}}>
    {([{path:"/privacy",label:it?"Informativa privacy":"Privacy policy"},{path:"/terms",label:it?"Condizioni d’uso":"Terms of use"},{path:"/cookies",label:it?"Cookie e memoria del dispositivo":"Cookies & device storage"},{path:"/account-request",label:it?"Assistenza e richieste sull’account":"Support & account requests"}] as const).map(link=><Pressable key={link.path} accessibilityRole="button" onPress={()=>router.push(link.path)} style={{minHeight:48,justifyContent:"center"}}><Text style={{color:colors.blue,fontWeight:"700"}}>{link.label}</Text></Pressable>)}
  </View>;
}

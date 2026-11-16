import React, { useState } from "react";
import { Platform, Pressable, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { router, usePathname } from "expo-router";
import { useTheme } from "@/theme";
import { useLanguage } from "@/context/LanguageContext";
import { useAuth } from "@/context/AuthContext";
import { AppText as Text } from "./AppText";
import { Card } from "./ui";

const KEY="otti.storage-notice.v1";
function dismissed() {
  try {const value=JSON.parse(globalThis.localStorage?.getItem(KEY)||"null");return value?.version===1&&Number(value.expires)>Date.now();}catch{return false;}
}
/** Informational only: dismissing never enables trackers or claims consent. */
export function StorageNotice() {
  const {colors}=useTheme(); const {language}=useLanguage(); const it=language==="it";
  const {user}=useAuth(); const path=usePathname(); const insets=useSafeAreaInsets();
  const [hidden,setHidden]=useState(dismissed);
  function close() {setHidden(true);try {globalThis.localStorage?.setItem(KEY,JSON.stringify({version:1,expires:Date.now()+180*24*60*60*1000}));}catch{}}
  if(Platform.OS!=="web"||user||hidden||path!=="/login")return null;
  return <View style={{position:"absolute",bottom:Math.max(insets.bottom,12),left:12,right:12,alignItems:"center"}}>
    <Card style={{width:"100%",maxWidth:550,padding:14,gap:8,borderWidth:1,borderColor:colors.borderSubtle}}>
      <Text style={{fontWeight:"800"}}>{it?"Solo memoria necessaria":"Necessary storage only"}</Text>
      <Text style={{fontSize:12,lineHeight:18,color:colors.muted}}>{it?"Accesso e preferenze sul dispositivo. Nessun tracker pubblicitario o analytics.":"Sign-in and preferences on this device. No advertising or analytics trackers."}</Text>
      <View style={{flexDirection:"row",flexWrap:"wrap",gap:10,justifyContent:"space-between"}}>
        <Pressable accessibilityRole="button" onPress={()=>router.push("/cookies")} style={{minHeight:44,paddingHorizontal:10,justifyContent:"center"}}><Text style={{fontWeight:"700",color:colors.blue}}>{it?"Dettagli":"Details"}</Text></Pressable>
        <Pressable accessibilityRole="button" onPress={close} style={{minHeight:44,borderRadius:12,paddingHorizontal:18,backgroundColor:colors.primary,justifyContent:"center"}}><Text style={{fontWeight:"700",color:colors.primaryText}}>{it?"Ho capito":"Got it"}</Text></Pressable>
      </View>
    </Card>
  </View>;
}

import React, { useState } from "react";
import { Linking, Pressable, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { router } from "expo-router";
import { AppText as Text } from "./AppText";
import { AppScrollView } from "./AppScrollView";
import { Card, PrimaryButton } from "./ui";
import { WorkspaceBackdrop } from "./WorkspaceBackdrop";
import { BrandLogo } from "./BrandLogo";
import { LanguageSwitcher } from "./LanguageSwitcher";
import { useTheme } from "@/theme";
import { useLanguage } from "@/context/LanguageContext";
import { useAuth } from "@/context/AuthContext";
import { legal, legalSections, LegalPage } from "@/lib/legal";

export function LegalScreen({page}: {page: LegalPage}) {
  const {colors} = useTheme(); const {language} = useLanguage(); const it=language==="it";
  const {user} = useAuth(); const [error,setError]=useState("");
  const titles = it ? {privacy:"Informativa privacy",terms:"Condizioni d’uso",cookies:"Cookie e memoria del dispositivo","account-request":"Assistenza e richieste sull’account"} : {privacy:"Privacy policy",terms:"Terms of use",cookies:"Cookies & device storage","account-request":"Support & account requests"};
  function back() { if(router.canGoBack()) router.back(); else router.replace(user?"/":"/login"); }
  async function email() {
    setError("");
    const subject=it?"Otti Impianti — richiesta sull’account":"Otti Impianti — account request";
    const body=it?"Richiesta (assistenza / accesso ai dati / rettifica / eliminazione account):\n\nEmail account:\n\nDettagli:\n":"Request (support / data access / correction / account deletion):\n\nAccount email:\n\nDetails:\n";
    try {await Linking.openURL(`mailto:${legal.email}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(body)}`);}
    catch {setError(it?`Impossibile aprire l’email. Scrivi direttamente a ${legal.email}.`:`Could not open email. Contact ${legal.email} directly.`);}
  }
  return <SafeAreaView style={{flex:1,backgroundColor:colors.bg}}>
    <WorkspaceBackdrop soft/>
    <AppScrollView contentContainerStyle={{padding:20,gap:18,width:"100%",maxWidth:900,alignSelf:"center",paddingBottom:40}}>
      <View style={{flexDirection:"row",alignItems:"center",justifyContent:"space-between",gap:12}}><BrandLogo size={42}/><View style={{flex:1,minWidth:0}}><Text style={{fontWeight:"800",fontSize:18}}>Otti Impianti</Text></View></View>
      <View style={{flexDirection:"row",alignItems:"center",justifyContent:"space-between",flexWrap:"wrap",gap:12}}><Pressable accessibilityRole="button" onPress={back} style={{minHeight:48,justifyContent:"center",paddingRight:16}}><Text style={{color:colors.blue,fontWeight:"700"}}>‹ {it?"Indietro":"Back"}</Text></Pressable><LanguageSwitcher compact/></View>
      <Card style={{gap:18,padding:22}}>
        <Text accessibilityRole="header" style={{fontSize:28,fontWeight:"800"}}>{titles[page]}</Text>
        <Text style={{color:colors.muted,fontSize:12}}>{it?"Aggiornamento":"Updated"}: {legal.updated}</Text>
        {legalSections(page,it).map(section=><View key={section.title} style={{gap:7}}><Text accessibilityRole="header" style={{fontSize:17,fontWeight:"800"}}>{section.title}</Text><Text selectable style={{lineHeight:23,color:colors.text}}>{section.body}</Text></View>)}
        {page==="account-request"&&<><PrimaryButton label={it?"Apri una richiesta via email":"Open an email request"} onPress={email}/>{!!error&&<Text accessibilityRole="alert" style={{color:colors.red}}>{error}</Text>}</>}
        {page!=="account-request"&&<Pressable accessibilityRole="button" onPress={()=>router.push("/account-request")} style={{minHeight:48,justifyContent:"center"}}><Text style={{color:colors.blue,fontWeight:"700"}}>{it?"Contatta l’azienda":"Contact the company"} ›</Text></Pressable>}
        <Text style={{fontSize:12,color:colors.muted}}>{legal.company} · P.IVA {legal.vat}</Text>
      </Card>
    </AppScrollView>
  </SafeAreaView>;
}

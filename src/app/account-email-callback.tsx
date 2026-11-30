import React, { useEffect, useRef, useState } from "react";
import { ActivityIndicator, Platform } from "react-native";
import * as Linking from "expo-linking";
import { router, useLocalSearchParams } from "expo-router";
import { AppScrollView } from "@/components/AppScrollView";
import { AppText as Text } from "@/components/AppText";
import { Card, Header, PrimaryButton, Screen } from "@/components/ui";
import { useAuth } from "@/context/AuthContext";
import { useLanguage } from "@/context/LanguageContext";
import { useTheme } from "@/theme";
import { finishAccountEmailChange } from "@/lib/accountEmail";

export default function AccountEmailCallback() {
  const {refreshProfile,user}=useAuth(); const {language}=useLanguage(); const it=language==="it"; const {colors}=useTheme();
  const params=useLocalSearchParams<{code?:string;error?:string}>(); const started=useRef(false);
  const [done,setDone]=useState(false),[error,setError]=useState("");
  useEffect(()=>{
    let mounted=true;
    async function finish(value:string|null) {
      if (started.current) return;
      if (!value) {setError(it?"Collegamento non valido.":"Invalid confirmation link."); return;}
      started.current=true;
      if (Platform.OS==="web") window.history.replaceState(null,"","/account-email-callback");
      try {await finishAccountEmailChange(value); await refreshProfile(); if(mounted)setDone(true);}
      catch {if(mounted)setError(it?"Conferma non completata. Apri un collegamento recente sul dispositivo da cui hai richiesto il cambio email. Puoi ancora usare l’indirizzo attuale finché il cambio non è confermato.":"Confirmation could not be completed. Open a recent link on the device where you requested the email change. You can keep using your current address until the change is confirmed.");}
    }
    if (Platform.OS==="web") void finish(window.location.href);
    else if (params.code || params.error) void finish(Linking.createURL("account-email-callback")+(params.code?`?code=${encodeURIComponent(params.code)}`:"?error=confirmation_failed"));
    else void Linking.getInitialURL().then(finish);
    const sub=Linking.addEventListener("url",({url})=>{void finish(url);});
    return ()=>{mounted=false;sub.remove();};
  },[]);
  return <Screen><AppScrollView contentContainerStyle={{flexGrow:1,justifyContent:"center",gap:18,paddingBottom:30,width:"100%",maxWidth:560,alignSelf:"center"}}>
    <Header title={it?"Conferma email":"Email confirmation"}/><Card style={{gap:18,padding:22}}>
      {!done&&!error?<ActivityIndicator color={colors.blue}/>:<>
        <Text style={{lineHeight:22,color:error?colors.red:colors.text}}>{error||(it?"Conferma ricevuta. Se richiesto, conferma anche il collegamento nell’altra casella email.":"Confirmation received. If requested, confirm the link in your other email inbox too.")}</Text>
        <PrimaryButton label={it?"Continua":"Continue"} onPress={()=>router.replace(user ? (user.role==="worker"?"/(worker)/(tabs)/profile":"/(admin)/(tabs)/profile") : "/login")}/>
      </>}
    </Card>
  </AppScrollView></Screen>;
}

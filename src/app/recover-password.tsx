import React, { useEffect, useRef, useState } from "react";
import { KeyboardAvoidingView, Platform, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import * as Linking from "expo-linking";
import { router, useLocalSearchParams } from "expo-router";
import { AppText as Text } from "@/components/AppText";
import { AppScrollView } from "@/components/AppScrollView";
import { Card, PasswordField, PrimaryButton, SecondaryButton } from "@/components/ui";
import { BrandLogo } from "@/components/BrandLogo";
import { PasswordResetDialog } from "@/components/PasswordResetDialog";
import { useTheme } from "@/theme";
import { useLanguage } from "@/context/LanguageContext";
import { useAuth } from "@/context/AuthContext";
import { supabase, demoMode } from "@/lib/supabase";
import { recoveryCodeFromUrl } from "@/lib/recovery";
import { validatePassword, AccountSecurityError } from "@/lib/accountSecurity";
import { authErrorKey, authErrorMessage } from "@/lib/authErrors";

export default function RecoverPassword() {
  const {colors}=useTheme();const {language,t}=useLanguage();const it=language==="it";
  const {recoveringPassword,finishRecovery,refreshProfile,signOut}=useAuth();
  const params=useLocalSearchParams<{code?:string}>();
  const used=useRef(new Set<string>());
  const [checking,setChecking]=useState(true),[password,setPassword]=useState(""),[confirm,setConfirm]=useState(""),[busy,setBusy]=useState(false),[done,setDone]=useState(false),[error,setError]=useState(""),[request,setRequest]=useState(false);
  useEffect(()=>{
    let active=true;
    async function handle(url:string|null) {
      if (!url || demoMode) {if(active)setChecking(false);return;}
      const origin=Platform.OS==="web"&&typeof window!=="undefined"?window.location.origin:undefined;
      const code=recoveryCodeFromUrl(url,origin);
      if (!code||used.current.has(code)){if(active)setChecking(false);return;}
      used.current.add(code);
      if(Platform.OS==="web"&&typeof window!=="undefined")window.history.replaceState(null,"","/recover-password");
      try {
        const {error}=await supabase.auth.exchangeCodeForSession(code);
        if(error)throw error;
      } catch {if(active)setError(it?"Collegamento non valido, scaduto o aperto su un altro dispositivo. Richiedine uno nuovo e aprilo qui.":"This link is invalid, expired or opened on another device. Request a new one and open it here.");}
      finally{if(active)setChecking(false);}
    }
    if(recoveringPassword){setChecking(false);return;}
    void (Platform.OS==="web"&&typeof window!=="undefined"?handle(window.location.href):Linking.getInitialURL().then(handle)).catch(()=>{if(active)setChecking(false);});
    const sub=Linking.addEventListener("url",({url})=>{void handle(url);});
    return()=>{active=false;sub.remove();};
  },[params.code,it]);
  // Supabase words its errors in English. A lost or expired recovery session needs a new link.
  function recoveryErrorMessage(e: unknown) {
    const fallback=it?"Impossibile completare l’aggiornamento. Riprova o richiedi un nuovo collegamento.":"Could not complete the update. Try again or request a new link.";
    return authErrorKey(e)==="session"?fallback:authErrorMessage(e,t,fallback);
  }
  async function save() {
    if(busy||!recoveringPassword||demoMode)return;
    setBusy(true);setError("");
    try {
      validatePassword(password,confirm);
      const {error}=await supabase.auth.updateUser({password});
      if(error)throw error;
      setPassword("");setConfirm("");setDone(true);finishRecovery();
      // A fresh recovery session is kept; old device refresh sessions are revoked.
      const result=await supabase.auth.signOut({scope:"others"}).catch(()=>({error:true}));
      if(result.error)setError(it?"Password aggiornata. Chiudi le altre sessioni da Account → Sicurezza.":"Password updated. Close other sessions from Account → Security.");
      await refreshProfile().catch(()=>setError(it?"Password aggiornata. Accedi nuovamente se l’app non si riapre.":"Password updated. Sign in again if the app does not reopen."));
    }catch(e){
      const code=e instanceof AccountSecurityError?e.code:"";
      setError(code==="password_mismatch"?(it?"Le password non corrispondono.":"The passwords do not match."):code==="weak_password"?(it?"Usa almeno 8 caratteri ed evita password troppo comuni.":"Use at least 8 characters and avoid common passwords."):code==="password_too_long"?(it?"Usa al massimo 128 caratteri.":"Use at most 128 characters."):recoveryErrorMessage(e));
    }finally{setBusy(false);}
  }
  async function cancel(){if(busy)return;try{if(recoveringPassword)await signOut("local");router.replace("/login");}catch{setError(it?"Impossibile uscire. Riprova.":"Could not sign out. Try again.");}}
  return <SafeAreaView style={{flex:1,backgroundColor:"transparent"}}>
    <KeyboardAvoidingView behavior={Platform.OS==="web"?undefined:"padding"} style={{flex:1}}><AppScrollView contentContainerStyle={{flexGrow:1,justifyContent:"center",padding:20,width:"100%",maxWidth:560,alignSelf:"center"}}>
      <Card style={{gap:16,padding:22}}><View style={{flexDirection:"row",justifyContent:"space-between",alignItems:"center"}}><BrandLogo size={44}/></View>
        <Text style={{fontSize:26,fontWeight:"800"}}>{done?(it?"Password aggiornata":"Password updated"):(it?"Reimposta password":"Reset password")}</Text>
        {checking?<Text>{it?"Verifica del collegamento…":"Checking recovery link…"}</Text>:done?<><Text>{it?"La nuova password è pronta.":"Your new password is ready."}</Text><PrimaryButton label={it?"Continua nell’app":"Continue to the app"} onPress={()=>router.replace("/")}/></>:recoveringPassword?<>
          <PasswordField label={it?"Nuova password":"New password"} value={password} onChangeText={setPassword} autoComplete="new-password" textContentType="newPassword" autoCapitalize="none" autoCorrect={false} maxLength={128} editable={!busy}/>
          <PasswordField label={it?"Conferma password":"Confirm password"} value={confirm} onChangeText={setConfirm} autoComplete="new-password" textContentType="newPassword" autoCapitalize="none" autoCorrect={false} maxLength={128} editable={!busy}/>
          <PrimaryButton label={busy?(it?"Aggiornamento…":"Updating…"):(it?"Salva nuova password":"Save new password")} disabled={busy} onPress={save}/>
        </>:<><Text style={{color:colors.muted,lineHeight:21}}>{it?"Apri un collegamento di recupero valido nello stesso browser o dispositivo che lo ha richiesto.":"Open a valid recovery link on the same browser or device that requested it."}</Text><SecondaryButton label={it?"Richiedi nuovo collegamento":"Request a new link"} onPress={()=>setRequest(true)}/></>}
        {!!error&&<Text accessibilityRole="alert" style={{color:colors.red,lineHeight:21}}>{error}</Text>}
        {!done&&<SecondaryButton label={it?"Torna all’accesso":"Back to sign in"} onPress={cancel}/>}
      </Card>
    </AppScrollView></KeyboardAvoidingView><PasswordResetDialog visible={request} onClose={()=>setRequest(false)} initialEmail=""/>
  </SafeAreaView>;
}

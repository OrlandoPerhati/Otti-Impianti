import React, { useEffect, useState } from "react";
import { AppDialog } from "./AppDialog";
import { AppText as Text } from "./AppText";
import { Card, Field, PrimaryButton, SecondaryButton } from "./ui";
import { useTheme } from "@/theme";
import { useLanguage } from "@/context/LanguageContext";
import { requestPasswordReset } from "@/lib/account";
import { demoMode } from "@/lib/supabase";

export function PasswordResetDialog({visible, onClose, initialEmail}: {visible:boolean;onClose:()=>void;initialEmail:string}) {
  const {colors}=useTheme();const {language}=useLanguage();const it=language==="it";
  const [email,setEmail]=useState(initialEmail), [busy,setBusy]=useState(false), [sent,setSent]=useState(false), [error,setError]=useState("");
  const [seconds,setSeconds]=useState(0);
  useEffect(()=>{if(visible){setEmail(initialEmail);setError("");}},[visible,initialEmail]);
  useEffect(()=>{if(seconds<=0)return;const timer=setTimeout(()=>setSeconds(v=>Math.max(0,v-1)),1000);return()=>clearTimeout(timer);},[seconds]);
  async function send() {
    if(busy||seconds>0)return;
    if(!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())){setError(it?"Inserisci un indirizzo email valido.":"Enter a valid email address.");return;}
    setBusy(true);setError("");
    try{await requestPasswordReset(email);setSent(true);setSeconds(60);}catch{setError(it?"Impossibile inviare la richiesta. Riprova più tardi.":"Could not send the request. Please try again later.");}finally{setBusy(false);}
  }
  return <AppDialog visible={visible} onClose={()=>{if(!busy)onClose();}}><Card style={{gap:16,padding:22}}>
    <Text style={{fontSize:22,fontWeight:"800"}}>{it?"Password dimenticata?":"Forgot password?"}</Text>
    <Text style={{color:colors.muted,lineHeight:21}}>{it?"Inserisci la tua email aziendale. Apri il collegamento ricevuto nello stesso browser o dispositivo per scegliere una nuova password.":"Enter your company email. Open the link on the same browser or device to choose a new password."}</Text>
    <Field label="Email" value={email} onChangeText={setEmail} keyboardType="email-address" autoCapitalize="none" autoComplete="email" autoCorrect={false} editable={!busy}/>
    {sent&&<Text accessibilityLiveRegion="polite" style={{color:colors.green,lineHeight:21}}>{demoMode?(it?"Anteprima: nessuna email inviata.":"Preview: no email was sent."):(it?"Se l’indirizzo è collegato a un account, riceverai un collegamento di recupero. Controlla anche la posta indesiderata.":"If the address is associated with an account, you will receive a recovery link. Check your spam folder too.")}</Text>}
    {!!error&&<Text accessibilityRole="alert" style={{color:colors.red}}>{error}</Text>}
    <PrimaryButton label={busy?(it?"Invio…":"Sending…"):seconds>0?`${it?"Riprova tra":"Try again in"} ${seconds}s`:(it?"Invia collegamento":"Send recovery link")} disabled={busy||seconds>0} onPress={send}/>
    <SecondaryButton label={it?"Torna all’accesso":"Back to sign in"} onPress={()=>{if(!busy)onClose();}}/>
  </Card></AppDialog>;
}

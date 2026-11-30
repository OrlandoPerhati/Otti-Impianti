import { useUpdateBlocker } from "@/hooks/useUpdateBlocker";
import React, { useState } from "react";
import { Pressable, View } from "react-native";
import { AppText as Text } from "./AppText";
import { Card, Field, PrimaryButton, SecondaryButton } from "./ui";
import { useAuth } from "@/context/AuthContext";
import { useLanguage } from "@/context/LanguageContext";
import { useTheme } from "@/theme";
import { changeAccountPassword } from "@/lib/account";
import { supabase, demoMode } from "@/lib/supabase";
import { AccountSecurityError } from "@/lib/accountSecurity";

export function PasswordSettings() {
  const {colors} = useTheme();
  const {language} = useLanguage();
  const {user} = useAuth();
  const it = language === "it";
  const [current, setCurrent] = useState("");
  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const [nonce, setNonce] = useState("");
  const [show, setShow] = useState(false);
  const [revokeOthers, setRevokeOthers] = useState(true);
  const [needsCode, setNeedsCode] = useState(false);
  const [busy, setBusy] = useState(false);
  useUpdateBlocker(busy || !!(current || password || confirm || nonce));
  const [error, setError] = useState("");
  const [feedback, setFeedback] = useState("");
  const messages: Record<string,string> = it ? {
    weak_password:"Usa almeno 8 caratteri ed evita password troppo comuni.", password_too_long:"Usa al massimo 128 caratteri.", password_mismatch:"Le nuove password non corrispondono.", same_password:"Scegli una password diversa da quella attuale.", current_password_required:"Inserisci la password attuale.", invalid_current_password:"La password attuale non è corretta.", verification_failed:"Verifica non riuscita. Controlla la connessione e riprova.", session_expired:"Accedi nuovamente prima di modificare la password.", account_mismatch:"L’account è cambiato. Accedi nuovamente.", demo_only:"Anteprima: le password non vengono modificate in modalità demo.", reauthentication_needed:"Per continuare richiedi e inserisci il codice inviato via email.", reauthentication_not_valid:"Codice non valido o scaduto. Richiedine un altro.", over_request_rate_limit:"Troppi tentativi. Attendi prima di riprovare.",
  } : {
    weak_password:"Use at least 8 characters and avoid common passwords.", password_too_long:"Use at most 128 characters.", password_mismatch:"The new passwords do not match.", same_password:"Choose a different password from your current one.", current_password_required:"Enter your current password.", invalid_current_password:"Your current password is incorrect.", verification_failed:"Verification failed. Check your connection and try again.", session_expired:"Sign in again before changing your password.", account_mismatch:"The account changed. Please sign in again.", demo_only:"Preview: passwords are not changed in demo mode.", reauthentication_needed:"Request and enter the email verification code to continue.", reauthentication_not_valid:"The code is invalid or expired. Request another one.", over_request_rate_limit:"Too many attempts. Wait before trying again.",
  };
  async function save() {
    if (busy || !user) return;
    setBusy(true); setError(""); setFeedback("");
    try {
      const result = await changeAccountPassword({userId:user.id,email:user.email,current,password,confirm,nonce:nonce.trim()||undefined,revokeOthers});
      setCurrent(""); setPassword(""); setConfirm(""); setNonce(""); setShow(false); setNeedsCode(false);
      setFeedback(result.otherSessionsRevoked === false ? (it ? "Password aggiornata. Non è stato possibile chiudere le altre sessioni; usa Esci da tutti i dispositivi." : "Password updated. Other sessions could not be closed; use Sign out on all devices.") : (it ? "Password aggiornata correttamente." : "Your password has been updated."));
    } catch (e) {
      const code = e instanceof AccountSecurityError ? e.code : "";
      if (code.startsWith("reauthentication")) setNeedsCode(true);
      setError(messages[code] || (it ? "Impossibile aggiornare la password. Riprova." : "Could not update the password. Please try again."));
    } finally {setBusy(false);}
  }
  async function sendCode() {
    if (busy || demoMode) return;
    setBusy(true); setError("");
    try {
      const {error} = await supabase.auth.reauthenticate();
      if (error) throw error;
      setFeedback(it ? "Codice inviato alla tua email." : "A verification code was sent to your email.");
    } catch {setError(it ? "Impossibile inviare il codice. Riprova più tardi." : "Could not send the code. Try again later.");}
    finally {setBusy(false);}
  }
  return <Card style={{gap:16,padding:20}}>
    <Text style={{fontSize:20,fontWeight:"800"}}>{it ? "Cambia password" : "Change password"}</Text>
    <Text style={{color:colors.muted,lineHeight:21}}>{it ? "Conferma la password attuale e scegli una nuova password di almeno 8 caratteri." : "Confirm your current password and choose a new one with at least 8 characters."}</Text>
    <Field label={it ? "Password attuale" : "Current password"} value={current} onChangeText={setCurrent} secureTextEntry={!show} autoComplete="current-password" textContentType="password" autoCapitalize="none" autoCorrect={false} editable={!busy}/>
    <Field label={it ? "Nuova password" : "New password"} value={password} onChangeText={setPassword} secureTextEntry={!show} autoComplete="new-password" textContentType="newPassword" autoCapitalize="none" autoCorrect={false} maxLength={128} editable={!busy}/>
    <Field label={it ? "Conferma nuova password" : "Confirm new password"} value={confirm} onChangeText={setConfirm} secureTextEntry={!show} autoComplete="new-password" textContentType="newPassword" autoCapitalize="none" autoCorrect={false} maxLength={128} editable={!busy}/>
    <Pressable accessibilityRole="checkbox" accessibilityState={{checked:show}} aria-checked={show} onPress={()=>setShow(v=>!v)} style={{minHeight:48,justifyContent:"center"}}><Text style={{color:colors.blue,fontWeight:"700"}}>{show ? (it ? "Nascondi password" : "Hide passwords") : (it ? "Mostra password" : "Show passwords")}</Text></Pressable>
    <Pressable accessibilityRole="checkbox" accessibilityState={{checked:revokeOthers}} aria-checked={revokeOthers} onPress={()=>setRevokeOthers(v=>!v)} style={{minHeight:48,flexDirection:"row",alignItems:"center",gap:10}}>
      <Text style={{fontSize:22,color:colors.blue}}>{revokeOthers ? "☑" : "☐"}</Text><Text style={{flex:1}}>{it ? "Esci dagli altri dispositivi dopo la modifica" : "Sign out other devices after changing the password"}</Text>
    </Pressable>
    {needsCode && <View style={{gap:12}}><SecondaryButton label={it ? "Invia codice di verifica" : "Send verification code"} onPress={sendCode}/><Field label={it ? "Codice email" : "Email verification code"} value={nonce} onChangeText={setNonce} keyboardType="number-pad" autoComplete="one-time-code" autoCapitalize="none"/></View>}
    {!!error && <Text accessibilityRole="alert" style={{color:colors.red,lineHeight:21}}>{error}</Text>}
    {!!feedback && <Text accessibilityLiveRegion="polite" style={{color:colors.green,lineHeight:21}}>{feedback}</Text>}
    <PrimaryButton label={busy ? (it ? "Aggiornamento…" : "Updating…") : (it ? "Aggiorna password" : "Update password")} disabled={busy} onPress={save}/>
  </Card>;
}

import React, { useEffect, useRef, useState } from "react";
import { ActivityIndicator, Pressable, View } from "react-native";
import { router, useLocalSearchParams } from "expo-router";
import { AppScrollView } from "./AppScrollView";
import { AppText as Text } from "./AppText";
import { AppDialog } from "./AppDialog";
import { Card, Field, Header, Pill, PrimaryButton, Screen, SecondaryButton } from "./ui";
import { LevelChoices } from "./EmploymentLevel";
import { useAuth } from "@/context/AuthContext";
import { useLanguage } from "@/context/LanguageContext";
import { errorMessage } from "@/lib/errorMessages";
import { useTheme } from "@/theme";
import { AccountDetails, fetchAccountDetails, normalizeAccountInput, saveAccountDetails, changeOtherAccountEmail } from "@/lib/accountProfiles";
import { requestOwnEmailChange } from "@/lib/accountEmail";
import { demoMode } from "@/lib/supabase";
import { useUpdateBlocker } from "@/hooks/useUpdateBlocker";

export function EditAccountScreen() {
  const {user, refreshProfile} = useAuth(); const {language, t} = useLanguage(); const it = language === "it";
  const {colors} = useTheme(); const {userId} = useLocalSearchParams<{userId?: string}>();
  const targetId = typeof userId === "string" ? userId.toLowerCase() : user?.id || "";
  const self = targetId === user?.id;
  const [details, setDetails] = useState<AccountDetails | null>(null);
  const [fullName, setFullName] = useState(""), [phone, setPhone] = useState(""), [email, setEmail] = useState(""), [level, setLevel] = useState("");
  const [loading, setLoading] = useState(true), [busy, setBusy] = useState(false), [error, setError] = useState("");
  const [confirmEmail, setConfirmEmail] = useState(false), [notice, setNotice] = useState("");
  const [attempt, setAttempt] = useState(0); const request = useRef(0);
  const allowed = !!user && (self || user.role === "admin");
  useUpdateBlocker(busy || !!details && (fullName !== details.fullName || phone !== details.phone || email !== details.email || level !== details.employmentLevel));
  useEffect(() => {
    const sequence = ++request.current; let mounted = true;
    setDetails(null); setError(""); setNotice(""); setLoading(true);
    if (!user || !allowed) {setLoading(false); return;}
    void fetchAccountDetails(targetId, user).then(value => {
      if (!mounted || sequence !== request.current) return;
      setDetails(value); setFullName(value.fullName); setPhone(value.phone); setEmail(value.email); setLevel(value.employmentLevel);
    }).catch(e => {if (mounted && sequence === request.current) setError(errorMessage(e, t, it ? "Caricamento non riuscito." : "Could not load account."));})
      .finally(() => {if (mounted && sequence === request.current) setLoading(false);});
    return () => {mounted = false;};
  }, [targetId, user?.id, user?.role, allowed, attempt, it]);
  function back() {
    if (busy) return;
    if (router.canGoBack()) router.back();
    else router.replace(user?.role === "worker" ? "/(worker)/(tabs)/profile" : "/(admin)/(tabs)/profile");
  }
  async function save(confirmed = false) {
    if (!details || !user || busy || !allowed) return;
    setError(""); let saved = false, changingEmail = false;
    try {
      const clean = normalizeAccountInput(fullName, phone, email);
      const emailChanged = clean.email !== details.email.toLowerCase();
      changingEmail = emailChanged;
      if (emailChanged && !self && !confirmed) {setConfirmEmail(true); return;}
      setBusy(true); setConfirmEmail(false);
      await saveAccountDetails({id: targetId, fullName: clean.fullName, phone: clean.phone,
        ...(user.role === "admin" && details.role !== "admin" ? {employmentLevel: level} : {})});
      saved = true;
      if (emailChanged) {
        if (self) await requestOwnEmailChange(targetId, clean.email);
        else await changeOtherAccountEmail(targetId, clean.email);
      }
      if (self) await refreshProfile();
      if (emailChanged && self && !demoMode) {
        setNotice(it ? "Dati salvati. Controlla la nuova email e quella attuale: conferma i collegamenti richiesti per completare il cambio. Aprili su questo dispositivo."
          : "Details saved. Check your new and current email addresses and confirm the requested links to finish the change. Open them on this device.");
        setDetails({...details, fullName: clean.fullName, phone: clean.phone, pendingEmail: clean.email});
      } else {
        if (router.canGoBack()) router.back();
        else router.replace(user.role === "worker" ? "/(worker)/(tabs)/profile" : "/(admin)/(tabs)/profile");
      }
    } catch (e) {
      const message = errorMessage(e, t, (it ? "Salvataggio non riuscito." : "Could not save changes."));
      setError(saved ? `${changingEmail
        ? (it ? "Nome e telefono salvati. Impossibile completare il cambio email:" : "Name and phone saved. Could not complete the email change:")
        : (it ? "Dati salvati. Impossibile aggiornare la schermata:" : "Details saved. Could not refresh the account:")} ${message}` : message);
      if (saved && self) await refreshProfile().catch(() => {});
    } finally {setBusy(false);}
  }
  return <Screen><AppScrollView contentContainerStyle={{gap:16, paddingBottom:32, width:"100%",maxWidth:700,alignSelf:"center"}}>
    <Pressable disabled={busy} accessibilityRole="button" onPress={back} style={{minHeight:48,justifyContent:"center",alignSelf:"flex-start"}}>
      <Text style={{color:colors.blue,fontWeight:"800"}}>‹ {it ? "Indietro" : "Back"}</Text>
    </Pressable>
    <Header title={it ? "Modifica dati" : "Edit details"}/>
    {!allowed ? <Card><Text>{it ? "Non puoi modificare questo account." : "You cannot edit this account."}</Text></Card>
      : loading ? <ActivityIndicator color={colors.blue}/>
      : !details ? <Card style={{gap:14}}><Text accessibilityRole="alert" style={{color:colors.red}}>{error}</Text><SecondaryButton label={it ? "Riprova" : "Retry"} onPress={() => setAttempt(v => v + 1)}/></Card>
      : <>
        <Card style={{gap:18,padding:20}}>
          <Pill label={t(`common.${details.role === "admin" ? "admin" : "worker"}`)}/>
          <Field label={it ? "Nome completo" : "Full name"} value={fullName} onChangeText={setFullName} autoComplete="name" maxLength={120} editable={!busy && !notice}/>
          <Field label={it ? "Telefono" : "Phone"} value={phone} onChangeText={setPhone} keyboardType="phone-pad" autoComplete="tel" maxLength={40} editable={!busy && !notice}/>
          <Field label="Email" value={email} onChangeText={setEmail} keyboardType="email-address" autoCapitalize="none" autoCorrect={false} autoComplete="email" maxLength={254} editable={!busy && !notice}/>
          <Text style={{color:colors.muted,lineHeight:21}}>{self
            ? (it ? "Un nuovo indirizzo deve essere confermato via email prima di sostituire quello attuale." : "A new address must be confirmed by email before it replaces your current address.")
            : (it ? "Cambiando email aggiorni subito l’indirizzo usato per accedere. I metodi Google già collegati restano invariati." : "Changing the email immediately updates the address used to sign in. Existing linked Google sign-in methods stay connected.")}</Text>
          {!!details.pendingEmail && !notice && <Text style={{color:colors.muted,lineHeight:21}}>{it ? "Conferma email in attesa:" : "Email confirmation pending:"} {details.pendingEmail}</Text>}
        </Card>
        {user?.role === "admin" && details.role !== "admin" && !notice && <Card style={{gap:14}}>
          <Text style={{fontWeight:"800"}}>{it ? "Qualifica professionale" : "Employment level"}</Text>
          <View pointerEvents={busy ? "none" : "auto"}><LevelChoices value={level} onChange={setLevel}/></View>
        </Card>}
        {!!error && <Text accessibilityRole="alert" style={{color:colors.red,lineHeight:22}}>{error}</Text>}
        {!!notice ? <><Card><Text accessibilityLiveRegion="polite" style={{color:colors.green,lineHeight:22}}>{notice}</Text></Card><PrimaryButton label={it ? "Fine" : "Done"} onPress={back}/></>
          : <><PrimaryButton label={busy ? (it ? "Salvataggio…" : "Saving…") : (it ? "Salva modifiche" : "Save changes")} disabled={busy} onPress={() => void save()}/>
            <SecondaryButton label={it ? "Annulla" : "Cancel"} onPress={back}/></>}
      </>}
  </AppScrollView>
  <AppDialog visible={confirmEmail} onClose={() => {if (!busy) setConfirmEmail(false);}}><Card style={{gap:16,padding:22}}>
    <Text style={{fontSize:21,fontWeight:"800"}}>{it ? "Cambiare l’email di accesso?" : "Change the sign-in email?"}</Text>
    <Text style={{lineHeight:22}}>{details?.fullName}</Text><Text selectable style={{fontWeight:"700"}}>{email.trim()}</Text>
    <Text style={{color:colors.muted,lineHeight:22}}>{it ? "L’account userà subito questo indirizzo per accedere e recuperare la password. Controlla che sia corretto." : "The account will immediately use this address for sign-in and password recovery. Check that it is correct."}</Text>
    <PrimaryButton label={it ? "Conferma e salva" : "Confirm and save"} onPress={() => void save(true)} disabled={busy}/>
    <SecondaryButton label={it ? "Annulla" : "Cancel"} onPress={() => {if (!busy) setConfirmEmail(false);}}/>
  </Card></AppDialog></Screen>;
}

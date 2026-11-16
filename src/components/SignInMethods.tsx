import React, { useEffect, useState } from "react";
import { View } from "react-native";
import { AppText as Text } from "./AppText";
import { Card, SecondaryButton } from "./ui";
import { SocialSignInButtons } from "./SocialSignInButtons";
import { useAuth } from "@/context/AuthContext";
import { useLanguage } from "@/context/LanguageContext";
import { useTheme } from "@/theme";
import { demoMode, supabase } from "@/lib/supabase";
import { beginSocialAuth, socialErrorMessage, SocialProvider } from "@/lib/socialAuth";

export function SignInMethods() {
  const {user, refreshProfile} = useAuth(); const {language} = useLanguage(); const it = language === "it"; const {colors} = useTheme();
  const [connected, setConnected] = useState<string[]>(demoMode ? ["email"] : []);
  const [busy, setBusy] = useState<SocialProvider | null>(null), [checking, setChecking] = useState(!demoMode);
  const [error, setError] = useState(""), [feedback, setFeedback] = useState("");
  async function refresh() {
    if (demoMode || !user) return;
    setChecking(true); setError("");
    try {
      const {data, error} = await supabase.auth.getUser();
      if (error || data.user?.id !== user.id) throw error || new Error();
      setConnected((data.user.identities || []).map(identity => identity.provider));
    } catch {setError(it?"Impossibile caricare i metodi di accesso. Riprova.":"Could not load sign-in methods. Please try again.");}
    finally {setChecking(false);}
  }
  useEffect(() => {void refresh();}, [user?.id]);
  async function connect(provider: SocialProvider) {
    if (busy || checking || !user) return;
    setBusy(provider); setError(""); setFeedback("");
    try {
      const result = await beginSocialAuth(provider, user.id);
      if (result === "complete") {await refreshProfile(); await refresh(); setFeedback(it?"Metodo di accesso collegato.":"Sign-in method connected.");}
    } catch (error) {setError(socialErrorMessage(error, it));}
    finally {setBusy(null);}
  }
  return <Card style={{gap:16,padding:20}}>
    <Text style={{color:colors.muted,lineHeight:21}}>{it?"Collega Google al tuo account aziendale per accedere più velocemente.":"Connect Google to your company account for quicker sign-in."}</Text>
    {connected.includes("email")&&<View style={{gap:4,paddingBottom:4}}><Text style={{fontWeight:"700"}}>{it?"Email e password":"Email and password"}</Text><Text selectable style={{color:colors.muted,flexShrink:1}}>{user?.email}</Text></View>}
    {checking?<Text>{it?"Caricamento…":"Loading…"}</Text>:<SocialSignInButtons onPress={connect} busy={busy} connect connected={connected} disabled={!!error&&!connected.length}/>}
    {!!error&&<><Text accessibilityRole="alert" style={{color:colors.red,lineHeight:21}}>{error}</Text><SecondaryButton label={it?"Riprova":"Try again"} onPress={()=>void refresh()}/></>}
    {!!feedback&&<Text accessibilityLiveRegion="polite" style={{color:colors.green}}>{feedback}</Text>}
  </Card>;
}

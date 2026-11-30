import React, { useCallback, useEffect, useState } from "react";
import { BackHandler, Platform, Pressable, View } from "react-native";
import { router, useFocusEffect, useLocalSearchParams } from "expo-router";
import { MaterialCommunityIcons } from "@expo/vector-icons";
import { AppText as Text } from "./AppText";
import { AppScrollView } from "./AppScrollView";
import { AppDialog } from "./AppDialog";
import { PasswordSettings } from "./PasswordSettings";
import { PasswordResetDialog } from "./PasswordResetDialog";
import { SignInMethods } from "./SignInMethods";
import { LanguageSwitcher } from "./LanguageSwitcher";
import { ReminderSettings } from "./ReminderSettings";
import { Card, DangerButton, Header, Pill, Screen, SecondaryButton } from "./ui";
import { HoverableRow } from "./HoverableRow";
import { useTheme } from "@/theme";
import { useLanguage } from "@/context/LanguageContext";
import { useAuth } from "@/context/AuthContext";
import { demoMode, supabase } from "@/lib/supabase";

type Section = "overview" | "details" | "settings" | "security" | "methods" | "password" | "devices" | "privacy";
type Icon = React.ComponentProps<typeof MaterialCommunityIcons>["name"];

function AccountRow({label, icon, onPress}: {label: string; icon: Icon; onPress: () => void}) {
  const {colors} = useTheme();
  return <HoverableRow compact accessibilityRole="button" accessibilityLabel={label} onPress={onPress}
    style={{paddingHorizontal:12,paddingVertical:14,minHeight:62,flexDirection:"row",alignItems:"center",gap:13}}>
    <MaterialCommunityIcons name={icon} color={colors.blue} size={22}/>
    <Text style={{flex:1,minWidth:0,fontSize:15,fontWeight:"700"}}>{label}</Text>
    <MaterialCommunityIcons name="chevron-right" color={colors.muted} size={21}/>
  </HoverableRow>;
}

function PasswordOptions() {
  const {user} = useAuth(); const {language} = useLanguage(); const it = language === "it"; const {colors} = useTheme();
  const [hasPassword, setHasPassword] = useState<boolean | null>(demoMode ? true : null);
  const [failed, setFailed] = useState(false), [reset, setReset] = useState(false), [attempt, setAttempt] = useState(0);
  useEffect(() => {
    let active = true;
    if (!demoMode) void supabase.auth.getUser().then(({data,error}) => {
      if (!active) return;
      if (error || data.user?.id !== user?.id) {setFailed(true); return;}
      setHasPassword(data.user.identities?.some(identity => identity.provider === "email") || false);
    }).catch(()=>{if(active)setFailed(true);});
    return () => {active=false;};
  }, [user?.id, attempt]);
  if (failed) return <Card style={{gap:14}}><Text>{it?"Impossibile caricare le impostazioni della password.":"Could not load password settings."}</Text><SecondaryButton label={it?"Riprova":"Try again"} onPress={()=>{setFailed(false);setAttempt(value=>value+1);}}/></Card>;
  if (hasPassword === null) return <Card><Text>{it?"Caricamento…":"Loading…"}</Text></Card>;
  if (hasPassword) return <PasswordSettings/>;
  return <Card style={{gap:16,padding:20}}>
    <Text style={{color:colors.muted,lineHeight:21}}>{it?"Usi un account collegato per accedere. Per aggiungere una password, verifica la tua email con un collegamento sicuro.":"You use a connected account to sign in. To add a password, verify your email using a secure link."}</Text>
    <SecondaryButton label={it?"Imposta una password via email":"Set up an email password"} onPress={()=>setReset(true)}/>
    <PasswordResetDialog visible={reset} initialEmail={user?.email || ""} onClose={()=>setReset(false)}/>
  </Card>;
}

export function AccountScreen() {
  const {colors} = useTheme(); const {language,t} = useLanguage(); const it = language === "it";
  const {user,signOut,refreshProfile} = useAuth(); const params = useLocalSearchParams<{section?: string}>();
  const [section,setSection] = useState<Section>(params.section === "methods" ? "methods" : "overview");
  const [logoutScope,setLogoutScope] = useState<"local" | "global" | null>(null);
  const [busy,setBusy] = useState(false), [error,setError] = useState("");
  const [lastSignIn,setLastSignIn] = useState("");
  const [refreshing,setRefreshing] = useState(false);
  const body = {color:colors.muted,lineHeight:21};
  const heading = {fontSize:20,fontWeight:"800" as const};
  const role = t(`common.${user?.role === "worker" ? "worker" : user?.role === "supervisor" ? "supervisor" : "admin"}`);
  const titles: Record<Section,string> = {
    overview: "Account", details: it?"Dati personali":"Personal details", settings: it?"Preferenze":"Preferences",
    security: it?"Accesso e sicurezza":"Sign-in & security", methods: it?"Metodi di accesso":"Sign-in methods",
    password: "Password", devices: it?"Dispositivi":"Devices", privacy: it?"Privacy e assistenza":"Privacy & support",
  };
  const parent: Section = ["methods","password","devices"].includes(section) ? "security" : "overview";
  useEffect(()=>{if(params.section === "methods"){setSection("methods");router.setParams({section:undefined});}}, [params.section]);
  useFocusEffect(useCallback(()=>()=>{setSection("overview");setLogoutScope(null);},[]));
  useEffect(()=>{
    if (Platform.OS !== "android" || section === "overview") return;
    const listener = BackHandler.addEventListener("hardwareBackPress",()=>{setSection(parent);return true;});
    return () => listener.remove();
  }, [section,parent]);
  useEffect(()=>{
    let active = true;
    if (section === "devices" && !demoMode) void supabase.auth.getUser().then(({data})=>{if(active && data.user && data.user.id===user?.id)setLastSignIn(data.user.last_sign_in_at || "");}).catch(()=>{});
    return ()=>{active=false;};
  }, [section,user?.id]);
  async function logout() {
    if (busy || !logoutScope) return;
    setBusy(true);setError("");
    try {await signOut(logoutScope);router.replace("/login");}
    catch {setError(it?"Impossibile uscire. Controlla la connessione e riprova.":"Could not sign out. Check your connection and try again.");}
    finally {setBusy(false);}
  }
  async function refreshDetails() {
    if (refreshing) return;
    setRefreshing(true);
    try {await refreshProfile();} catch {} finally {setRefreshing(false);}
  }
  return <Screen onRefresh={refreshDetails} refreshing={refreshing}>
    <AppScrollView key={section} contentContainerStyle={{gap:14,paddingBottom:30,width:"100%",maxWidth:760,alignSelf:"center"}}>
      {section !== "overview"&&<Pressable accessibilityRole="button" accessibilityLabel={it?`Torna a ${titles[parent]}`:`Back to ${titles[parent]}`} onPress={()=>setSection(parent)}
        style={{minHeight:48,flexDirection:"row",alignItems:"center",gap:5,alignSelf:"flex-start",maxWidth:"100%",paddingRight:12}}>
        <MaterialCommunityIcons name="chevron-left" size={23} color={colors.linkOnBackdrop}/><Text style={{color:colors.blue,fontWeight:"700",flexShrink:1}}>{titles[parent]}</Text>
      </Pressable>}
      <Header title={titles[section]}/>
      {section === "overview"&&<>
        <HoverableRow accessibilityRole="button" accessibilityLabel={it?"Apri dati personali":"Open personal details"} onPress={()=>setSection("details")}>
          <Card style={{padding:20,gap:14,width:"100%"}}>
            <View style={{flexDirection:"row",alignItems:"center",gap:14}}>
              <View style={{width:54,height:54,borderRadius:18,backgroundColor:colors.blueSoft,alignItems:"center",justifyContent:"center"}}>
                <Text style={{fontSize:23,fontWeight:"800",color:colors.blue}}>{user?.fullName.trim().slice(0,1).toUpperCase()}</Text>
              </View>
              <View style={{flex:1,minWidth:0}}><Text style={{fontSize:20,fontWeight:"800"}}>{user?.fullName}</Text></View>
              <MaterialCommunityIcons name="chevron-right" size={22} color={colors.muted}/>
            </View>
            <Text style={{color:colors.muted,fontSize:14}}>{user?.email}</Text><Pill label={role}/>
          </Card>
        </HoverableRow>
        <Card style={{padding:6}}>
          <AccountRow label={titles.security} icon="shield-lock-outline" onPress={()=>setSection("security")}/>
          <AccountRow label={titles.settings} icon="tune-variant" onPress={()=>setSection("settings")}/>
          <AccountRow label={titles.privacy} icon="help-circle-outline" onPress={()=>setSection("privacy")}/>
          {user?.role === "admin" && <AccountRow label={it?"Account aziendali":"Company accounts"} icon="account-group-outline" onPress={()=>router.push("/(admin)/accounts")}/>}
        </Card>
        <DangerButton subtle icon="logout" label={it?"Esci":"Sign out"} onPress={()=>setLogoutScope("local")}/>
      </>}
      {section === "details"&&<Card style={{padding:20,gap:18}}>
        {[{label:it?"Nome completo":"Full name",value:user?.fullName},{label:it?"Telefono":"Phone",value:user?.phone || "—"},{label:"Email",value:user?.email},{label:it?"Ruolo":"Role",value:role}].map(row=><View key={row.label} style={{gap:5}}><Text style={{color:colors.muted,fontSize:12,fontWeight:"700"}}>{row.label}</Text><Text selectable style={{fontSize:16,fontWeight:"600"}}>{row.value}</Text></View>)}
        <SecondaryButton label={it?"Modifica dati":"Edit details"} onPress={()=>router.push(user?.role === "worker" ? "/(worker)/edit-account" : "/(admin)/edit-account")}/>
      </Card>}
      {section === "settings"&&<>
        <Card style={{gap:16,padding:20}}><Text style={heading}>{it?"Lingua":"Language"}</Text><LanguageSwitcher/></Card>
        {user?.role === "worker"&&<ReminderSettings/>}
      </>}
      {section === "security"&&<Card style={{padding:6}}>
        <AccountRow label={titles.methods} icon="login-variant" onPress={()=>setSection("methods")}/>
        <AccountRow label={it?"Gestisci password":"Manage password"} icon="key-outline" onPress={()=>setSection("password")}/>
        <AccountRow label={it?"Dispositivi e sessioni":"Devices & sessions"} icon="cellphone-link" onPress={()=>setSection("devices")}/>
      </Card>}
      {section === "methods"&&<SignInMethods/>}
      {section === "password"&&<PasswordOptions/>}
      {section === "devices"&&<Card style={{gap:16,padding:20}}>
        <Text style={{fontWeight:"700"}}>{it?"Dispositivo attuale":"Current device"}</Text>
        <Text style={body}>{Platform.OS === "web" ? (it?"Browser web":"Web browser") : Platform.OS === "ios" ? "iPhone / iPad" : "Android"}</Text>
        {!!lastSignIn&&<Text style={body}>{it?"Ultimo accesso":"Last sign-in"}: {new Date(lastSignIn).toLocaleString(it?"it-IT":"en-GB")}</Text>}
        <DangerButton subtle icon="logout" label={it?"Esci da questo dispositivo":"Sign out on this device"} onPress={()=>setLogoutScope("local")}/>
        <DangerButton subtle icon="logout-variant" label={it?"Esci da tutti i dispositivi":"Sign out on all devices"} onPress={()=>setLogoutScope("global")}/>
      </Card>}
      {section === "privacy"&&<Card style={{padding:6}}>
        {([{path:"/privacy",label:it?"Informativa privacy":"Privacy policy",icon:"shield-account-outline"},
          {path:"/terms",label:it?"Condizioni d’uso":"Terms of use",icon:"file-document-outline"},
          {path:"/cookies",label:it?"Cookie e memoria":"Cookies & storage",icon:"cookie-outline"},
          {path:"/account-request",label:it?"Assistenza e richieste sui dati":"Support & data requests",icon:"help-circle-outline"}] as const).map(link=><AccountRow key={link.path} label={link.label} icon={link.icon} onPress={()=>router.push(link.path)}/>)}
        {user?.role === "admin"&&<AccountRow label={t("common.activityLog")} icon="history" onPress={()=>router.push("/(admin)/activity")}/>}
      </Card>}
    </AppScrollView>
    <AppDialog visible={!!logoutScope} onClose={()=>{if(!busy)setLogoutScope(null);}}><Card style={{gap:16,padding:22}}>
      <Text style={heading}>{logoutScope === "global" ? (it?"Uscire da tutti i dispositivi?":"Sign out on all devices?") : (it?"Uscire dall’account?":"Sign out of your account?")}</Text>
      <Text style={body}>{logoutScope === "global" ? (it?"Uscirai anche da questo dispositivo. Le altre sessioni potrebbero richiedere un breve periodo per chiudersi.":"You will also be signed out here. Other sessions can take a short time to close.") : (it?"Potrai accedere nuovamente quando vuoi.":"You can sign in again whenever you need.")}</Text>
      {!!error&&<Text accessibilityRole="alert" style={{color:colors.red}}>{error}</Text>}
      <DangerButton icon="logout" label={busy?(it?"Uscita…":"Signing out…"):(it?"Esci":"Sign out")} onPress={logout} disabled={busy}/>
      <SecondaryButton label={it?"Annulla":"Cancel"} onPress={()=>{if(!busy)setLogoutScope(null);}}/>
    </Card></AppDialog>
  </Screen>;
}

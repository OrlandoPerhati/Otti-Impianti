import React, { useCallback, useRef, useState } from "react";
import { ActivityIndicator, Pressable, View } from "react-native";
import { Redirect, router, useFocusEffect } from "expo-router";
import { AppScrollView } from "@/components/AppScrollView";
import { AppText as Text } from "@/components/AppText";
import { Card, Field, Header, Pill, Screen, SecondaryButton } from "@/components/ui";
import { HoverableRow } from "@/components/HoverableRow";
import { useAuth } from "@/context/AuthContext";
import { useLanguage } from "@/context/LanguageContext";
import { errorMessage } from "@/lib/errorMessages";
import { useTheme } from "@/theme";
import { AccountDetails, fetchCompanyAccounts } from "@/lib/accountProfiles";

export default function CompanyAccounts() {
  const {user} = useAuth(); const {language, t} = useLanguage(); const it = language === "it"; const {colors} = useTheme();
  const [accounts, setAccounts] = useState<AccountDetails[]>([]), [search, setSearch] = useState("");
  const [loading, setLoading] = useState(false), [error, setError] = useState(""); const request = useRef(0);
  const load = useCallback(async () => {
    if (!user || user.role !== "admin") return;
    const sequence = ++request.current; setLoading(true); setError("");
    try {const rows = await fetchCompanyAccounts(user); if (sequence === request.current) setAccounts(rows);}
    catch (e) {if (sequence === request.current) setError(errorMessage(e, t, (it ? "Caricamento non riuscito." : "Could not load accounts.")));}
    finally {if (sequence === request.current) setLoading(false);}
  }, [user?.id, user?.role, it]);
  useFocusEffect(useCallback(() => {void load(); return () => {request.current++;};}, [load]));
  if (user?.role !== "admin") return <Redirect href="/"/>;
  const visible = accounts.filter(a => `${a.fullName} ${a.email}`.toLowerCase().includes(search.trim().toLowerCase()));
  return <Screen onRefresh={load} refreshing={loading}><AppScrollView contentContainerStyle={{gap:14,paddingBottom:30,width:"100%",maxWidth:850,alignSelf:"center"}}>
    <Pressable accessibilityRole="button" onPress={() => router.canGoBack() ? router.back() : router.replace("/(admin)/(tabs)/profile")} style={{minHeight:48,justifyContent:"center",alignSelf:"flex-start"}}>
      <Text style={{color:colors.blue,fontWeight:"800"}}>‹ {it ? "Indietro" : "Back"}</Text>
    </Pressable>
    <Header title={it ? "Account aziendali" : "Company accounts"}/>
    <Text style={{color:colors.muted,lineHeight:21}}>{it ? "Apri un account per modificarne i dati personali." : "Open an account to edit its personal details."}</Text>
    <Field label={it ? "Cerca per nome o email" : "Search by name or email"} value={search} onChangeText={setSearch} autoCorrect={false}/>
    {!!error && <Card style={{gap:12}}><Text accessibilityRole="alert" style={{color:colors.red}}>{error}</Text><SecondaryButton label={it ? "Riprova" : "Retry"} onPress={() => void load()}/></Card>}
    {loading && <ActivityIndicator color={colors.blue}/>}
    {visible.map(a => <HoverableRow key={a.id} accessibilityRole="button" accessibilityLabel={`${it ? "Modifica" : "Edit"} ${a.fullName}`}
      onPress={() => router.push({pathname:"/(admin)/edit-account",params:{userId:a.id}})}>
      <Card style={{gap:12,width:"100%"}}><View style={{flexDirection:"row",alignItems:"center",gap:10}}>
        <View style={{flex:1,minWidth:0,gap:5}}><Text style={{fontWeight:"800",fontSize:17}}>{a.fullName}{a.id === user.id ? (it ? " (tu)" : " (you)") : ""}</Text>
          <Text style={{color:colors.muted,flexShrink:1}}>{a.email}</Text></View>
        <Text style={{color:colors.blue,fontSize:25}}>›</Text>
      </View><View style={{flexDirection:"row",flexWrap:"wrap",gap:8}}><Pill label={t(`common.${a.role === "admin" ? "admin" : "worker"}`)}/>{!a.active && <Pill label={it ? "NON ATTIVO" : "INACTIVE"} tone="orange"/>}</View></Card>
    </HoverableRow>)}
    {!loading && !error && !visible.length && <Card><Text>{it ? "Nessun account trovato." : "No accounts found."}</Text></Card>}
  </AppScrollView></Screen>;
}

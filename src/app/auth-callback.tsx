import React, { useEffect, useRef, useState } from "react";
import { ActivityIndicator, Platform, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import * as Linking from "expo-linking";
import { router, useLocalSearchParams } from "expo-router";
import { Card, PrimaryButton } from "@/components/ui";
import { AppText as Text } from "@/components/AppText";
import { WorkspaceBackdrop } from "@/components/WorkspaceBackdrop";
import { AppScrollView } from "@/components/AppScrollView";
import { BrandLogo } from "@/components/BrandLogo";
import { finishSocialAuth, socialErrorMessage } from "@/lib/socialAuth";
import { useAuth } from "@/context/AuthContext";
import { useLanguage } from "@/context/LanguageContext";
import { useTheme } from "@/theme";
import { supabase } from "@/lib/supabase";

export default function AuthCallback() {
  const {language} = useLanguage(); const it = language === "it"; const {colors} = useTheme();
  const {refreshProfile, error: profileError} = useAuth();
  const params = useLocalSearchParams<{code?: string; error?: string}>();
  const started = useRef(false), mounted = useRef(false); const [error,setError] = useState("");
  useEffect(() => {
    mounted.current = true;
    async function finish(value: string | null) {
      if (started.current) return;
      if (!value) {if(mounted.current)setError(socialErrorMessage(null,it));return;}
      started.current = true;
      if (Platform.OS === "web") window.history.replaceState(null, "", "/auth-callback");
      try {
        const result = await finishSocialAuth(value);
        await refreshProfile();
        if (!mounted.current) return;
        if (result.mode === "link") {
          const {data,error} = await supabase.from("profiles").select("role").eq("id",result.userId).single();
          if (error || !data) throw new Error();
          router.replace({pathname:data.role === "worker" ? "/(worker)/(tabs)/profile" : "/(admin)/(tabs)/profile",params:{section:"methods"}});
        } else router.replace("/");
      } catch (error) {if (mounted.current)setError(socialErrorMessage(error,it));}
    }
    if (Platform.OS === "web") void finish(window.location.href);
    else {
      if (typeof params.code === "string") void finish(Linking.createURL("auth-callback")+"?code="+encodeURIComponent(params.code));
      else if (typeof params.error === "string") void finish(Linking.createURL("auth-callback")+"?error=access_denied");
      else void Linking.getInitialURL().then(finish).catch(()=>{if(mounted.current)setError(socialErrorMessage(null,it));});
    }
    const subscription = Linking.addEventListener("url",({url})=>{void finish(url);});
    return () => {mounted.current=false;subscription.remove();};
  }, []);
  return <SafeAreaView style={{flex:1,backgroundColor:colors.bg}}><WorkspaceBackdrop soft/>
    <AppScrollView contentContainerStyle={{flexGrow:1,justifyContent:"center",padding:20,maxWidth:520,width:"100%",alignSelf:"center"}}>
      <Card style={{gap:18,padding:24}}><BrandLogo size={46}/><Text style={{fontSize:24,fontWeight:"800"}}>{error?(it?"Accesso non completato":"Sign-in not completed"):(it?"Accesso in corso…":"Signing you in…")}</Text>
        {error?<><Text accessibilityRole="alert" style={{color:colors.red,lineHeight:22}}>{profileError || error}</Text><PrimaryButton label={it?"Torna all’accesso":"Back to sign-in"} onPress={()=>router.replace("/login")}/></>:<View style={{paddingVertical:16}}><ActivityIndicator color={colors.blue} size="large"/></View>}
      </Card>
    </AppScrollView>
  </SafeAreaView>;
}

import React, { useEffect, useRef, useState } from "react";
import { ActivityIndicator, KeyboardAvoidingView, Platform, Pressable, StyleSheet, TextInput, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { MaterialCommunityIcons } from "@expo/vector-icons";
import { LinearGradient } from "expo-linear-gradient";
import { router } from "expo-router";
import { AppText as Text } from "@/components/AppText";
import { AppScrollView } from "@/components/AppScrollView";
import { Card, SecondaryButton } from "@/components/ui";
import { SocialSignInButtons } from "@/components/SocialSignInButtons";
import { PasswordResetDialog } from "@/components/PasswordResetDialog";
import { LanguageSwitcher } from "@/components/LanguageSwitcher";
import { SupportLinks } from "@/components/SupportLinks";
import { useTheme, makeThemedStyles } from "@/theme";
import { useAuth } from "@/context/AuthContext";
import { useLanguage } from "@/context/LanguageContext";
import { beginSocialAuth, socialErrorMessage, SocialProvider } from "@/lib/socialAuth";
import { rememberSignIn, setRememberSignIn } from "@/lib/sessionPreference";
import { demoMode } from "@/lib/supabase";

export default function LoginScreen() {
  const {colors} = useTheme(); const styles = useStyles();
  const {user,signIn,demoSignIn,error,loading,refreshProfile,offline} = useAuth();
  const {language,t} = useLanguage(); const it = language === "it";
  const [email,setEmail] = useState(""), [password,setPassword] = useState("");
  const [showPassword,setShowPassword] = useState(false), [remember,setRemember] = useState(rememberSignIn);
  const [forgot,setForgot] = useState(false), [showHelp,setShowHelp] = useState(false);
  const [providerBusy,setProviderBusy] = useState<SocialProvider | null>(null), [localError,setLocalError] = useState("");
  const [focused,setFocused] = useState<"email" | "password" | null>(null);
  const passwordInput = useRef<TextInput>(null);
  const busy = loading || !!providerBusy;
  useEffect(()=>{if (!loading && user) router.replace("/");},[loading,user]);

  async function handleSignIn() {
    if (busy) return;
    if (!email.trim() || !password) {setLocalError(it?"Inserisci email e password.":"Enter your email and password.");return;}
    setLocalError("");setRememberSignIn(remember);
    try {if (await signIn(email,password)) router.replace("/");}
    catch {setLocalError(it?"Accesso non riuscito. Riprova.":"Could not sign in. Please try again.");}
  }
  async function handleProvider(provider: SocialProvider) {
    if (busy) return;
    setProviderBusy(provider);setLocalError("");setRememberSignIn(remember);
    try {
      const result = await beginSocialAuth(provider);
      if (result === "complete") {await refreshProfile();router.replace("/");}
    } catch (error) {setLocalError(socialErrorMessage(error,it));}
    finally {setProviderBusy(null);}
  }
  // Signed in, but no connection: keep the saved sign-in instead of asking for the password.
  if (offline) return <OfflineNotice/>;
  if (loading && !email && !password && !providerBusy) return <View style={styles.loading}><ActivityIndicator size="large" color={colors.blue}/></View>;
  return <SafeAreaView style={styles.safe}>
    
    <KeyboardAvoidingView style={styles.fill} behavior={Platform.OS === "web" ? undefined : "padding"}>
      <AppScrollView style={styles.fill} contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
        <View testID="login-form" style={styles.form}>
          <Card style={styles.card}>
            <View style={styles.headingBlock}><Text accessibilityRole="header" style={styles.heading}>{it?"Bentornato":"Welcome back"}</Text><Text style={styles.caption}>{it?"Accedi al tuo account aziendale.":"Sign in to your company account."}</Text></View>
            <View style={styles.fields}>
              <View style={[styles.inputWrap,focused === "email"&&styles.focused]}>
                <MaterialCommunityIcons name="email-outline" size={19} color={colors.muted}/>
                <TextInput accessibilityLabel={t("login.email")} style={styles.input} value={email} onChangeText={setEmail} placeholder={it?"La tua email":"Enter your email"} placeholderTextColor={colors.muted}
                  autoCapitalize="none" autoCorrect={false} autoComplete="email" textContentType="username" keyboardType="email-address" returnKeyType="next" editable={!busy}
                  onFocus={()=>setFocused("email")} onBlur={()=>setFocused(null)} onSubmitEditing={()=>passwordInput.current?.focus()}/>
              </View>
              <View style={[styles.inputWrap,focused === "password"&&styles.focused]}>
                <MaterialCommunityIcons name="lock-outline" size={19} color={colors.muted}/>
                <TextInput ref={passwordInput} accessibilityLabel={t("login.password")} style={styles.input} value={password} onChangeText={setPassword} placeholder={it?"La tua password":"Enter your password"} placeholderTextColor={colors.muted}
                  secureTextEntry={!showPassword} autoComplete="current-password" textContentType="password" autoCapitalize="none" autoCorrect={false} returnKeyType="go" editable={!busy}
                  onFocus={()=>setFocused("password")} onBlur={()=>setFocused(null)} onSubmitEditing={handleSignIn}/>
                <Pressable accessibilityRole="checkbox" accessibilityLabel={it?"Mostra password":"Show password"} accessibilityState={{checked:showPassword}} aria-checked={showPassword} onPress={()=>setShowPassword(value=>!value)} style={styles.eye}>
                  <MaterialCommunityIcons name={showPassword?"eye-off-outline":"eye-outline"} size={20} color={colors.muted}/>
                </Pressable>
              </View>
            </View>
            <View style={styles.options}>
              <Pressable accessibilityRole="checkbox" accessibilityLabel={it?"Ricordami":"Remember me"} accessibilityState={{checked:remember,disabled:busy}} aria-checked={remember} aria-disabled={busy} disabled={busy} onPress={()=>setRemember(value=>!value)} style={styles.option}>
                <MaterialCommunityIcons name={remember?"checkbox-marked":"checkbox-blank-outline"} size={20} color={colors.primary}/><Text style={styles.optionText}>{it?"Ricordami":"Remember me"}</Text>
              </Pressable>
              <Pressable accessibilityRole="button" aria-disabled={busy} disabled={busy} onPress={()=>setForgot(true)} style={styles.option}><Text style={styles.link}>{it?"Password dimenticata?":"Forgot password?"}</Text></Pressable>
            </View>
            {!!(localError || error)&&<Text accessibilityRole="alert" style={styles.error}>{localError || error}</Text>}
            <Pressable accessibilityRole="button" accessibilityState={{disabled:busy,busy:loading}} aria-disabled={busy} aria-busy={loading} disabled={busy} onPress={handleSignIn} style={({pressed})=>[styles.loginButton,{opacity:busy?0.6:pressed?0.85:1}]}>
              <LinearGradient colors={[colors.navy,colors.primary]} start={{x:0,y:0}} end={{x:1,y:0}} style={styles.loginGradient}>
                <Text style={styles.loginText}>{loading?t("login.signingIn"):(it?"Accedi":"Login")}</Text>
              </LinearGradient>
            </Pressable>
            <View style={styles.divider}><View style={styles.line}/><Text style={styles.dividerText}>{it?"Oppure continua con":"Or continue with"}</Text><View style={styles.line}/></View>
            <SocialSignInButtons compact onPress={handleProvider} busy={providerBusy} disabled={loading}/>
            <Pressable accessibilityRole="button" onPress={()=>router.push("/account-request")} style={styles.accountRequest}>
              <Text style={styles.accountCopy}>{it?"Non hai un account? ":"Need an account? "}<Text style={styles.link}>{it?"Contatta l’azienda":"Contact administration"}</Text></Text>
            </Pressable>
            <View style={styles.footer}>
              <Pressable accessibilityRole="button" accessibilityLabel={it?"Assistenza e privacy":"Help & privacy"} accessibilityState={{expanded:showHelp}} aria-expanded={showHelp} onPress={()=>setShowHelp(value=>!value)} style={styles.option}><Text style={styles.optionText}>Privacy {showHelp?"⌃":"⌄"}</Text></Pressable>
              <LanguageSwitcher compact/>
            </View>
            {showHelp&&<View><SupportLinks/>{demoMode&&<View style={styles.demo}><Text style={styles.caption}>{t("login.demoMode")}</Text><SecondaryButton label={t("login.demoOwner")} onPress={()=>{demoSignIn("admin");router.replace("/");}}/><SecondaryButton label={t("login.demoWorker")} onPress={()=>{demoSignIn("worker");router.replace("/");}}/></View>}</View>}
          </Card>
        </View>
      </AppScrollView>
    </KeyboardAvoidingView>
    <PasswordResetDialog visible={forgot} initialEmail={email} onClose={()=>setForgot(false)}/>
  </SafeAreaView>;
}

function OfflineNotice() {
  const {colors} = useTheme(); const styles = useStyles();
  const {loading,retryConnection,signOut} = useAuth();
  const {t} = useLanguage();
  // Flags, not text: the words follow the language even if it changes while they show.
  const [cantSwitch,setCantSwitch] = useState(false), [leaving,setLeaving] = useState(false), [tried,setTried] = useState(false);
  const busy = loading || leaving;
  // Keep trying without a tap: every 30 s for a weak signal, and as soon as the browser sees a network.
  useEffect(()=>{
    const quietly = () => retryConnection(true);
    const timer = setInterval(quietly,30000);
    const web = Platform.OS === "web" && typeof window !== "undefined";
    if (web) window.addEventListener("online",quietly);
    return ()=>{clearInterval(timer);if (web) window.removeEventListener("online",quietly);};
  },[retryConnection]);
  function retry() {
    if (busy) return;
    setCantSwitch(false);setTried(true);retryConnection();
  }
  async function switchAccount() {
    if (busy) return;
    setLeaving(true);setCantSwitch(false);
    // With no signal Supabase may be unable to forget the saved sign-in: say so instead.
    try {await signOut("local");}
    catch {setCantSwitch(true);}
    finally {setLeaving(false);}
  }
  return <SafeAreaView style={styles.safe}>
    <AppScrollView style={styles.fill} contentContainerStyle={styles.content}>
      <View testID="offline-notice" style={styles.form}>
        <Card style={styles.card}>
          <View style={styles.headingBlock}>
            <MaterialCommunityIcons name="wifi-off" size={34} color={colors.muted}/>
            <Text accessibilityRole="header" style={styles.heading}>{t("login.offlineTitle")}</Text>
            <Text style={styles.offlineBody}>{t("login.offlineBody")}</Text>
          </View>
          {cantSwitch&&<Text accessibilityRole="alert" style={styles.error}>{t("login.otherAccountOffline")}</Text>}
          {!cantSwitch&&tried&&!loading&&<Text accessibilityRole="alert" style={styles.offlineStill}>{t("login.stillOffline")}</Text>}
          <Pressable accessibilityRole="button" accessibilityState={{disabled:busy,busy:loading}} aria-disabled={busy} aria-busy={loading} disabled={busy} onPress={retry} style={({pressed})=>[styles.loginButton,{opacity:busy?0.6:pressed?0.85:1}]}>
            <LinearGradient colors={[colors.navy,colors.primary]} start={{x:0,y:0}} end={{x:1,y:0}} style={styles.loginGradient}>
              <Text style={styles.loginText}>{loading?t("login.retrying"):t("live.retry")}</Text>
            </LinearGradient>
          </Pressable>
          <Pressable accessibilityRole="button" aria-disabled={busy} disabled={busy} onPress={switchAccount} style={styles.accountRequest}>
            <Text style={styles.link}>{t("login.otherAccount")}</Text>
          </Pressable>
          <View style={styles.offlineFooter}><LanguageSwitcher compact/></View>
        </Card>
      </View>
    </AppScrollView>
  </SafeAreaView>;
}

const useStyles = makeThemedStyles(colors=>StyleSheet.create({
  safe:{flex:1,backgroundColor:"transparent"},fill:{flex:1,minWidth:0},
  loading:{flex:1,backgroundColor:"transparent",alignItems:"center",justifyContent:"center"},
  content:{flexGrow:1,justifyContent:"center",alignItems:"center",paddingHorizontal:16,paddingVertical:24},
  form:{width:"100%",maxWidth:420,minWidth:0},card:{padding:20,borderRadius:24,gap:12},
  headingBlock:{alignItems:"center",gap:6,marginTop:4,marginBottom:10},
  heading:{fontSize:26,lineHeight:32,fontWeight:"800",color:colors.text,textAlign:"center",letterSpacing:-0.5},
  caption:{fontSize:12,lineHeight:18,color:colors.muted,textAlign:"center"},
  fields:{gap:12},inputWrap:{flexDirection:"row",alignItems:"center",gap:10,minWidth:0,minHeight:52,paddingLeft:13,paddingRight:4,backgroundColor:colors.blueSoft,borderWidth:1,borderColor:colors.borderSubtle,borderRadius:13},
  focused:{borderColor:colors.focus,backgroundColor:colors.card},
  input:{flex:1,minWidth:0,minHeight:50,color:colors.text,fontSize:16,paddingVertical:12},
  eye:{width:44,minHeight:48,justifyContent:"center",alignItems:"center"},
  options:{flexDirection:"row",flexWrap:"wrap",justifyContent:"space-between",alignItems:"center",columnGap:8,marginVertical:-4},
  option:{minHeight:44,flexDirection:"row",alignItems:"center",gap:5,paddingHorizontal:2},
  optionText:{fontSize:12,color:colors.muted},link:{fontSize:12,color:colors.blue,fontWeight:"700"},
  error:{fontSize:13,lineHeight:20,color:colors.red},
  loginButton:{borderRadius:13,overflow:"hidden",minHeight:52},loginGradient:{minHeight:52,alignItems:"center",justifyContent:"center",padding:12},
  loginText:{fontWeight:"700",fontSize:15,color:colors.primaryText},
  divider:{flexDirection:"row",alignItems:"center",gap:10,marginVertical:2},line:{flex:1,height:1,backgroundColor:colors.borderSubtle},dividerText:{fontSize:11,color:colors.muted},
  accountRequest:{minHeight:44,justifyContent:"center",alignItems:"center"},accountCopy:{fontSize:12,lineHeight:19,color:colors.muted,textAlign:"center"},
  footer:{flexDirection:"row",flexWrap:"wrap",alignItems:"center",justifyContent:"space-between",gap:8},
  demo:{gap:10,paddingTop:12},
  offlineBody:{fontSize:14,lineHeight:21,color:colors.muted,textAlign:"center"},offlineFooter:{alignItems:"center"},
  offlineStill:{fontSize:13,lineHeight:20,color:colors.text,textAlign:"center",fontWeight:"600"},
}));

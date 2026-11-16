import React, { useEffect, useState } from "react";
import { ActivityIndicator, Image, Platform, Pressable, View } from "react-native";
import * as AppleAuthentication from "expo-apple-authentication";
import { MaterialCommunityIcons } from "@expo/vector-icons";
import { AppText as Text } from "./AppText";
import { useTheme } from "@/theme";
import { useLanguage } from "@/context/LanguageContext";
import { SocialProvider } from "@/lib/socialAuth";

// Apple sign-in will be restored when its developer setup is ready for launch.
const availableProviders: readonly SocialProvider[] = ["google"];

export function SocialSignInButtons({onPress, busy, disabled = false, connect = false, connected = [], compact = false}: {
  onPress: (provider: SocialProvider) => void; busy: SocialProvider | null;
  disabled?: boolean; connect?: boolean; connected?: string[]; compact?: boolean;
}) {
  const {colors} = useTheme(); const {language} = useLanguage(); const it = language === "it";
  const [nativeApple, setNativeApple] = useState(false);
  useEffect(() => {let active = true; if (availableProviders.includes("apple") && Platform.OS === "ios") void AppleAuthentication.isAvailableAsync().then(value => {if(active)setNativeApple(value);}).catch(()=>{}); return () => {active=false;};}, []);
  return <View style={{gap:10,flexDirection:compact?"row":"column",flexWrap:compact?"wrap":"nowrap",...(compact&&availableProviders.length===1?{alignSelf:"center",width:"100%",maxWidth:180}:{})}}>
    {availableProviders.map(provider => {
      const name = provider === "google" ? "Google" : "Apple";
      const isConnected = connected.includes(provider);
      if (isConnected) return <View key={provider} style={{minHeight:52,paddingHorizontal:16,paddingVertical:12,flexDirection:"row",gap:12,alignItems:"center",borderRadius:16,backgroundColor:colors.surface}}>
        <MaterialCommunityIcons name={provider === "google" ? "google" : "apple"} size={23} color={colors.text}/>
        <Text style={{flex:1,fontWeight:"700"}}>{name}</Text><Text style={{fontSize:12,fontWeight:"700",color:colors.green}}>{it?"Collegato":"Connected"}</Text>
      </View>;
      const label = connect ? (it ? `Collega ${name}` : `Connect ${name}`) : (it ? `Continua con ${name}` : `Continue with ${name}`);
      if (provider === "apple" && nativeApple && !busy && !disabled) return <AppleAuthentication.AppleAuthenticationButton key={provider}
        accessibilityLabel={label} buttonType={AppleAuthentication.AppleAuthenticationButtonType.CONTINUE}
        buttonStyle={compact?AppleAuthentication.AppleAuthenticationButtonStyle.WHITE_OUTLINE:AppleAuthentication.AppleAuthenticationButtonStyle.BLACK} cornerRadius={compact?13:16}
        style={compact?{height:52,width:140,flexGrow:1}:{height:52,width:"100%"}} onPress={() => onPress(provider)}/>;
      return <Pressable key={provider} accessibilityRole="button" accessibilityLabel={label}
        accessibilityState={{disabled:disabled || !!busy,busy:busy===provider}} aria-disabled={disabled || !!busy} aria-busy={busy===provider} disabled={disabled || !!busy} onPress={() => onPress(provider)}
        style={({pressed}) => ({minHeight:52,paddingHorizontal:compact?8:16,paddingVertical:13,borderRadius:compact?13:16,borderWidth:1,borderColor:compact?colors.borderSubtle:provider==="apple"?"#000000":colors.borderSubtle,
          ...(compact?{flexGrow:1,flexBasis:96,minWidth:96}:{}),
          backgroundColor:compact||provider==="google"?"#FFFFFF":"#000000",flexDirection:"row",alignItems:"center",justifyContent:"center",gap:compact?8:12,opacity:disabled || busy ? 0.6 : pressed ? 0.8 : 1})}>
        {busy===provider?<ActivityIndicator color={!compact&&provider==="apple"?"#FFFFFF":colors.text}/>:provider==="google"?<Image source={require("../../assets/google-g.png")} style={{width:18,height:18}} accessibilityElementsHidden importantForAccessibility="no"/>:<MaterialCommunityIcons name="apple" size={22} color={compact?"#1F1F1F":"#FFFFFF"}/>}
        <Text style={{fontSize:compact?14:15,fontWeight:"700",flexShrink:1,textAlign:"center",color:!compact&&provider==="apple"?"#FFFFFF":"#1F1F1F"}}>{compact?name:label}</Text>
      </Pressable>;
    })}
  </View>;
}

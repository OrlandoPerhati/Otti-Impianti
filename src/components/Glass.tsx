import React, { createContext, PropsWithChildren, useContext, useEffect, useRef, useState } from "react";
import { AccessibilityInfo, Animated, Platform, StyleSheet, View } from "react-native";
import { BlurTargetView, BlurView } from "expo-blur";
import { LinearGradient } from "expo-linear-gradient";
import { WorkspaceBackdrop } from "./WorkspaceBackdrop";
import { useReducedMotion } from "@/hooks/useReducedMotion";
import { useTheme } from "@/theme";
import { GlassView, isGlassEffectAPIAvailable, isLiquidGlassAvailable } from "expo-glass-effect";

const BlurTargetContext = createContext<React.RefObject<View | null> | null>(null);
const TransparencyContext = createContext(false);
const nativeLiquidGlass = Platform.OS === "ios" && isGlassEffectAPIAvailable() && isLiquidGlassAvailable();

/** One background target shared by all native glass, behind the navigation tree. */
export function GlassBackdrop({children}: PropsWithChildren) {
  const target = useRef<View | null>(null);
  const [reduceTransparency,setReduceTransparency] = useState(false);
  useEffect(() => {
    let mounted = true;
    if (Platform.OS !== "web" && typeof AccessibilityInfo.isReduceTransparencyEnabled === "function") {
      void AccessibilityInfo.isReduceTransparencyEnabled().then(value => {if(mounted)setReduceTransparency(value);}).catch(()=>{});
    }
    const listener = Platform.OS !== "web" ? AccessibilityInfo.addEventListener("reduceTransparencyChanged",setReduceTransparency) : null;
    const media = Platform.OS === "web" && typeof window !== "undefined" ? window.matchMedia("(prefers-reduced-transparency: reduce)") : null;
    const update = () => setReduceTransparency(!!media?.matches);
    if(media){update();media.addEventListener?.("change",update);}
    return () => {mounted=false;listener?.remove();media?.removeEventListener?.("change",update);};
  },[]);
  return <TransparencyContext.Provider value={reduceTransparency}><BlurTargetContext.Provider value={target}>
    <View style={{flex:1,minWidth:0}}>
      <BlurTargetView ref={target} pointerEvents="none" style={StyleSheet.absoluteFill}>
        <WorkspaceBackdrop />
      </BlurTargetView>
      {children}
    </View>
  </BlurTargetContext.Provider></TransparencyContext.Provider>;
}

/** A modal lives in a separate native window, so cannot reuse the page target. */
export function DetachedGlass({children}: PropsWithChildren) {
  return <BlurTargetContext.Provider value={null}>{children}</BlurTargetContext.Provider>;
}

export function GlassLayer({dark = false, intensity = 24, radius = 22}: {dark?: boolean; intensity?: number; radius?: number}) {
  const target = useContext(BlurTargetContext);
  const {colors} = useTheme();
  const reduceTransparency = useContext(TransparencyContext);
  const nativeBlur = Platform.OS === "ios" || (Platform.OS === "android" && !!target);
  return <View pointerEvents="none" accessibilityElementsHidden importantForAccessibility="no-hide-descendants" style={[StyleSheet.absoluteFill, {overflow:"hidden",borderRadius:radius}]}>
    {reduceTransparency ? <View style={[StyleSheet.absoluteFill,{backgroundColor:dark ? colors.navyDeep : colors.ice}]}/> :
      nativeLiquidGlass ? <GlassView glassEffectStyle="regular" colorScheme={dark ? "dark" : "light"}
        tintColor={dark ? "#0E3A5F" : "#E8F3FF"} style={[StyleSheet.absoluteFill,{borderRadius:radius}]}/> :
      Platform.OS === "web" ? null :
      nativeBlur ? <BlurView
        pointerEvents="none" intensity={intensity} tint={dark ? "dark" : "light"}
        blurTarget={target || undefined} blurMethod="dimezisBlurViewSdk31Plus"
        style={StyleSheet.absoluteFill} /> : null}
    {!reduceTransparency && nativeBlur && <View style={[StyleSheet.absoluteFill,{backgroundColor:dark ? colors.sidebarGlass : colors.card}]}/>}
    <LinearGradient colors={dark ? ["rgba(255,255,255,0.05)","transparent"] : ["rgba(255,255,255,0.20)","rgba(255,255,255,0.025)"]}
      start={{x:0,y:0}} end={{x:1,y:1}} style={StyleSheet.absoluteFill} />
  </View>;
}

/** A restrained sheen reacts to pointer, keyboard focus and touch alike. */
export function GlassSheen({active}: {active: boolean}) {
  const reduced = useReducedMotion();
  const opacity = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    if (reduced) {opacity.setValue(active ? 1 : 0);return;}
    const animation = Animated.timing(opacity,{toValue:active ? 1 : 0,duration:180,useNativeDriver:true});
    animation.start();
    return () => animation.stop();
  },[active,reduced,opacity]);
  return <Animated.View pointerEvents="none" accessibilityElementsHidden importantForAccessibility="no-hide-descendants" style={[StyleSheet.absoluteFill,{opacity}]}>
    <LinearGradient colors={["transparent","rgba(255,255,255,0.08)","rgba(53,194,255,0.04)","transparent"]}
      start={{x:0,y:0}} end={{x:1,y:0.8}} style={StyleSheet.absoluteFill}/>
  </Animated.View>;
}

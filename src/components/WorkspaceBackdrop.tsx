import React, { useEffect, useRef, useState } from "react";
import { Animated, AppState, Easing, Platform, StyleSheet, View } from "react-native";
import { LinearGradient } from "expo-linear-gradient";
import { useTheme } from "@/theme";
import { useReducedMotion } from "@/hooks/useReducedMotion";

export function WorkspaceBackdrop({soft = false}: {soft?: boolean}) {
  const {colors} = useTheme();
  const reduced = useReducedMotion();
  const progress = useRef(new Animated.Value(0)).current;
  const [active,setActive] = useState(AppState.currentState !== "background");
  useEffect(() => {
    const subscription = AppState.addEventListener("change",state => setActive(state === "active"));
    if (Platform.OS !== "web" || typeof document === "undefined") return () => subscription.remove();
    const visible = () => setActive(document.visibilityState !== "hidden");
    document.addEventListener("visibilitychange",visible);
    visible();
    return () => {subscription.remove();document.removeEventListener("visibilitychange",visible);};
  },[]);
  useEffect(() => {
    if (reduced || !active) {progress.setValue(0);return;}
    const animation = Animated.loop(Animated.sequence([
      Animated.timing(progress,{toValue:1,duration:16000,easing:Easing.inOut(Easing.sin),useNativeDriver:true,isInteraction:false}),
      Animated.timing(progress,{toValue:0,duration:16000,easing:Easing.inOut(Easing.sin),useNativeDriver:true,isInteraction:false}),
    ]));
    animation.start();
    return () => animation.stop();
  },[reduced,active,progress]);
  return <View pointerEvents="none" accessibilityElementsHidden importantForAccessibility="no-hide-descendants" style={[StyleSheet.absoluteFill, {overflow: "hidden"}]}>
    <LinearGradient colors={[colors.backdropStart, colors.backdropMid, colors.backdropEnd, colors.backdropBottom]} locations={[0, 0.38, 0.76, 1]} start={{x:0,y:0}} end={{x:1,y:1}} style={StyleSheet.absoluteFill} />
    <Animated.View style={{position:"absolute",width:760,height:760,borderRadius:380,overflow:"hidden",top:-370,right:-330,
      opacity:progress.interpolate({inputRange:[0,1],outputRange:[0.45,0.75]}),
      transform:[{translateX:progress.interpolate({inputRange:[0,1],outputRange:[-35,45]})},{translateY:progress.interpolate({inputRange:[0,1],outputRange:[0,65]})},{scale:progress.interpolate({inputRange:[0,1],outputRange:[1,1.14]})}]}}>
      <LinearGradient colors={["transparent",colors.glow,"transparent"]} start={{x:0,y:0}} end={{x:1,y:1}} style={StyleSheet.absoluteFill}/>
    </Animated.View>
    <Animated.View style={{position:"absolute",width:680,height:850,borderRadius:340,overflow:"hidden",bottom:-500,left:soft?"-45%":"-15%",
      transform:[{translateX:progress.interpolate({inputRange:[0,1],outputRange:[20,-45]})},{translateY:progress.interpolate({inputRange:[0,1],outputRange:[10,-45]})},{rotate:"-34deg"}]}}>
      <LinearGradient colors={["transparent",colors.blueGlow,"transparent"]} start={{x:0,y:0}} end={{x:1,y:1}} style={StyleSheet.absoluteFill}/>
    </Animated.View>
    <LinearGradient colors={["rgba(7,23,40,0.22)","rgba(7,23,40,0.30)"]} style={StyleSheet.absoluteFill}/>
  </View>;
}

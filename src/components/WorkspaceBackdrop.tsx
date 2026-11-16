import React from "react";
import { StyleSheet, View } from "react-native";
import { LinearGradient } from "expo-linear-gradient";
import { useTheme } from "@/theme";

export function WorkspaceBackdrop({soft = false}: {soft?: boolean}) {
  const {colors} = useTheme();
  return <View pointerEvents="none" accessibilityElementsHidden importantForAccessibility="no-hide-descendants" style={[StyleSheet.absoluteFill, {overflow: "hidden"}]}>
    <LinearGradient colors={[colors.backdropStart, colors.backdropMid, colors.backdropEnd, colors.backdropBottom]} locations={[0, 0.32, 0.7, 1]} start={{x:0,y:0}} end={{x:1,y:1}} style={StyleSheet.absoluteFill} />
    <View style={{position:"absolute",width:700,height:700,borderRadius:350,top:-310,right:-220,backgroundColor:colors.glow}} />
    <View style={{position:"absolute",width:520,height:760,borderRadius:260,bottom:-400,left:soft?"-45%":"8%",transform:[{rotate:"-34deg"}],backgroundColor:colors.blueGlow}} />
    <LinearGradient colors={["transparent", colors.glow, "transparent"]} start={{x:0,y:0}} end={{x:1,y:1}} style={{position:"absolute",width:"150%",height:240,top:"26%",left:"-20%",transform:[{rotate:"-28deg"}]}} />
  </View>;
}

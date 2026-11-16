import React, { useState } from "react";
import { Platform, Pressable, PressableProps, StyleSheet, View } from "react-native";
import { useTheme, glassHoverStyle } from "@/theme";

type Props = PressableProps & { compact?: boolean };
/** Hover, keyboard focus and touch feedback share an unmistakable row boundary. */
export function HoverableRow({style, compact = false, onFocus, onBlur, onHoverIn, onHoverOut, children, ...props}: Props) {
  const {colors} = useTheme();
  const [hovered, setHovered] = useState(false);
  const [focused, setFocused] = useState(false);
  return <Pressable {...props}
    onFocus={e => {setFocused(true); onFocus?.(e);}}
    onBlur={e => {setFocused(false); onBlur?.(e);}}
    onHoverIn={e => {setHovered(true); onHoverIn?.(e);}}
    onHoverOut={e => {setHovered(false); onHoverOut?.(e);}}
    style={state => [
      {minHeight:48, maxWidth:"100%", minWidth:0, borderWidth:2, borderColor:"transparent", borderRadius:compact?12:23, overflow:"hidden", justifyContent:"center"},
      glassHoverStyle, typeof style === "function" ? style(state) : style,
      (hovered || focused || state.pressed) && {backgroundColor:colors.hover, borderColor:focused?colors.focus:colors.hoverBorder},
      state.pressed && {opacity:0.88},
      Platform.OS === "web" && {cursor:"pointer"},
    ]}>
    {state => <>
      {typeof children === "function" ? children(state) : children}
      {(hovered || focused || state.pressed) && <View pointerEvents="none" style={{position:"absolute",top:0,left:0,right:0,bottom:0,borderWidth:2,borderColor:focused?colors.focus:colors.hoverBorder,borderRadius:compact?10:21,backgroundColor:"transparent"}} />}
    </>}
  </Pressable>;
}

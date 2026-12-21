import React, { useState } from "react";
import { Platform, Pressable, PressableProps, StyleSheet, View } from "react-native";
import { useTheme, glassStyle, glassHoverStyle, ROW_BLEED } from "@/theme";
import { TextTone, useTextTone } from "./AppText";
import { GlassSheen } from "./Glass";
import Animated from "react-native-reanimated";
import { useGlassPress } from "@/hooks/useGlassPress";
const AnimatedPressable = Animated.createAnimatedComponent(Pressable);

type Props = PressableProps & {
  compact?: boolean; surface?: boolean; danger?: boolean;
  /** For rows of text with no side padding of their own: the ring moves 12 px
   * outward instead of covering the first letter and the last arrow, and the
   * text stays where it was. Needs 12 px of free space around the row: inside a
   * card there is; at the edge of a page, give its scroll area `rowRoom`. */
  bleed?: boolean;
};
/** Hover, keyboard focus and touch feedback share an unmistakable row boundary. */
export function HoverableRow({style, compact = false, surface = false, danger = false, bleed = false, onFocus, onBlur, onHoverIn, onHoverOut, children, ...props}: Props) {
  const {colors} = useTheme();
  const parentTone = useTextTone();
  const [hovered, setHovered] = useState(false);
  const [focused, setFocused] = useState(false);
  const [pressed,setPressed] = useState(false);
  const springStyle = useGlassPress({pressed,hovered});
  const state = {pressed,hovered};
  const resolvedStyle = typeof style === "function" ? style(state) : style;
  const filled = StyleSheet.flatten(resolvedStyle)?.backgroundColor === colors.primary;
  return <AnimatedPressable {...props}
    aria-selected={props.accessibilityState?.selected}
    onPressIn={e => {setPressed(true);props.onPressIn?.(e);}}
    onPressOut={e => {setPressed(false);props.onPressOut?.(e);}}
    onFocus={e => {setFocused(true); onFocus?.(e);}}
    onBlur={e => {setFocused(false); onBlur?.(e);}}
    onHoverIn={e => {setHovered(true); onHoverIn?.(e);}}
    onHoverOut={e => {setHovered(false); onHoverOut?.(e);}}
    style={[
      {minHeight:48, minWidth:0, borderWidth:2, borderColor:"transparent", borderRadius:compact?12:23, overflow:"hidden", justifyContent:"center"},
      // A bleed row is wider than its parent by design; a 100% cap would cut one side.
      bleed ? {paddingHorizontal:ROW_BLEED, marginHorizontal:-ROW_BLEED} : {maxWidth:"100%"},
      surface && glassStyle, glassHoverStyle, resolvedStyle,
      (hovered || focused || state.pressed) && {backgroundColor:danger ? colors.redSoft : filled ? colors.primaryHover : colors.hover, borderColor:danger ? colors.danger : filled ? colors.accent : focused?colors.focus:colors.hoverBorder},
      state.pressed && {opacity:0.88},
      Platform.OS === "web" && {cursor:"pointer"},
      springStyle,
    ]}>
      <TextTone tone={surface || hovered || focused || state.pressed ? "surface" : parentTone}>{typeof children === "function" ? children(state) : children}</TextTone>
      <GlassSheen active={hovered || focused || state.pressed}/>
      {(hovered || focused || state.pressed) && <View pointerEvents="none" style={{position:"absolute",top:0,left:0,right:0,bottom:0,borderWidth:2,borderColor:danger?colors.danger:focused?colors.focus:colors.hoverBorder,borderRadius:compact?10:21,backgroundColor:"transparent"}} />}
  </AnimatedPressable>;
}

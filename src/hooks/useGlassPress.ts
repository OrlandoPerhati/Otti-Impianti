import { useEffect } from "react";
import { Platform } from "react-native";
import { useAnimatedStyle, useSharedValue, withSpring } from "react-native-reanimated";
import { useReducedMotion } from "./useReducedMotion";

/** Small native-thread springs; no layout animation and no motion when requested. */
export function useGlassPress({pressed, hovered = false}: {pressed: boolean; hovered?: boolean}) {
  const reduced = useReducedMotion();
  const scale = useSharedValue(1);
  const lift = useSharedValue(0);
  useEffect(() => {
    const nextScale = pressed ? 0.985 : 1;
    const nextLift = !pressed && hovered && Platform.OS === "web" ? -1 : 0;
    if (reduced) {scale.value=1;lift.value=0;return;}
    scale.value=withSpring(nextScale,{damping:20,stiffness:270,mass:0.6});
    lift.value=withSpring(nextLift,{damping:22,stiffness:250,mass:0.65});
  },[pressed,hovered,reduced,scale,lift]);
  return useAnimatedStyle(() => ({transform:[{scale:scale.value},{translateY:lift.value}]}));
}

import React, { PropsWithChildren, useCallback, useRef } from "react";
import { Animated } from "react-native";
import { useFocusEffect } from "expo-router";
import { useReducedMotion } from "@/hooks/useReducedMotion";

/**
 * Fades a screen in the first time it is shown, and cancels cleanly when moving between screens.
 * Coming back to a screen that is still open (a tab switch, going back) is instant: switching is
 * the most repeated action in the app, and the more often something happens, the less it should animate.
 */
export function SoftEnter({ children, fill = true }: PropsWithChildren<{ fill?: boolean }>) {
  const progress = useRef(new Animated.Value(1)).current;
  const shown = useRef(false);
  const reduced = useReducedMotion();
  useFocusEffect(useCallback(() => {
    const returning = shown.current;
    shown.current = true;
    if (reduced || returning) {
      progress.setValue(1);
      return;
    }
    progress.setValue(0);
    const animation = Animated.timing(progress, {
      toValue: 1, duration: 280, useNativeDriver: true,
    });
    animation.start();
    return () => { animation.stop(); progress.setValue(1); };
  }, [progress, reduced]));
  return <Animated.View style={{
    minWidth: 0, minHeight: 0,
    flex: fill ? 1 : undefined, opacity: progress.interpolate({inputRange: [0, 1], outputRange: [0.4, 1]}),
    transform: [{translateY: progress.interpolate({inputRange: [0, 1], outputRange: [12, 0]})}],
  }}>{children}</Animated.View>;
}

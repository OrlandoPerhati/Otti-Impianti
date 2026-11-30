import { useSyncExternalStore } from "react";
import { AccessibilityInfo } from "react-native";

// A single native listener serves all cards and controls, including long lists.
let reduced = true;
let generation = 0;
let subscription: ReturnType<typeof AccessibilityInfo.addEventListener> | null = null;
const listeners = new Set<() => void>();
function update(value: boolean) {
  if (reduced === value) return;
  reduced = value;
  for (const listener of listeners) listener();
}
function subscribe(listener: () => void) {
  listeners.add(listener);
  if (!subscription) {
    const current = ++generation;
    subscription = AccessibilityInfo.addEventListener("reduceMotionChanged",update);
    void AccessibilityInfo.isReduceMotionEnabled().then(value => {
      if (current === generation) update(value);
    }).catch(() => {if(current === generation)update(true);});
  }
  return () => {
    listeners.delete(listener);
    if (!listeners.size) {subscription?.remove();subscription=null;generation++;}
  };
}
export function useReducedMotion() {
  return useSyncExternalStore(subscribe,() => reduced,() => true);
}

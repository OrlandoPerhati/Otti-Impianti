import { useEffect, useRef, useSyncExternalStore } from "react";
import { hasUpdateBlockers, setUpdateBlocker, subscribeUpdateBlockers } from "@/lib/appUpdateSafety";

export function useUpdateBlocker(blocked: boolean) {
  const id = useRef(Symbol("unfinished-work"));
  useEffect(() => {
    const token = id.current;
    setUpdateBlocker(token, blocked);
    return () => setUpdateBlocker(token, false);
  }, [blocked]);
}

export function useHasUpdateBlockers() {
  return useSyncExternalStore(subscribeUpdateBlockers, hasUpdateBlockers, () => true);
}

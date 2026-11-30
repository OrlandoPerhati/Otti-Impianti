import { useEffect, useRef, useState } from "react";
import { AppState } from "react-native";
import * as Updates from "expo-updates";
import { AppUpdateState, hasUpdateBlockers, isUpdateSafeRoute } from "@/lib/appUpdateSafety";

/** Native launch checks download automatically. Never restart an active session
 * without the person's action; a cached update also applies on the next launch. */
export function useAppUpdates(path: string): AppUpdateState {
  const {isUpdatePending, isStartupProcedureRunning} = Updates.useUpdates();
  const [applying, setApplying] = useState(false);
  const applyingRef = useRef(false);
  const pathRef = useRef(path); pathRef.current = path;
  const startupRef = useRef(isStartupProcedureRunning); startupRef.current = isStartupProcedureRunning;
  useEffect(() => {
    if (__DEV__ || !Updates.isEnabled) return;
    let alive = true, busy = false, lastCheck = Date.now();
    const listener = AppState.addEventListener("change", state => {
      if (state !== "active" || startupRef.current || busy || Date.now() - lastCheck < 300_000) return;
      lastCheck = Date.now(); busy = true;
      void Updates.checkForUpdateAsync().then(result => {
        if (alive && (result.isAvailable || result.isRollBackToEmbedded)) return Updates.fetchUpdateAsync();
      }).catch(() => {
        // Connectivity failures leave the working installed/cached app intact.
      }).finally(() => {busy = false;});
    });
    return () => {alive = false; listener.remove();};
  }, []);

  function apply() {
    if (__DEV__ || !Updates.isEnabled || !isUpdatePending || applyingRef.current || hasUpdateBlockers() ||
        !isUpdateSafeRoute(pathRef.current) || AppState.currentState !== "active") return;
    applyingRef.current = true; setApplying(true);
    void Updates.reloadAsync().catch(() => {applyingRef.current = false; setApplying(false);});
  }
  return {pending: !__DEV__ && Updates.isEnabled && isUpdatePending, applying, apply};
}

import { useEffect, useRef, useState } from "react";
import { AppUpdateState, canReloadWeb, hasUpdateBlockers, parseWebRelease } from "@/lib/appUpdateSafety";

const releaseId = process.env.EXPO_PUBLIC_WEB_RELEASE_ID;
const CHECK_INTERVAL = 60_000;

/** No service-worker cache: the permanent production URL always serves the
 * newest export. A running tab checks a tiny same-origin release manifest. */
export function useAppUpdates(path: string): AppUpdateState {
  const [pending, setPending] = useState(false), [applying, setApplying] = useState(false);
  const pathRef = useRef(path); pathRef.current = path;
  const lastInteraction = useRef(Date.now());
  const updateRef = useRef(false);
  const applyingRef = useRef(false);

  function apply(manual = true) {
    if (!updateRef.current || applyingRef.current || !canReloadWeb({
      path: pathRef.current, blocked: hasUpdateBlockers(),
      visible: document.visibilityState === "visible", online: navigator.onLine,
      inputFocused: !!document.activeElement?.matches("input, textarea, select, [contenteditable=true]"),
      lastInteraction: lastInteraction.current, now: Date.now(), manual,
    })) return;
    applyingRef.current = true; setApplying(true);
    window.location.reload();
  }

  useEffect(() => {
    if (__DEV__ || !releaseId || typeof window === "undefined") return;
    let alive = true, busy = false, lastCheck = 0;
    let request: AbortController | null = null;
    const interact = () => {lastInteraction.current = Date.now();};
    const events = ["pointerdown", "keydown", "input", "scroll", "focusin"];
    for (const event of events) document.addEventListener(event, interact, {capture:true, passive:true});

    async function check() {
      if (document.visibilityState !== "visible" || !navigator.onLine || busy) return;
      if (Date.now() - lastCheck < CHECK_INTERVAL) {apply(false); return;}
      busy = true; lastCheck = Date.now();
      request = new AbortController();
      const timeout = setTimeout(() => request?.abort(), 10_000);
      try {
        const response = await fetch(`/version.json?check=${Date.now()}`, {
          cache:"no-store", credentials:"omit", signal:request.signal,
          headers:{Accept:"application/json"},
        });
        if (!response.ok) return;
        const release = parseWebRelease(await response.json());
        if (alive && release) {
          // Clearing on equality also handles a rollback to the running release.
          updateRef.current = release.releaseId !== releaseId;
          setPending(updateRef.current);
          apply(false);
        }
      } catch {
        // Offline, old deployments, or a temporarily unavailable host are quiet.
      } finally {clearTimeout(timeout); busy = false;}
    }
    const resume = () => {lastInteraction.current = Date.now(); void check();};
    document.addEventListener("visibilitychange", resume);
    window.addEventListener("online", resume);
    const timer = setInterval(() => {void check();}, CHECK_INTERVAL);
    void check();
    return () => {
      alive = false; request?.abort(); clearInterval(timer);
      for (const event of events) document.removeEventListener(event, interact, true);
      document.removeEventListener("visibilitychange", resume);
      window.removeEventListener("online", resume);
    };
  }, []);

  return {pending, applying, apply: () => apply(true)};
}

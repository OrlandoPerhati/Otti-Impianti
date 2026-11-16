import {createRememberedStorage,memoryStore} from "./sessionPreference";

function browserStore(kind: "localStorage" | "sessionStorage") {
  const fallback = memoryStore();
  return {
    getItem(key: string) {try {return window[kind].getItem(key) ?? fallback.getItem(key);} catch {return fallback.getItem(key);}},
    setItem(key: string,value: string) {try {window[kind].setItem(key,value);fallback.removeItem(key);} catch {fallback.setItem(key,value);}},
    removeItem(key: string) {fallback.removeItem(key);try {window[kind].removeItem(key);} catch {}},
  };
}
// Preserve old browser sessions; unchecked sign-in lasts only in the current tab.
export const authStorage = typeof window === "undefined" ? undefined : createRememberedStorage(browserStore("localStorage"),browserStore("sessionStorage"));

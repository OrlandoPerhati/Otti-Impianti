import { Platform } from "react-native";
import * as Linking from "expo-linking";
import * as SecureStore from "expo-secure-store";
import { demoMode, supabase } from "./supabase";
import { changeOtherAccountEmail } from "./accountProfiles";

const KEY = "otti.email-change.v1";
type Intent = {userId: string; email: string; startedAt: number};
let exchange: Promise<void> | null = null;
const exchanges = new Map<string, Promise<void>>();
export async function waitForEmailExchange() {await exchange?.catch(() => {});}
async function intentValue(value?: string | null) {
  if (Platform.OS === "web") {
    if (value === undefined) return window.sessionStorage.getItem(KEY);
    if (value === null) window.sessionStorage.removeItem(KEY);
    else window.sessionStorage.setItem(KEY, value);
  } else {
    if (value === undefined) return SecureStore.getItemAsync(KEY);
    if (value === null) await SecureStore.deleteItemAsync(KEY);
    else await SecureStore.setItemAsync(KEY, value);
  }
  return null;
}
export function accountEmailRedirect() {
  return Platform.OS === "web" ? new URL("/account-email-callback", window.location.origin).toString()
    : Linking.createURL("account-email-callback");
}
export async function requestOwnEmailChange(userId: string, email: string) {
  if (demoMode) {await changeOtherAccountEmail(userId, email); return;}
  const {data, error} = await supabase.auth.getUser();
  if (error || data.user?.id !== userId) throw new Error("Please sign in again before changing your email.");
  exchanges.clear();
  await intentValue(JSON.stringify({userId, email, startedAt: Date.now()} satisfies Intent));
  const result = await supabase.auth.updateUser({email}, {emailRedirectTo: accountEmailRedirect()});
  if (result.error) {await intentValue(null); throw result.error;}
}
export function finishAccountEmailChange(url: string) {
  let callback: URL;
  try {
    callback = new URL(url);
    const expected = new URL(accountEmailRedirect());
    if (callback.protocol !== expected.protocol || callback.host !== expected.host || callback.pathname !== expected.pathname || callback.username || callback.password) {
      throw new Error("Invalid email confirmation address.");
    }
  } catch (error) {return Promise.reject(error);}
  const key = callback.searchParams.get("code") || url;
  const existing = exchanges.get(key);
  if (existing) return existing;
  const pending = (async () => {
    const raw = await intentValue();
    const intent: Intent | null = raw ? JSON.parse(raw) : null;
    if (!intent?.userId || !intent.email || !Number.isFinite(intent.startedAt)
      || Date.now() - intent.startedAt < 0 || Date.now() - intent.startedAt > 60 * 60 * 1000) {
      throw new Error("Open the confirmation link on the device where you requested the email change.");
    }
    if (callback.searchParams.has("error")) throw new Error("The email confirmation link is invalid or expired.");
    const code = callback.searchParams.get("code");
    if (code) {
      const {error} = await supabase.auth.exchangeCodeForSession(code);
      if (error) throw error;
    }
    const {data, error} = await supabase.auth.getUser();
    if (error || data.user?.id !== intent.userId) {
      await supabase.auth.signOut({scope: "local"});
      throw new Error("Please sign in again to confirm your account.");
    }
    if (data.user.email?.toLowerCase() === intent.email.toLowerCase()) await intentValue(null);
  })();
  exchange = pending;
  exchanges.set(key, pending);
  void pending.then(() => {if (exchange === pending) exchange = null;}, () => {
    exchanges.delete(key); if (exchange === pending) exchange = null;
  });
  return pending;
}

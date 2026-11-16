import { Platform } from "react-native";
import * as Linking from "expo-linking";
import * as WebBrowser from "expo-web-browser";
import * as SecureStore from "expo-secure-store";
import * as Crypto from "expo-crypto";
import * as AppleAuthentication from "expo-apple-authentication";
import { supabase, supabaseConfigured, demoMode } from "./supabase";
import { completeSocialAuth, readSocialIntent, socialCallbackCode, SocialAuthError, SocialIntent, SocialProvider } from "./socialAuthSecurity";

export { SocialAuthError } from "./socialAuthSecurity";
export type { SocialProvider } from "./socialAuthSecurity";
const INTENT_KEY = "otti.social-auth.v1";
type Completion = {mode: "signin" | "link"; userId: string};
const exchanges = new Map<string, Promise<Completion>>();
let exchangeInProgress: Promise<unknown> | null = null;
// Auth events wait for the identity checks before loading a company profile.
export async function waitForSocialExchange() {await exchangeInProgress?.catch(()=>{});}

async function readIntent() {
  const value = Platform.OS === "web" ? window.sessionStorage.getItem(INTENT_KEY) : await SecureStore.getItemAsync(INTENT_KEY);
  return readSocialIntent(value);
}
async function saveIntent(intent: SocialIntent) {
  const value = JSON.stringify(intent);
  if (Platform.OS === "web") window.sessionStorage.setItem(INTENT_KEY, value);
  else await SecureStore.setItemAsync(INTENT_KEY, value, {keychainAccessible: SecureStore.WHEN_UNLOCKED_THIS_DEVICE_ONLY});
}
async function clearIntent() {
  if (Platform.OS === "web") window.sessionStorage.removeItem(INTENT_KEY);
  else await SecureStore.deleteItemAsync(INTENT_KEY);
}
export function socialRedirect() {
  return Platform.OS === "web" ? new URL("/auth-callback", window.location.origin).toString() : Linking.createURL("auth-callback");
}

export function finishSocialAuth(value: string): Promise<Completion> {
  // Android can deliver the same return URL to both the browser session and Router.
  let key: string;
  try { key = new URL(value).searchParams.get("code") || value; } catch { return Promise.reject(new SocialAuthError("invalid_callback")); }
  const existing = exchanges.get(key);
  if (existing) return existing;
  const pending = (async () => {
    const intent = await readIntent();
    socialCallbackCode(value, intent);
    try { return await completeSocialAuth(supabase.auth, value, intent); }
    finally { await clearIntent(); }
  })();
  exchangeInProgress = pending;
  exchanges.set(key, pending);
  return pending;
}

async function currentIdentity(expectedId: string) {
  const {data, error} = await supabase.auth.getUser();
  if (error || data.user?.id !== expectedId) throw new SocialAuthError("account_mismatch");
}

async function ensureProviderAvailable(provider: SocialProvider) {
  const abort = new AbortController();
  const timer = setTimeout(()=>abort.abort(), 10000);
  try {
    const response = await fetch(new URL("/auth/v1/settings", process.env.EXPO_PUBLIC_SUPABASE_URL!).toString(), {
      headers:{apikey:process.env.EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY!}, signal:abort.signal,
    });
    if (!response.ok) throw new SocialAuthError("provider_unavailable");
    const settings = await response.json();
    if (settings?.external?.[provider] !== true) throw new SocialAuthError("provider_unavailable");
  } finally {clearTimeout(timer);}
}

export async function beginSocialAuth(provider: SocialProvider, expectedUserId?: string): Promise<"redirect" | "complete" | "cancelled"> {
  if (demoMode) throw new SocialAuthError("demo_only");
  if (!supabaseConfigured) throw new SocialAuthError("not_configured");
  await ensureProviderAvailable(provider);
  if (expectedUserId) await currentIdentity(expectedUserId);
  exchanges.clear();
  const mode = expectedUserId ? "link" : "signin";
  // Use Apple's system sheet on iPhone/iPad; OAuth is used on web and Android.
  if (provider === "apple" && Platform.OS === "ios" && await AppleAuthentication.isAvailableAsync()) {
    const rawNonce = Crypto.randomUUID();
    const state = Crypto.randomUUID();
    const hashedNonce = await Crypto.digestStringAsync(Crypto.CryptoDigestAlgorithm.SHA256, rawNonce);
    try {
      const credential = await AppleAuthentication.signInAsync({
        requestedScopes: [AppleAuthentication.AppleAuthenticationScope.EMAIL], nonce: hashedNonce, state,
      });
      if (!credential.identityToken || credential.state !== state) throw new SocialAuthError("invalid_callback");
      if (expectedUserId) await currentIdentity(expectedUserId);
      const credentials = {provider: "apple" as const, token: credential.identityToken, nonce: rawNonce};
      const operation = (async () => {
      const result = expectedUserId ? await supabase.auth.linkIdentity({provider:"apple",token:credential.identityToken!,nonce:rawNonce}) : await supabase.auth.signInWithIdToken(credentials);
      if (result.error) throw result.error;
      if (!result.data.user) throw new SocialAuthError("exchange_failed");
      if (expectedUserId && result.data.user.id !== expectedUserId) {
        await supabase.auth.signOut({scope: "local"});
        throw new SocialAuthError("account_mismatch");
      }
      if (expectedUserId) await currentIdentity(expectedUserId);
      })();
      exchangeInProgress = operation;
      await operation;
      return "complete";
    } catch (error) {
      if ((error as {code?: string})?.code === "ERR_REQUEST_CANCELED") return "cancelled";
      throw error;
    }
  }
  const redirectTo = socialRedirect();
  const intent: SocialIntent = {provider, mode, expectedUserId, redirectTo, startedAt: Date.now()};
  await saveIntent(intent);
  try {
    const credentials = {provider, options: {redirectTo, skipBrowserRedirect: true, ...(provider === "google" ? {queryParams: {prompt: "select_account"}} : {})}};
    const {data, error} = expectedUserId ? await supabase.auth.linkIdentity(credentials) : await supabase.auth.signInWithOAuth(credentials);
    if (error) throw error;
    if (data.flowId) await saveIntent({...intent, pkceFlowId:data.flowId});
    if (!data.url) throw new SocialAuthError("provider_unavailable");
    const authorization = new URL(data.url);
    const allowedOrigins = [new URL(process.env.EXPO_PUBLIC_SUPABASE_URL!).origin, provider === "google" ? "https://accounts.google.com" : "https://appleid.apple.com"];
    if (authorization.protocol !== "https:" || !allowedOrigins.includes(authorization.origin) || authorization.username || authorization.password) throw new SocialAuthError("invalid_callback");
    if (Platform.OS === "web") {window.location.assign(data.url); return "redirect";}
    const result = await WebBrowser.openAuthSessionAsync(data.url, redirectTo);
    if (result.type !== "success") {await clearIntent(); return "cancelled";}
    await finishSocialAuth(result.url);
    return "complete";
  } catch (error) {await clearIntent(); throw error;}
}

export function socialErrorMessage(error: unknown, it: boolean) {
  const code = error instanceof SocialAuthError ? error.code : (error as {code?: string})?.code;
  const messages: Record<string, [string, string]> = {
    demo_only: ["Anteprima: l’accesso con Google e Apple è disponibile nell’app collegata.", "Preview: Google and Apple sign-in work in the connected app."],
    provider_disabled: ["Questo metodo di accesso non è ancora disponibile. Usa email e password.", "This sign-in method is not available yet. Use email and password."],
    provider_unavailable: ["Questo metodo di accesso non è ancora disponibile. Usa email e password.", "This sign-in method is not available yet. Use email and password."],
    not_configured: ["L’accesso non è ancora disponibile. Contatta l’amministrazione.", "Sign-in is not available yet. Contact administration."],
    manual_linking_disabled: ["Il collegamento degli account non è ancora disponibile. Continua con il tuo accesso attuale.", "Account linking is not available yet. Keep using your current sign-in."],
    identity_already_exists: ["Questo account è già collegato. Scegli un altro account o contatta l’amministrazione.", "This account is already connected. Choose another account or contact administration."],
    account_mismatch: ["L’account è cambiato. Accedi nuovamente prima di continuare.", "The account changed. Sign in again before continuing."],
    flow_expired: ["La richiesta è scaduta. Torna all’accesso e riprova.", "This request expired. Return to sign-in and try again."],
    provider_declined: ["Accesso annullato o non autorizzato. Puoi riprovare o usare email e password.", "Sign-in was cancelled or declined. Try again or use email and password."],
  };
  return (messages[code || ""] || ["Impossibile completare l’accesso. Controlla la connessione e riprova.", "Could not complete sign-in. Check your connection and try again."])[it ? 0 : 1];
}

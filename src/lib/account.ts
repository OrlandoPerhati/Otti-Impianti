import { createClient } from "@supabase/supabase-js";
import * as Linking from "expo-linking";
import { Platform } from "react-native";
import { supabase, demoMode } from "./supabase";
import { AccountSecurityError, updatePasswordVerified } from "./accountSecurity";

export function recoveryRedirect() {
  if (Platform.OS === "web" && typeof window !== "undefined") return new URL("/recover-password", window.location.origin).toString();
  return Linking.createURL("recover-password");
}
export async function changeAccountPassword(input: Parameters<typeof updatePasswordVerified>[2]) {
  if (demoMode) throw new AccountSecurityError("demo_only");
  const verifier = createClient(process.env.EXPO_PUBLIC_SUPABASE_URL!, process.env.EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY!, {
    auth: {persistSession:false, autoRefreshToken:false, detectSessionInUrl:false, storageKey:"otti-password-verification"},
  });
  return updatePasswordVerified(supabase.auth, verifier.auth, input);
}
export async function requestPasswordReset(email: string) {
  if (demoMode) return;
  const {error} = await supabase.auth.resetPasswordForEmail(email.trim(), {redirectTo:recoveryRedirect()});
  if (error) throw new Error("reset_request_failed");
}

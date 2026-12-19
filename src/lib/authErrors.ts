/**
 * Supabase Auth explains problems in English ("Invalid login credentials"). Screens
 * show these in the app's language instead, matched by the library's error code or
 * class, never by its English text. Anything else gets the screen's own message.
 */
export type AuthErrorKey = "invalid_credentials" | "same_password" | "weak_password" | "rate_limit" | "session" | "network";

const keyByCode = new Map<string, AuthErrorKey>([
  ["invalid_credentials", "invalid_credentials"],
  ["same_password", "same_password"],
  ["weak_password", "weak_password"],
  ["over_request_rate_limit", "rate_limit"],
  ["over_email_send_rate_limit", "rate_limit"],
  ["session_not_found", "session"],
  ["session_expired", "session"],
  ["refresh_token_not_found", "session"],
  ["refresh_token_already_used", "session"],
  // Asked for when a session is old: signing in again is enough.
  ["reauthentication_needed", "session"],
  ["bad_jwt", "session"],
  ["invalid_jwt", "session"],
  ["no_authorization", "session"],
]);

export function authErrorKey(error: unknown): AuthErrorKey | null {
  if (!error || typeof error !== "object") return null;
  const {code, name} = error as {code?: unknown; name?: unknown};
  if (typeof code === "string" && keyByCode.has(code)) return keyByCode.get(code)!;
  // The library's own error types for a failed request and a missing session carry no code.
  if (name === "AuthRetryableFetchError") return "network";
  if (name === "AuthSessionMissingError") return "session";
  return null;
}

export function authErrorMessage(error: unknown, t: (key: string) => string, fallback: string) {
  const key = authErrorKey(error);
  return key ? t(`authErrors.${key}`) : fallback;
}

export type AuthFailure = {message: string; code?: string};
type Result = {error: AuthFailure | null};
type UserResult = Result & {data: {user: {id: string} | null}};
export type PasswordAuth = {
  getUser: () => Promise<UserResult>;
  signInWithPassword: (credentials: {email: string; password: string}) => Promise<UserResult>;
  updateUser: (attributes: {password: string; current_password?: string; nonce?: string}) => Promise<unknown & Result>;
  signOut: (options: {scope: "local" | "others" | "global"}) => Promise<Result>;
};
export class AccountSecurityError extends Error {
  constructor(public code: string, message = code) { super(message); }
}
export function validatePassword(password: string, confirm: string, current?: string) {
  if (password.length < 8) throw new AccountSecurityError("weak_password");
  if (password.length > 128) throw new AccountSecurityError("password_too_long");
  if (password !== confirm) throw new AccountSecurityError("password_mismatch");
  if (current && current === password) throw new AccountSecurityError("same_password");
}
/** The isolated verifier never writes to or replaces the application's session. */
export async function updatePasswordVerified(auth: PasswordAuth, verifier: PasswordAuth, input: {
  userId: string; email: string; current: string; password: string; confirm: string; nonce?: string; revokeOthers: boolean;
}) {
  validatePassword(input.password, input.confirm, input.current);
  if (!input.current) throw new AccountSecurityError("current_password_required");
  const session = await auth.getUser();
  if (session.error || session.data.user?.id !== input.userId) throw new AccountSecurityError("session_expired");
  let verified = false;
  try {
    const proof = await verifier.signInWithPassword({email: input.email, password: input.current});
    if (proof.error) throw new AccountSecurityError(proof.error.code === "invalid_credentials" ? "invalid_current_password" : "verification_failed");
    verified = true;
    if (proof.data.user?.id !== input.userId) throw new AccountSecurityError("account_mismatch");
    // Recheck the main session after the potentially slow verification request.
    const latest = await auth.getUser();
    if (latest.error || latest.data.user?.id !== input.userId) throw new AccountSecurityError("session_expired");
    const result = await auth.updateUser({password: input.password, current_password: input.current, ...(input.nonce ? {nonce: input.nonce} : {})});
    if (result.error) throw new AccountSecurityError(result.error.code || "password_update_failed", result.error.message);
    const revoke = input.revokeOthers ? await auth.signOut({scope: "others"}).catch(() => ({error: {message:"Could not revoke other sessions"}})) : null;
    return {otherSessionsRevoked: input.revokeOthers ? !revoke?.error : null};
  } finally {
    if (verified) await verifier.signOut({scope: "local"}).catch(() => ({error:null}));
  }
}

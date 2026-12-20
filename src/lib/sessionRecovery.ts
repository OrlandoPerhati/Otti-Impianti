import { isConnectionError } from "./errorMessages";

/**
 * What to do when a signed-in person's profile can't be loaded:
 * - "keep": no connection, and the app already shows this person, so change nothing.
 * - "offline": no connection before anyone is shown: keep the saved sign-in and
 *   offer to try again.
 * - "signOut": the server answered, and this sign-in can't be used (no profile,
 *   access turned off, expired session).
 *
 * A lost signal is never a reason to sign out. Signing out deletes the saved sign-in
 * even when the server can't be reached, so the worker would have to type their
 * password again once the signal is back.
 */
export type ProfileFailure = "keep" | "offline" | "signOut";

export function afterProfileFailure(error: unknown, showingThisPerson: boolean): ProfileFailure {
  if (!isConnectionError(error)) return "signOut";
  return showingThisPerson ? "keep" : "offline";
}

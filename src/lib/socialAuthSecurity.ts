export type SocialProvider = "google" | "apple";
export type SocialIntent = {
  provider: SocialProvider;
  mode: "signin" | "link";
  expectedUserId?: string;
  redirectTo: string;
  startedAt: number;
  pkceFlowId?: string;
};
export class SocialAuthError extends Error {
  constructor(public code: string) { super(code); }
}
const FLOW_LIFETIME = 15 * 60 * 1000;

/** The return location is saved before leaving the app, never taken from a query parameter. */
export function readSocialIntent(value: string | null, now = Date.now()): SocialIntent {
  try {
    const intent = JSON.parse(value || "null") as SocialIntent | null;
    if (!intent || !["google", "apple"].includes(intent.provider) ||
      !["signin", "link"].includes(intent.mode) || typeof intent.redirectTo !== "string" ||
      typeof intent.startedAt !== "number" || !Number.isFinite(intent.startedAt) ||
      (intent.pkceFlowId !== undefined && (typeof intent.pkceFlowId !== "string" || !/^[a-zA-Z0-9_-]{8,64}$/.test(intent.pkceFlowId))) ||
      now - intent.startedAt > FLOW_LIFETIME || intent.startedAt > now + 30000 ||
      (intent.mode === "link" && (typeof intent.expectedUserId !== "string" || !intent.expectedUserId))) {
      throw new Error();
    }
    const target = new URL(intent.redirectTo);
    const route = (target.protocol === "ottoimpianti:" ? target.hostname + target.pathname : target.pathname).replace(/\/$/, "");
    if (!["https:", "http:", "ottoimpianti:", "exp:", "exps:"].includes(target.protocol) ||
      !["/auth-callback", "auth-callback", "/--/auth-callback"].includes(route) || target.search || target.hash || target.username || target.password) throw new Error();
    return intent;
  } catch { throw new SocialAuthError("flow_expired"); }
}

export function socialCallbackCode(value: string, intent: SocialIntent): string {
  let url: URL;
  try { url = new URL(value); } catch { throw new SocialAuthError("invalid_callback"); }
  const target = new URL(intent.redirectTo);
  if (url.protocol !== target.protocol || url.host !== target.host ||
    url.pathname.replace(/\/$/, "") !== target.pathname.replace(/\/$/, "") ||
    url.username || url.password || url.hash) throw new SocialAuthError("invalid_callback");
  if (url.searchParams.has("error") || url.searchParams.has("error_code")) throw new SocialAuthError("provider_declined");
  // This client uses PKCE only. Access/refresh tokens in links are never imported.
  if (url.searchParams.has("access_token") || url.searchParams.has("refresh_token")) throw new SocialAuthError("invalid_callback");
  const suppliedFlowIds = url.searchParams.getAll("sb_flow_id");
  if (suppliedFlowIds.length > 1 || (suppliedFlowIds.length === 1 && suppliedFlowIds[0] !== intent.pkceFlowId)) throw new SocialAuthError("invalid_callback");
  const codes = url.searchParams.getAll("code");
  if (codes.length !== 1 || !codes[0] || codes[0].length > 2048) throw new SocialAuthError("invalid_callback");
  return codes[0];
}

type IdentityUser = {id: string; identities?: {provider: string}[]};
type SocialAuthClient = {
  exchangeCodeForSession: (code: string, options?: {flowId: string}) => Promise<{data: {user: IdentityUser | null}; error: unknown}>;
  getUser: () => Promise<{data: {user: IdentityUser | null}; error: unknown}>;
  signOut: (options: {scope: "local"}) => Promise<unknown>;
};

/** Check the server-verified identity again after the exchange, especially when linking. */
export async function completeSocialAuth(auth: SocialAuthClient, value: string, intent: SocialIntent, now = Date.now()) {
  readSocialIntent(JSON.stringify(intent), now);
  const code = socialCallbackCode(value, intent);
  const result = await auth.exchangeCodeForSession(code, intent.pkceFlowId ? {flowId: intent.pkceFlowId} : undefined);
  if (result.error || !result.data.user) throw new SocialAuthError("exchange_failed");
  const verified = await auth.getUser();
  if (verified.error || !verified.data.user || verified.data.user.id !== result.data.user.id ||
    (intent.mode === "link" && verified.data.user.id !== intent.expectedUserId)) {
    await auth.signOut({scope: "local"});
    throw new SocialAuthError("account_mismatch");
  }
  if (!verified.data.user.identities?.some(identity => identity.provider === intent.provider)) throw new SocialAuthError("link_failed");
  return {mode: intent.mode, userId: verified.data.user.id};
}

import { disableReminder } from "@/lib/reminders";
import React, {
  createContext,
  PropsWithChildren,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import { AppUser, UserRole } from "@/types";
import { demoMode, supabase, supabaseConfigured } from "@/lib/supabase";
import { useLanguage } from "@/context/LanguageContext";
import { waitForSocialExchange } from "@/lib/socialAuth";
import { waitForEmailExchange } from "@/lib/accountEmail";
import { previewAccount } from "@/lib/accountProfiles";
import { authErrorMessage } from "@/lib/authErrors";
import { errorMessage, isConnectionError, TranslatedError } from "@/lib/errorMessages";
import { afterProfileFailure } from "@/lib/sessionRecovery";

type AuthContextValue = {
  user: AppUser | null;
  loading: boolean;
  error: string | null;
  /** Signed in, but the server could not be reached to load the profile. The sign-in stays saved. */
  offline: boolean;
  /** Reads the saved sign-in again. `quiet` leaves the screen as it is while trying. */
  retryConnection: (quiet?: boolean) => void;
  signIn: (email: string, password: string) => Promise<boolean>;
  signOut: (scope?: "local" | "global") => Promise<void>;
  recoveringPassword: boolean;
  finishRecovery: () => void;
  demoSignIn: (role: "worker" | "admin") => void;
  refreshProfile: () => Promise<void>;
};

const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: PropsWithChildren) {
  const { t } = useLanguage();
  const [user, setUser] = useState<AppUser | null>(null);
  const [loading, setLoading] = useState(!demoMode);
  const [recoveringPassword, setRecoveringPassword] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [offline, setOffline] = useState(false);
  // Who is on screen, for the sign-in listener below, which outlives each render.
  const shownUserId = useRef<string | null>(null);
  useEffect(() => { shownUserId.current = user?.id ?? null; }, [user]);
  const retryRef = useRef<(quiet?: boolean) => void>(() => {});
  const retryConnection = useCallback((quiet?: boolean) => retryRef.current(quiet), []);

  async function loadProfile(userId: string, email: string): Promise<AppUser> {
    const { data, error: profileError } = await supabase
      .from("profiles")
      .select("id, full_name, phone, role, active, must_change_password")
      .eq("id", userId)
      .single();

    if (profileError || !data) {
      // No signal is not a missing profile: say what really happened.
      if (profileError && isConnectionError(profileError)) throw profileError;
      throw new TranslatedError(t("login.profileMissing"));
    }

    if (!data.active) {
      throw new TranslatedError(t("login.companyAccessRequired"));
    }

    return {
      id: data.id,
      email,
      fullName: data.full_name,
      phone: data.phone || "",
      role: data.role as UserRole,
      mustChangePassword: Boolean(data.must_change_password),
      active: Boolean(data.active),
    };
  }

  useEffect(() => {
    if (!supabaseConfigured || demoMode) {
      setLoading(false);
      return;
    }

    let mounted = true;
    let generation = 0;
    let timer: ReturnType<typeof setTimeout> | undefined;
    function applySession(session: {user: {id: string; email?: string}} | null) {
      const request = ++generation;
      if (timer) clearTimeout(timer);
      if (!session?.user) {
        setUser(null);
        setOffline(false);
        setLoading(false);
        return;
      }
      // Leave the Auth callback before invoking any Supabase operation.
      timer = setTimeout(async () => {
        try {
          await waitForSocialExchange();
          await waitForEmailExchange();
          if (!mounted || request !== generation) return;
          const profile = await loadProfile(session.user.id, session.user.email || "");
          if (mounted && request === generation) {
            setUser(profile);
            setOffline(false);
            setError(null);
          }
        } catch (e) {
          if (mounted && request === generation) {
            const next = afterProfileFailure(e, shownUserId.current === session.user.id);
            if (next !== "keep") setUser(null);
            if (next === "offline") {
              setOffline(true);
              setError(null);
            } else if (next === "signOut") {
              setError(errorMessage(e, t, t("login.invalidProfile")));
              await supabase.auth.signOut({scope: "local"});
            }
          }
        } finally {
          if (mounted && request === generation) setLoading(false);
        }
      }, 0);
    }

    // Reads the saved sign-in: when the app opens, and again on "Try again".
    function loadSavedSession() {
      const started = generation;
      void supabase.auth.getSession().then(({ data, error: sessionError }) => {
        if (!mounted || generation !== started) return;
        if (!sessionError) return applySession(data.session);
        setUser(null);
        if (isConnectionError(sessionError)) {
          // Supabase keeps the saved sign-in when it can't reach the server to renew it.
          setOffline(true);
          setError(null);
        } else {
          setOffline(false);
          setError(authErrorMessage(sessionError, t, t("login.authError")));
        }
        setLoading(false);
      }).catch(() => {
        if (mounted && generation === started) {
          setUser(null);
          setError(t("login.authError"));
          setLoading(false);
        }
      });
    }
    loadSavedSession();
    retryRef.current = (quiet = false) => {
      if (!quiet) setLoading(true);
      loadSavedSession();
    };
    const { data: listener } = supabase.auth.onAuthStateChange((event, session) => {
      // getSession() above reports the starting state, with the reason when it fails.
      // INITIAL_SESSION repeats it without the reason, so no signal would look signed out.
      if (event === "INITIAL_SESSION") return;
      if (event === "PASSWORD_RECOVERY") setRecoveringPassword(true);
      if (event === "SIGNED_OUT") setRecoveringPassword(false);
      applySession(session);
    });
    return () => {
      mounted = false;
      generation++;
      if (timer) clearTimeout(timer);
      retryRef.current = () => {};
      listener.subscription.unsubscribe();
    };
  }, []);

  async function signIn(email: string, password: string) {
    setError(null);

    if (!supabaseConfigured || demoMode) {
      setError(t("login.configureSupabase"));
      return false;
    }

    setLoading(true);
    const { data, error: authError } = await supabase.auth.signInWithPassword({
      email: email.trim(),
      password,
    });

    if (authError || !data.user) {
      // Supabase words its errors in English ("Invalid login credentials").
      setError(authErrorMessage(authError, t, t("login.signInFailed")));
      setLoading(false);
      return false;
    }

    try {
      const profile = await loadProfile(data.user.id, data.user.email || email);
      setUser(profile);
      setOffline(false);
      setLoading(false);
      return true;
    } catch (e) {
      const next = afterProfileFailure(e, shownUserId.current === data.user.id);
      if (next === "keep") {
        // The sign-in listener already loaded and showed this person.
        setLoading(false);
        return true;
      }
      setUser(null);
      if (next === "offline") setOffline(true);
      else {
        await supabase.auth.signOut({scope: "local"});
        setError(errorMessage(e, t, t("login.invalidProfile")));
      }
      setLoading(false);
      return false;
    }
  }

  async function refreshProfile() {
    if (demoMode) {
      setUser(previous => previous ? {...previous, ...previewAccount(previous)} : previous);
      return;
    }
    if (!supabaseConfigured) return;
    const { data, error: identityError } = await supabase.auth.getUser();
    if (identityError || !data.user) {
      if (identityError && isConnectionError(identityError)) {
        // No signal: keep the saved sign-in, and whoever is already on screen.
        if (!shownUserId.current) setOffline(true);
        throw identityError;
      }
      setUser(null);
      throw new TranslatedError(t("login.authError"));
    }
    try {
      const profile = await loadProfile(data.user.id, data.user.email || "");
      setUser(profile);
      setOffline(false);
      setError(null);
    } catch (e) {
      const next = afterProfileFailure(e, shownUserId.current === data.user.id);
      if (next !== "keep") setUser(null);
      if (next === "offline") setOffline(true);
      else if (next === "signOut") {
        setError(errorMessage(e, t, t("login.invalidProfile")));
        await supabase.auth.signOut({scope: "local"});
      }
      throw e;
    }
  }

  async function signOut(scope: "local" | "global" = "local") {
    if (supabaseConfigured && !demoMode) {
      const {error} = await supabase.auth.signOut({scope});
      if (error) throw error;
    }
    await disableReminder().catch(() => {});
    setRecoveringPassword(false);
    setOffline(false);
    setUser(null);
  }

  function demoSignIn(role: "worker" | "admin") {
    if (!demoMode) return;

    setUser({
      id: role === "admin" ? "demo-admin" : "demo-worker",
      email:
        role === "admin" ? "owner@ottoimpianti.demo" : "luca@ottoimpianti.demo",
      fullName: role === "admin" ? "Otti Impianti Owner" : "Luca Bianchi",
      role,
      mustChangePassword: false,
      active: true,
    });
  }

  const value = useMemo(
    () => ({
      user,
      loading,
      error,
      offline,
      retryConnection,
      signIn,
      signOut,
      demoSignIn,
      refreshProfile,
      recoveringPassword,
      finishRecovery: () => setRecoveringPassword(false),
    }),
    // t changes with the language, so signIn and refreshProfile word their errors in it.
    [user, loading, error, offline, recoveringPassword, t],
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth() {
  const value = useContext(AuthContext);
  if (!value) throw new Error("useAuth must be used inside AuthProvider");
  return value;
}

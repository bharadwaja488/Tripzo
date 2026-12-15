"use client";
import { account, cloud, auth, deviceDemo } from "@/lib/client";
import { useEffect, useState, type FormEvent } from "react";

function emailError(error: { code?: string; message: string }) {
  if (error.code === "email_address_not_authorized")
    return "Tripzo cannot send email to this address. You can still try the demo below.";
  if (error.code === "over_email_send_rate_limit")
    return "Email limit reached. Please wait before trying again.";
  return error.message;
}

const titles = {
  login: "Sign in to Tripzo",
  signup: "Create account",
  confirm: "Confirm your email",
  forgot: "Reset your password",
  reset: "Choose a new password",
};
type Mode = keyof typeof titles;

export default function Login() {
  const [mode, setMode] = useState<Mode>("login"),
    [confirmationEmail, setConfirmationEmail] = useState(""),
    [message, msg] = useState(""),
    [busy, setBusy] = useState(false);
  const [googleEnabled, enableGoogle] = useState(false);
  const signup = mode === "signup";
  const confirming = mode === "confirm";
  const forgot = mode === "forgot";
  const reset = mode === "reset";

  function switchMode(next: Mode) {
    setMode(next);
    msg("");
  }

  useEffect(() => {
    if (!cloud) return;
    let active = true;
    let unsubscribe: (() => void) | undefined;
    const params = new URLSearchParams(location.search);
    if (params.has("googleError"))
      msg("Google sign-in was cancelled or expired. Try again or use email.");
    const recoveryLink = params.has("code");
    if (params.has("error") || location.hash.includes("error=")) {
      msg("If this link has expired, request a new one in the same browser.");
    }
    auth()
      .then(({ auth: client }) => {
        if (!active) return;
        const { data } = client.onAuthStateChange((event, session) => {
          if (recoveryLink && event === "PASSWORD_RECOVERY") switchMode("reset");
          if (recoveryLink && event === "INITIAL_SESSION" && !session)
            msg("Request a new reset link and open it in this browser.");
          if (event === "SIGNED_OUT") switchMode("login");
        });
        unsubscribe = () => data.subscription.unsubscribe();
      })
      .catch(() => msg("Could not connect. Refresh and try again."));
    return () => {
      active = false;
      unsubscribe?.();
    };
  }, []);

  useEffect(() => {
    if (!cloud) return;
    const controller = new AbortController();
    // Only offer Google when this Supabase project has enabled it.
    fetch(process.env.NEXT_PUBLIC_SUPABASE_URL + "/auth/v1/settings", {
      headers: { apikey: process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY! },
      signal: controller.signal,
      cache: "no-store",
    })
      .then((response) => response.ok ? response.json() : null)
      .then((settings) => enableGoogle(settings?.external?.google === true))
      .catch(() => {}); // Keep the existing sign-in options on a settings error.
    return () => controller.abort();
  }, []);

  async function googleSignIn() {
    if (busy) return;
    setBusy(true);
    msg("");
    try {
      const save = new URLSearchParams(location.search).get("save") === "1" &&
        sessionStorage.returnTo === "save";
      sessionStorage.tripzoGoogle = save ? "save" : "login";
      const { error } = await (await auth()).auth.signInWithOAuth({
        provider: "google",
        options: { redirectTo: location.origin + "/login/google" },
      });
      if (error) throw error;
    } catch {
      setBusy(false);
      msg("Could not start Google sign-in. Retry or use email.");
    }
  }

  function finish(demo = false) {
    if (demo) {
      if (cloud) sessionStorage.tripzoDemo = "yes";
      else localStorage.preview = "yes";
    } else sessionStorage.removeItem("tripzoDemo");
    const pending =
      new URLSearchParams(location.search).get("save") === "1" &&
      sessionStorage.returnTo === "save";
    if (!pending) sessionStorage.removeItem("returnTo");
    location.replace(pending ? "/itinerary?save=1" : "/trips");
  }

  async function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (busy) return;
    const form = new FormData(e.currentTarget);
    const email = String(form.get("email") ?? "").trim();
    const password = String(form.get("password") ?? "");
    if ((signup || reset) && password !== form.get("confirm")) {
      msg("The passwords do not match.");
      return;
    }
    setBusy(true);
    msg("");
    try {
      const client = (await auth()).auth;
      if (confirming) {
        const { data } = await client.getSession();
        const user = data.session?.user;
        if (
          !user?.email_confirmed_at ||
          user.email?.toLowerCase() !== confirmationEmail.toLowerCase()
        ) {
          msg("Open the confirmation link in this browser or sign in manually.");
        } else finish();
        return;
      }
      if (forgot) {
        const { error } = await client.resetPasswordForEmail(email, {
          redirectTo: location.origin + "/login",
        });
        msg(
          error
            ? emailError(error)
            : "If this email has an account, open the reset link in this browser.",
        );
        return;
      }
      if (reset) {
        const { error } = await client.updateUser({ password });
        if (error) msg(error.message);
        else finish();
        return;
      }
      const { data, error } = signup
        ? await client.signUp({
            email,
            password,
            options: {
              data: { full_name: String(form.get("name")).trim() },
              emailRedirectTo: location.origin + "/trips",
            },
          })
        : await client.signInWithPassword({ email, password });
      if (error) msg(signup ? emailError(error) : error.message);
      else if (!data.session) {
        setConfirmationEmail(email);
        switchMode("confirm");
      } else finish();
    } catch {
      msg("Connection failed. Please retry.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <main className="wrap inner">
      <div className="panel login space-y-5">
        <h2>{cloud ? titles[mode] : "Save trips on this device"}</h2>
        {cloud && (
          <form key={mode} className="space-y-4" onSubmit={submit}>
            {googleEnabled && (mode === "login" || signup) && (
              <>
                <button type="button" className="primary w-full"
                  disabled={busy} onClick={googleSignIn}>
                  Continue with Google
                </button>
                <p className="text-center text-sm">or use email</p>
              </>
            )}
            {signup && (
              <label>
                Full name
                <input
                  name="name"
                  autoComplete="name"
                  maxLength={100}
                  pattern={".*\\S.*"}
                  required
                />
              </label>
            )}
            {confirming && (
              <p>
                Open the link sent to <strong>{confirmationEmail}</strong> in
                this browser, then return here and choose Continue. If you
                confirmed on another device, sign in below to finish saving.
              </p>
            )}
            {!reset && !confirming && (
              <label>
                Email
                <input
                  name="email"
                  type="email"
                  defaultValue={mode === "login" ? confirmationEmail : ""}
                  autoComplete="email"
                  required
                />
              </label>
            )}
            {!forgot && !confirming && (
              <label>
                {reset ? "New password" : "Password"}
                <input
                  type="password"
                  name="password"
                  required
                  minLength={mode === "login" ? 1 : 8}
                  autoComplete={
                    mode === "login" ? "current-password" : "new-password"
                  }
                />
              </label>
            )}
            {(signup || reset) && (
              <label>
                Confirm password
                <input
                  type="password"
                  name="confirm"
                  required
                  minLength={8}
                  autoComplete="new-password"
                />
                <small>Use at least 8 characters.</small>
              </label>
            )}
            <p role="status">{message}</p>
            <button disabled={busy} className="primary w-full">
              {busy
                ? "Please wait…"
                : confirming
                  ? "Continue"
                  : signup
                    ? "Register"
                    : forgot
                      ? "Send reset link"
                      : reset
                        ? "Update password"
                        : "Sign in"}
            </button>
            {!reset && (
              <div className="row">
                <button
                  disabled={busy}
                  type="button"
                  className="text"
                  onClick={() =>
                    switchMode(mode === "login" ? "signup" : "login")
                  }
                >
                  {confirming
                    ? "Sign in after confirming elsewhere"
                    : mode === "login"
                      ? "Create an account"
                      : "Back to sign in"}
                </button>
                {mode === "login" && (
                  <button
                    disabled={busy}
                    type="button"
                    className="text"
                    onClick={() => switchMode("forgot")}
                  >
                    Forgot password?
                  </button>
                )}
              </div>
            )}
          </form>
        )}
        {(!cloud || mode === "login" || signup || forgot) && (
          <div className={cloud ? "border-t border-slate-200 pt-5" : ""}>
            <p className="text-sm">
              Demo trips stay in this browser and are visible to anyone using
              this browser profile. No account required.
            </p>
            <button
              type="button"
              disabled={busy}
              className={cloud ? "chip w-full" : "primary w-full mt-4"}
              onClick={async () => {
                setBusy(true);
                try {
                  if (cloud && !deviceDemo() && (await account())) {
                    msg("Sign out of your account before starting a demo.");
                    return;
                  }
                  finish(true);
                } catch {
                  msg("Could not start the demo. Check browser storage and retry.");
                } finally {
                  setBusy(false);
                }
              }}
            >
              Continue as demo traveler
            </button>
          </div>
        )}
      </div>
    </main>
  );
}

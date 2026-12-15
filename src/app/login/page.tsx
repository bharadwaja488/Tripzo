"use client";
import { account, cloud, auth, deviceDemo } from "@/lib/client";
import { useEffect, useState } from "react";

import { Luggage, Info } from "lucide-react";
import styles from "./login.module.css";

function GoogleIcon() {
  return (
    <svg width="20" height="20" viewBox="0 0 24 24" aria-hidden="true">
      <path fill="#4285F4" d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92a5.06 5.06 0 0 1-2.2 3.32v2.76h3.57c2.08-1.92 3.27-4.74 3.27-8.09Z"/>
      <path fill="#34A853" d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.76c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84A11 11 0 0 0 12 23Z"/>
      <path fill="#FBBC05" d="M5.84 14.11a6.6 6.6 0 0 1 0-4.22V7.05H2.18a11 11 0 0 0 0 9.9l3.66-2.84Z"/>
      <path fill="#EA4335" d="M12 5.36c1.62 0 3.06.56 4.2 1.64l3.15-3.15A10.55 10.55 0 0 0 12 1a11 11 0 0 0-9.82 6.05l3.66 2.84C6.71 7.29 9.14 5.36 12 5.36Z"/>
    </svg>
  );
}

export default function Login() {
  const [message, msg] = useState("");
  const [busy, setBusy] = useState(false);
  const [googleEnabled, enableGoogle] = useState<boolean | null>(null);

  useEffect(() => {
    if (!cloud) return;
    if (new URLSearchParams(location.search).has("googleError"))
      msg("Google sign-in was cancelled or expired. Please retry.");
    const controller = new AbortController();
    fetch(process.env.NEXT_PUBLIC_SUPABASE_URL + "/auth/v1/settings", {
      headers: { apikey: process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY! },
      signal: controller.signal,
      cache: "no-store",
    })
      .then((response) => response.ok ? response.json() : null)
      .then((settings) => enableGoogle(settings?.external?.google === true))
      .catch(() => {
        if (!controller.signal.aborted) enableGoogle(false);
      });
    return () => controller.abort();
  }, []);

  function pendingSave() {
    return new URLSearchParams(location.search).get("save") === "1" &&
      sessionStorage.returnTo === "save";
  }

  async function googleSignIn() {
    if (busy) return;
    setBusy(true);
    msg("");
    try {
      sessionStorage.tripzoGoogle = pendingSave() ? "save" : "login";
      const { error } = await (await auth()).auth.signInWithOAuth({
        provider: "google",
        options: { redirectTo: location.origin + "/login/google" },
      });
      if (error) throw error;
    } catch {
      setBusy(false);
      msg("Could not start Google sign-in. Please retry.");
    }
  }

  async function startDemo() {
    if (busy) return;
    setBusy(true);
    try {
      if (cloud && !deviceDemo() && (await account())) {
        msg("Sign out of your account before starting a demo.");
        return;
      }
      if (cloud) sessionStorage.tripzoDemo = "yes";
      else localStorage.preview = "yes";
      sessionStorage.removeItem("tripzoGoogle");
      const save = pendingSave();
      if (!save) sessionStorage.removeItem("returnTo");
      location.replace(save ? "/itinerary?save=1" : "/trips");
    } catch {
      msg("Could not start the demo. Check browser storage and retry.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <main className={styles.stage}>
      <section className={styles.card} aria-labelledby="login-heading">
        <div className={styles.content}>
          <svg className={styles.flight} width="144" height="44" viewBox="0 0 144 44" aria-hidden="true">
            <path d="M2 32q16-18 39-7c28 13 19-25 3-11S77 48 98 22"
              fill="none" stroke="currentColor" strokeWidth="1.7" strokeDasharray="3 5" strokeLinecap="round" />
            <path d="M99 15 136 3 122 40 115 24Z" fill="currentColor" />
            <path d="m115 24 17-17-21 14" fill="#14b8a6" />
            <path d="m115 24-3 11 7-6" fill="currentColor" />
          </svg>
          <h1 id="login-heading">{cloud ? "Sign in to Tripzo" : "Try Tripzo"}</h1>
          {cloud && (
            <>
              <p className={styles.intro}>Save your trips and pick up where you left off on any device.</p>
              <button type="button" className={styles.google}
                disabled={busy || !googleEnabled} onClick={googleSignIn}>
                <GoogleIcon />
                Continue with Google
              </button>
              {googleEnabled === false && (
                <p role="alert">Google sign-in is unavailable. Refresh to try again.</p>
              )}
              <div className={styles.divider}>or</div>
            </>
          )}
          <button type="button" disabled={busy} className={styles.demo}
            aria-describedby="demo-note" onClick={startDemo}>
            <Luggage size={19} aria-hidden="true" />
            Continue as demo traveler
          </button>
          {message && <p role="status">{message}</p>}
          <p className={styles.note} id="demo-note">
            <Info size={15} aria-hidden="true" />
            <span>Demo trips stay in this browser. Anyone using this browser profile can see them.</span>
          </p>
        </div>
      </section>
    </main>
  );
}

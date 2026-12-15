"use client";
import { account, cloud, auth, deviceDemo } from "@/lib/client";
import { useEffect, useState } from "react";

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
    <main className="wrap inner">
      <div className="panel login space-y-5">
        <h2>{cloud ? "Sign in to Tripzo" : "Save trips on this device"}</h2>
        {cloud && (
          <>
            <p>Sign in to save your trips and open them on any device.</p>
            <button type="button" className="primary w-full"
              disabled={busy || !googleEnabled} onClick={googleSignIn}>
              Continue with Google
            </button>
            {googleEnabled === false && (
              <p role="alert">Google sign-in is unavailable. Refresh to try again.</p>
            )}
          </>
        )}
        {message && <p role="status">{message}</p>}
        <div className={cloud ? "border-t border-slate-200 pt-5" : ""}>
          <p className="text-sm">
            Demo trips stay in this browser and are visible to anyone using
            this browser profile. No account required.
          </p>
          <button type="button" disabled={busy}
            className={cloud ? "chip w-full mt-4" : "primary w-full mt-4"}
            onClick={startDemo}>
            Continue as demo traveler
          </button>
        </div>
      </div>
    </main>
  );
}

"use client";
import { useEffect, useRef } from "react";
import { auth } from "@/lib/client";

export default function GoogleCallback() {
  const started = useRef(false);
  useEffect(() => {
    if (started.current) return;
    started.current = true;

    async function complete() {
      let save = false;
      try {
        const intent = sessionStorage.getItem("tripzoGoogle");
        sessionStorage.removeItem("tripzoGoogle");
        save = intent === "save" && sessionStorage.returnTo === "save";
        const params = new URLSearchParams(location.search);
        const code = params.get("code");
        history.replaceState(history.state, "", location.pathname);
        if (!intent || !code || params.has("error")) throw Error();
        const { data, error } = await (await auth()).auth.exchangeCodeForSession(code);
        if (error || !data.session) throw Error();
        sessionStorage.removeItem("tripzoDemo");
        if (!save) sessionStorage.removeItem("returnTo");
        location.replace(save ? "/itinerary?save=1" : "/trips");
      } catch {
        location.replace(save ? "/login?save=1&googleError=1" : "/login?googleError=1");
      }
    }
    void complete();
  }, []);
  return <main className="wrap inner"><p role="status">Finishing Google sign-in…</p></main>;
}

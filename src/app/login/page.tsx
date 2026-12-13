"use client";
import { cloud, auth } from "@/lib/client";
import { useState } from "react";
export default function Login() {
  const [signup, toggle] = useState(false),
    [message, msg] = useState(""),
    [busy, set] = useState(false);
  function finish() {
    location.replace(
      sessionStorage.returnTo === "save" ? "/itinerary/?save=1" : "/trips/",
    );
    sessionStorage.removeItem("returnTo");
  }
  return (
    <main className="wrap inner">
      <div className="panel login space-y-5">
        <h2>{signup ? "Create account" : "Sign in to Tripzo"}</h2>
        {!cloud ? (
          <>
            <p>
              Demo profile · Trips stay in this browser. Anyone using this
              browser can access them. No password or real account required.
            </p>
            <button
              className="primary w-full"
              onClick={() => {
                localStorage.preview = "yes";
                finish();
              }}
            >
              Continue as demo traveler
            </button>
          </>
        ) : (
          <form
            className="space-y-4"
            onSubmit={async (e) => {
              e.preventDefault();
              set(true);
              const f = new FormData(e.currentTarget),
                credentials = {
                  email: String(f.get("email")),
                  password: String(f.get("password")),
                };
              try {
                const client = (await auth()).auth;
                const r = signup
                  ? await client.signUp({
                      ...credentials,
                      options: { data: { full_name: f.get("name") } },
                    })
                  : await client.signInWithPassword(credentials);
                if (r.error) msg(r.error.message);
                else if (!r.data.session)
                  msg("Confirm your email, then sign in here.");
                else finish();
              } catch {
                msg("Connection failed. Please retry.");
              } finally {
                set(false);
              }
            }}
          >
            {signup && (
              <label>
                Full name
                <input name="name" required />
              </label>
            )}
            <label>
              Email
              <input name="email" type="email" required />
            </label>
            <label>
              Password
              <input type="password" name="password" required minLength={8} />
            </label>
            <p role="status">{message}</p>
            <button disabled={busy} className="primary w-full">
              {signup ? "Register" : "Sign in"}
            </button>
            <button
              type="button"
              className="text"
              onClick={() => toggle(!signup)}
            >
              {signup ? "Already registered? Sign in" : "Create an account"}
            </button>
          </form>
        )}
      </div>
    </main>
  );
}

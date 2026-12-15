"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useState, useEffect } from "react";
import { Menu, X, UserRound } from "lucide-react";
import { account, auth, cloud, deviceDemo, logout } from "@/lib/client";
export default function Header() {
  const path = usePathname(),
    [signOutError, showError] = useState(false),
    [open, set] = useState(false),
    [user, login] = useState(false);
  useEffect(() => {
    set(false);
    showError(false);
    if (!cloud || deviceDemo()) {
      account()
        .then(login)
        .catch(() => login(false));
      return;
    }
    let active = true;
    let unsubscribe: (() => void) | undefined;
    auth()
      .then(({ auth: client }) => {
        if (!active) return;
        const { data } = client.onAuthStateChange((event, session) => {
          const previous = sessionStorage.getItem("tripOwner");
          const owner = session?.user.id;
          login(!!owner);
          if (owner) sessionStorage.setItem("tripOwner", owner);
          else sessionStorage.removeItem("tripOwner");
          if (event === "SIGNED_OUT" || (previous && previous !== owner)) {
            sessionStorage.removeItem("current");
            sessionStorage.removeItem("returnTo");
            if (path.startsWith("/trips") || path.startsWith("/itinerary")) {
              location.replace("/");
            }
          }
        });
        unsubscribe = () => data.subscription.unsubscribe();
      })
      .catch(() => login(false));
    return () => {
      active = false;
      unsubscribe?.();
    };
  }, [path]);
  const isLogin = path === "/login" || path === "/login/";
  return (
    <header className={path === "/" ? "home" : isLogin ? "login-header" : ""}>
      <div className="wrap flex items-center justify-between">
        <Link className="logo" href="/">
          <svg
            width="43"
            height="44"
            viewBox="0 0 44 44"
            fill="none"
            aria-hidden
          >
            <path d="M4 15 41 3 27 40 20 24Z" fill="currentColor" />
            <path d="m20 24 17-17-21 14" fill="#14b8a6" />
            <path d="m20 24-3 11 7-6" fill="currentColor" />
          </svg>
          Tripzo
        </Link>
        <nav className={open ? "open" : ""}>
          {[
            ["/", "Home"],
            ["/plan/", "Plan a Trip"],
            ["/trips/", "My Trips"],
            ["/#how", "How it works"],
          ].map(([url, title]) => (
            <Link
              key={url}
              onClick={() => set(false)}
              className={
                path.replace(/\/$/, "") === url.slice(0, -1) ? "active" : ""
              }
              href={url}
            >
              {title}
            </Link>
          ))}
        </nav>
        <div className="flex items-center gap-4">
          {user ? (
            <button
              className="signin"
              onClick={async () => {
                try {
                  await logout();
                  location.replace("/");
                } catch {
                  showError(true);
                }
              }}
            >
              Sign out
            </button>
          ) : (
            <Link className="signin" href="/login/">
              <UserRound size={17} />
              Sign in
            </Link>
          )}
          <button
            aria-label="Toggle menu"
            aria-expanded={open}
            className="toggle"
            onClick={() => set(!open)}
          >
            {open ? <X /> : <Menu />}
          </button>
        </div>
      </div>
      {signOutError && (
        <p role="alert" className="bg-white text-center py-2">
          Could not sign out. Please retry.
        </p>
      )}
    </header>
  );
}

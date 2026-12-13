"use client";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useState, useEffect } from "react";
import { Menu, X, UserRound } from "lucide-react";
import { account, logout } from "@/lib/client";
export default function Header() {
  const router = useRouter(),
    path = usePathname(),
    [open, set] = useState(false),
    [user, login] = useState(false);
  useEffect(() => {
    set(false);
    account()
      .then(login)
      .catch(() => login(false));
  }, [path]);
  return (
    <header className={path === "/" ? "home" : ""}>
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
                await logout();
                login(false);
                router.push("/");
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
    </header>
  );
}

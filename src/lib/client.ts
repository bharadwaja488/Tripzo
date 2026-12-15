import type { Trip } from "./travel";
export const cloud = Boolean(
  process.env.NEXT_PUBLIC_SUPABASE_URL &&
  process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY,
);
async function connect() {
  const { createClient } = await import("@supabase/supabase-js");
  return createClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
    {
      auth: {
        flowType: "pkce",
        // The Google callback explicitly checks the exchange result before saving.
        detectSessionInUrl: !/^\/login\/google\/?$/.test(location.pathname),
      },
    },
  );
}
let instance: ReturnType<typeof connect>;
export function auth() {
  return (instance ??= connect());
}
async function token() {
  return (await (await auth()).auth.getSession()).data.session?.access_token;
}
// Opt in per tab on hosted builds. Never fall back to the demo on auth errors.
export function deviceDemo() {
  return cloud ? sessionStorage.tripzoDemo === "yes" : localStorage.preview === "yes";
}
export async function account() {
  return deviceDemo() || (cloud && !!(await token()));
}
export async function logout() {
  if (cloud && !deviceDemo()) {
    const { error } = await (await auth()).auth.signOut({ scope: "local" });
    if (error) throw error;
  } else if (cloud) sessionStorage.removeItem("tripzoDemo");
  else localStorage.removeItem("preview");
  sessionStorage.removeItem("current");
  sessionStorage.removeItem("returnTo");
}
export async function api(
  path: string,
  body?: unknown,
  method = body ? "POST" : "GET",
  signal?: AbortSignal,
) {
  const key = cloud && !deviceDemo() ? await token() : null;
  const res = await fetch("/api/" + path, {
    method,
    headers: {
      "Content-Type": "application/json",
      ...(key ? { Authorization: "Bearer " + key } : {}),
    },
    body: JSON.stringify(body),
    signal: signal ?? AbortSignal.timeout(60000),
  });
  const data = await res.json();
  if (!res.ok) throw Error(data.error || "Request failed. Try again.");
  return data;
}
export async function saved(
  method = "GET",
  id = "",
  value?: Trip | string,
): Promise<Trip[]> {
  if (!(await account())) throw Error("Please sign in again.");
  if (cloud && !deviceDemo())
    return api(
      "trips" + (id ? "/" + id : ""),
      typeof value === "string" ? { title: value } : value,
      method,
    );
  let list: Trip[] = JSON.parse(localStorage.trips || "[]");
  if (id && !list.some((t) => t.id === id)) throw Error("Trip not found.");
  if (method === "GET" && id) return list.filter((t) => t.id === id);
  if (method === "DELETE") list = list.filter((t) => t.id !== id);
  if (method === "PATCH")
    list = list.map((t) =>
      t.id !== id
        ? t
        : typeof value === "string"
          ? { ...t, plan: { ...t.plan, title: value } }
          : { ...(value as Trip), id },
    );
  if (method === "POST")
    list.unshift({ ...(value as Trip), id: crypto.randomUUID() });
  if (method !== "GET") localStorage.trips = JSON.stringify(list);
  if (value && typeof value !== "string") {
    return method === "POST" ? [list[0]] : list.filter((t) => t.id === id);
  }
  return list;
}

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
  );
}
let instance: ReturnType<typeof connect>;
export function auth() {
  return (instance ??= connect());
}
async function token() {
  return (await (await auth()).auth.getSession()).data.session?.access_token;
}
export async function account() {
  return cloud ? !!(await token()) : localStorage.preview === "yes";
}
export async function logout() {
  if (cloud) await (await auth()).auth.signOut();
  else localStorage.removeItem("preview");
  sessionStorage.removeItem("current");
}
export async function api(
  path: string,
  body?: unknown,
  method = body ? "POST" : "GET",
  signal?: AbortSignal,
) {
  const key = cloud ? await token() : null;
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
  if (cloud)
    return api(
      "trips" + (id ? "/" + id : ""),
      typeof value === "string" ? { title: value } : value,
      method,
    );
  let list: Trip[] = JSON.parse(localStorage.trips || "[]");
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
  return list;
}

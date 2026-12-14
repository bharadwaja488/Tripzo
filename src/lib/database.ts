import { createClient } from "@supabase/supabase-js";
import { z } from "zod";
import { tripTotal, tripSchema } from "./travel";
import { Failure, readJson } from "./server";
export async function database(req: Request, id?: string) {
  const bearer = req.headers.get("authorization");
  if (!bearer?.startsWith("Bearer "))
    throw new Failure(401, "Sign in required.");
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL,
    key = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  if (!url || !key) throw new Failure(503, "Database unavailable.");
  const db = createClient(url, key, {
    global: { headers: { Authorization: bearer } },
    auth: { persistSession: false },
  });
  const {
    data: { user },
  } = await db.auth.getUser(bearer.slice(7));
  if (!user) throw new Failure(401, "Invalid session.");
  if (id) z.uuid().parse(id);
  const table = () => db.from("trips"),
    owner = user.id;
  if (req.method !== "GET") {
    let result;
    let writtenTrip;
    if (req.method === "DELETE")
      result = await table()
        .delete()
        .eq("id", id)
        .eq("user_id", owner)
        .select("id");
    else {
      const body = await readJson(req);
      let values;
      if (id && body && typeof body === "object" && "title" in body)
        values = { title: z.string().trim().min(1).max(160).parse(body.title) };
      else {
        const t = tripSchema.parse(body),
          p = t.p;
        writtenTrip = t;
        values = {
          user_id: owner,
          title: t.plan.title,
          destination: p.destination,
          start_date: p.date,
          duration_days: p.days,
          traveler_count: p.people,
          budget: p.budget,
          currency: p.currency,
          preferences: p,
          estimated_total: tripTotal(t),
          itinerary: t,
        };
      }
      result = id
        ? await table()
            .update({ ...values, updated_at: new Date().toISOString() })
            .eq("user_id", owner)
            .eq("id", id)
            .select("id")
        : await table().insert(values).select("id");
    }
    if (result.error) throw result.error;
    if (!result.data.length) throw new Failure(404, "Trip not found.");
    // A second tab can insert between this write and a list query.
    if (writtenTrip) return [{ ...writtenTrip, id: result.data[0].id }];
  }
  let query = table()
    .select("id,title,itinerary")
    .eq("user_id", owner)
    .order("created_at", { ascending: false });
  if (id && req.method === "GET") query = query.eq("id", id);
  const { data, error } = await query;
  if (error) throw error;
  if (id && req.method === "GET" && !data.length)
    throw new Failure(404, "Trip not found.");
  return data.map((row) => {
    const t = tripSchema.parse(row.itinerary);
    t.plan.title = row.title;
    return { ...t, id: row.id };
  });
}

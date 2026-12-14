import { endpoint, Failure, readJson } from "@/lib/server";
import { z } from "zod";
export function POST(req: Request) {
  return endpoint(req, async () => {
    const key = process.env.GOOGLE_PLACES_API_KEY;
    if (!key) throw new Failure(503, "Places unavailable.");
    const { city, spots } = z
      .object({
        city: z.string().max(120),
        spots: z.array(z.string().max(160)).length(4),
      })
      .parse(await readJson(req));
    return Promise.all(
      [city, ...spots.map((s) => s + ", " + city)].map(async (textQuery) => {
        const r = await fetch(
          "https://places.googleapis.com/v1/places:searchText",
          {
            method: "POST",
            headers: {
              "Content-Type": "application/json",
              "X-Goog-Api-Key": key,
              "X-Goog-FieldMask": "places.location",
            },
            body: JSON.stringify({ textQuery, pageSize: 1 }),
            signal: AbortSignal.any([req.signal, AbortSignal.timeout(8000)]),
          },
        );
        if (!r.ok) return null;
        const loc = (await r.json()).places?.[0]?.location;
        return loc ? [loc.longitude, loc.latitude] : null;
      }),
    );
  });
}

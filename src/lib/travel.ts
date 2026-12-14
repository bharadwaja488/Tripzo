import { z } from "zod";
export const interests = [
  "Adventure",
  "Nature",
  "Food",
  "Culture",
  "Shopping",
  "Relaxation",
  "Spiritual",
] as const;
export const rates = { INR: 1, USD: 86, EUR: 98, GBP: 115 };
const tripInputs = z.object({
  origin: z.string().trim().min(2).max(120).regex(/\p{L}/u).optional(),
  destination: z.string().trim().min(2).max(120),
  date: z.iso.date(),
  days: z.number().int().min(1).max(7),
  farePerPerson: z.number().int().min(0).max(100000000).optional(),
  budget: z.number().positive().max(100000000),
  currency: z.enum(["INR", "USD", "EUR", "GBP"]),
  people: z.number().int().min(1).max(20),
  group: z.enum(["Solo", "Couple", "Family", "Friends"]),
  interests: z.array(z.enum(interests)).min(1).max(7),
  pace: z.enum(["Relaxed", "Balanced", "Busy"]),
});
export type Pref = z.infer<typeof tripInputs>;
export const preferences = tripInputs.refine((p) => destinationBudget(p) > 0, {
  path: ["farePerPerson"],
  message: "Round-trip fares must leave room in the budget for your stay.",
});
export function groupFare(p: Pref): number {
  return (p.farePerPerson ?? 0) * p.people;
}
export function destinationBudget(p: Pref): number {
  return p.budget - groupFare(p);
}
const label = z.string().trim().min(1).max(160),
  note = z.string().trim().min(4).max(700),
  cost = z.number().min(0).max(100000000);
export const daySchema = z.object({
  stops: z
    .array(
      z.object({
        period: z.enum(["Morning", "Afternoon", "Evening"]),
        name: label,
        detail: note,
        cost,
      }),
    )
    .length(3),
  restaurant: label,
  Accommodation: cost,
  Food: cost,
  Transport: cost,
  Miscellaneous: cost,
  tip: note,
});
export const planSchema = z.object({
  title: label,
  destination: label,
  currency: preferences.shape.currency,
  duration: z.number().int().min(1).max(7),
  days: z.array(daySchema).min(1).max(7),
});
export type Plan = z.infer<typeof planSchema>;
export type Day = Plan["days"][number];
export function validate(p: Pref, data: unknown, count = p.days) {
  const a = planSchema.parse(data);
  if (
    a.days.length !== count ||
    a.duration !== count ||
    a.destination !== p.destination ||
    a.currency !== p.currency ||
    a.days.some(
      (d) =>
        d.stops.map((s) => s.period).join() !== "Morning,Afternoon,Evening",
    )
  )
    throw Error("Unexpected itinerary");
  return a;
}
export const tripSchema = z
  .object({
    p: preferences,
    plan: planSchema,
    demo: z.boolean(),
    optimized: z.boolean(),
  })
  .superRefine(({ p, plan }, ctx) => {
    try {
      validate(p, plan);
    } catch {
      ctx.addIssue({ code: "custom", message: "Invalid plan" });
    }
  });
export type Trip = z.infer<typeof tripSchema> & { id?: string };
export function breakdown(days: Day[]) {
  const sums = {
    Accommodation: 0,
    Food: 0,
    Transport: 0,
    Activities: 0,
    Miscellaneous: 0,
  };
  for (const d of days) {
    for (const k of [
      "Accommodation",
      "Food",
      "Transport",
      "Miscellaneous",
    ] as const)
      sums[k] += d[k];
    sums.Activities += d.stops.reduce((t, s) => t + s.cost, 0);
  }
  return sums;
}
export const total = (days: Day[]) =>
  Object.values(breakdown(days)).reduce((a, b) => a + b, 0);
export function tripTotal(trip: Trip) {
  return total(trip.plan.days) + groupFare(trip.p);
}
export const money = (n: number, currency: string) =>
  new Intl.NumberFormat(currency === "INR" ? "en-IN" : "en-US", {
    style: "currency",
    currency,
    maximumFractionDigits: 0,
  }).format(n);
export function today() {
  const d = new Date();
  return new Date(+d - d.getTimezoneOffset() * 60000)
    .toISOString()
    .slice(0, 10);
}

// Compare calendar days in UTC to keep a one-day trip on its start date.
export function tripDates(p: Pick<Pref, "date" | "days">, asOf: string) {
  const end = new Date(p.date + "T00:00:00Z");
  end.setUTCDate(end.getUTCDate() + p.days - 1);
  const last = end.toISOString().slice(0, 10);
  const status = asOf < p.date ? "Upcoming" : asOf > last ? "Past" : "Ongoing";
  return { last, status };
}

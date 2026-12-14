"use client";
import { useRouter } from "next/navigation";
import { useState, useEffect, useCallback, useRef } from "react";
import { motion } from "motion/react";
import {
  Sunrise,
  Sun,
  Sunset,
  Utensils,
  RefreshCw,
  Bookmark,
  MapPinned,
  Wallet,
  Printer,
} from "lucide-react";
import Link from "next/link";
import PrintItinerary, {
  dayDate,
  mapSearch,
} from "@/components/PrintItinerary";
import dynamic from "next/dynamic";
import {
  breakdown,
  money,
  groupFare,
  tripTotal,
  tripSchema,
  type Trip,
} from "@/lib/travel";
import { covers, economize, sample, photo, cities } from "@/lib/demo";
import { account, api, saved, deviceDemo } from "@/lib/client";
const LiveMap = dynamic(() => import("@/components/LiveMap"), { ssr: false });
export default function Itinerary() {
  const router = useRouter();
  const [trip, set] = useState<Trip | null>(),
    [index, select] = useState(0),
    [busy, wait] = useState(""),
    [message, msg] = useState(""),
    [marker, mark] = useState(0);
  const started = useRef(false);
  const save = useCallback(
    async (t: Trip) => {
      wait("Saving…");
      msg("");
      try {
        if (!(await account())) {
          sessionStorage.returnTo = "save";
          router.push("/login?save=1");
          return;
        }
        const [updated] = await saved(t.id ? "PATCH" : "POST", t.id, t);
        if (!updated?.id || (t.id && updated.id !== t.id)) {
          throw Error("Missing saved trip");
        }
        sessionStorage.setItem("current", JSON.stringify(updated));
        set(updated);
        msg(
          deviceDemo() ? "Saved to My Trips in this browser." : "Saved to My Trips.",
        );
      } catch {
        msg("Save failed. Check your session and retry.");
      } finally {
        wait("");
      }
    },
    [router],
  );
  useEffect(() => {
    if (started.current) return;
    started.current = true;
    let raw;
    try {
      raw = JSON.parse(sessionStorage.current || "null");
    } catch {
      set(null);
      return;
    }
    if (!tripSchema.safeParse(raw).success) {
      set(null);
      return;
    }
    set(raw);
    if (location.search === "?save=1") {
      history.replaceState(history.state, "", "/itinerary");
      if (sessionStorage.returnTo === "save") {
        sessionStorage.removeItem("returnTo");
        void save(raw);
      }
    }
  }, [save]);
  if (trip === undefined)
    return (
      <main className="wrap inner">
        <div className="skeleton" />
      </main>
    );
  if (!trip)
    return (
      <main className="wrap inner">
        <h2>Where to next?</h2>
        <Link className="primary mt-6" href="/plan/">
          Plan a trip
        </Link>
      </main>
    );
  const { p, plan, optimized } = trip,
    day = plan.days[index],
    fare = groupFare(p),
    sum = tripTotal(trip),
    fmt = (n: number) => money(n, p.currency);
  const spots = [...day.stops.map((s) => s.name), day.restaurant];
  async function change(t: Trip, reduce: boolean) {
    if (busy) return;
    msg("");
    wait(reduce ? "Comparing costs…" : "Refreshing day…");
    try {
      const next = structuredClone(t);
      if (!t.demo)
        next.plan = (
          await api(
            "trips/" + (reduce ? "optimize-budget" : "regenerate-day"),
            { trip: t, index },
          )
        ).plan;
      else if (reduce) next.plan.days = plan.days.map(economize);
      else {
        const used = plan.days.flatMap((d) => d.stops.map((s) => s.name));
        const options = Array.from({ length: 6 }, (_, i) =>
          sample(p, index, i + 1),
        );
        const alt = options.find((d) => !used.includes(d.stops[0].name)) ?? {
          ...day,
          stops: day.stops.map((s, i) => ({
            ...day.stops[(i + 1) % 3],
            period: s.period,
          })),
        };
        next.plan.days[index] =
          optimized && !used.includes(alt.stops[0].name) ? economize(alt) : alt;
      }
      if (reduce) {
        next.optimized = true;
        msg(
          "Estimated savings " +
            fmt(sum - tripTotal(next)) +
            ". Review the updated tips below.",
        );
      } else {
        if (!t.demo) next.optimized = false;
        msg("Day " + (index + 1) + " updated. Save to keep your changes.");
      }
      sessionStorage.setItem("current", JSON.stringify(next));
      set(next);
      mark(0);
    } catch (e) {
      msg(e instanceof Error ? e.message : "Please retry.");
    } finally {
      wait("");
    }
  }
  const date = dayDate(p.date, index);
  const items: [string, number][] = Object.entries(breakdown(plan.days)),
    colors = ["#0d9488", "#f59e0b", "#5782cd", "#9354b4", "#8496aa", "#be5160"];
  if (fare) items.push(["Round-trip fares", fare]);
  return (
    <main className="wrap inner trip-page">
      <div className="banner row">
        <img src={photo(p.destination)} alt="" />
        <div>
          <strong>
            {trip.demo ? "Demo itinerary" : "Gemini itinerary"} ·{" "}
            {p.destination}
            {!covers.includes(p.destination) && " · Illustrative cover"}
          </strong>
          <h1 className="my-3">{plan.title}</h1>
          {p.days} {p.days === 1 ? "day" : "days"} · {p.people} traveler
          {p.people > 1 ? "s" : ""} · {p.pace} · {p.interests.join(", ")}
        </div>
        <button
          disabled={!!busy}
          className="primary"
          onClick={() => save(trip)}
        >
          <Bookmark size={18} />
          {trip.id ? "Save changes" : "Save Trip"}
        </button>
      </div>
      {p.origin && (
        <a
          className="text mt-4 block break-words"
          target="_blank"
          rel="noopener noreferrer"
          href={
            "https://www.google.com/maps/dir/?" +
            new URLSearchParams({
              api: "1",
              origin: p.origin + ", India",
              destination: p.destination + ", India",
            })
          }
        >
          Directions from {p.origin} to {p.destination} ↗
        </a>
      )}
      <div className="row my-5">
        <div>
          {plan.days.map((_, i) => (
            <button
              key={i}
              className="chip"
              disabled={!!busy}
              aria-pressed={index === i}
              onClick={() => {
                select(i);
                mark(0);
                msg("");
              }}
            >
              Day {i + 1}
            </button>
          ))}
        </div>
        <div className="flex items-center gap-5">
          <button
            className="text min-h-10"
            disabled={!!busy}
            onClick={() => {
              if (typeof window.print === "function") window.print();
              else
                msg(
                  "Open Tripzo in a browser with printing support to save a PDF.",
                );
            }}
          >
            <Printer size={17} aria-hidden /> Print / Save PDF
          </button>
          <Link className="text" href="/trips/">
            My Trips
          </Link>
        </div>
      </div>
      <div role="status" className="text mb-3">
        {busy || message}
      </div>
      <div className="columns">
        <motion.section
          key={index}
          initial={{ opacity: 0.7 }}
          animate={{ opacity: 1 }}
          className="panel"
        >
          <div className="row">
            <h3>
              {date.toLocaleDateString("en-IN", {
                weekday: "long",
                month: "short",
                day: "numeric",
              })}
            </h3>
            <button
              className="text"
              disabled={!!busy}
              onClick={() => change(trip, false)}
            >
              <RefreshCw size={16} />
              Regenerate Day
            </button>
          </div>
          {day.stops.map((s, i) => {
            const Icon = [Sunrise, Sun, Sunset][i];
            return (
              <button
                className="stop"
                key={s.period}
                onClick={() => {
                  mark(i);
                  document.querySelector("details")?.setAttribute("open", "");
                  document
                    .getElementById("map")
                    ?.scrollIntoView({ block: "nearest" });
                }}
              >
                <Icon />
                <span>
                  <small>
                    {s.period} · {fmt(s.cost)}
                  </small>
                  <b>{s.name}</b>
                  {s.detail}
                </span>
              </button>
            );
          })}
          <button
            className="stop"
            onClick={() => {
              mark(3);
              document.querySelector("details")?.setAttribute("open", "");
            }}
          >
            <Utensils />
            <span>
              <small>
                {trip.demo && !cities.includes(p.destination)
                  ? "Restaurant search"
                  : "Restaurant suggestion"}
              </small>
              <b>{day.restaurant}</b>Daily food allowance {fmt(day.Food)}
            </span>
          </button>
          <p className="tip">
            <b>Travel tip</b> · {day.tip}
          </p>
        </motion.section>
        <aside className="space-y-5">
          <details
            className="panel"
            id="map"
            open={typeof window !== "undefined" && window.innerWidth > 800}
          >
            <summary>
              <MapPinned size={19} /> Explore the map
            </summary>
            {process.env.NEXT_PUBLIC_PLACES === "on" && (
              <LiveMap
                key={spots.join()}
                city={p.destination}
                spots={spots}
                selected={marker}
                mark={mark}
              />
            )}
            <p className="my-3">
              These are map searches. Check locations and availability before
              visiting.
            </p>
            {spots.map((s, i) => (
              <a
                key={i}
                className={"maplink " + (i === marker ? "chosen" : "")}
                target="_blank"
                rel="noreferrer"
                href={mapSearch(s, p.destination)}
              >
                {i + 1}. {s} ↗
              </a>
            ))}
          </details>
          <section className="panel space-y-3">
            <h3>Estimated expenses</h3>
            <div className="row">
              <h2>{fmt(sum)}</h2>
              {p.people > 1 && (
                <span className="text-sm text-slate-600">
                  ≈ {fmt(sum / p.people)} per person
                </span>
              )}
            </div>
            <p>
              {fmt(Math.abs(p.budget - sum))}{" "}
              {sum > p.budget ? "over budget" : "remaining"} · {fmt(p.budget)}{" "}
              budget
            </p>
            <div className="flex h-3 rounded-full overflow-hidden">
              {items.map(([k, n], i) => (
                <div
                  key={k}
                  style={{
                    background: colors[i],
                    width: (100 * n) / (sum || 1) + "%",
                  }}
                />
              ))}
            </div>
            {items.map(([k, n], i) => (
              <div className="row" key={k}>
                <span>
                  <i style={{ background: colors[i] }} />
                  {k === "Transport" ? "Local transport" : k}
                </span>
                <b>{fmt(n)}</b>
              </div>
            ))}
            <button
              className="primary w-full"
              disabled={!!busy || optimized}
              onClick={() => change(trip, true)}
            >
              <Wallet size={18} />
              {optimized ? "Budget optimized" : "Optimize Budget"}
            </button>
            <small>
              {fare
                ? `Includes ${fmt(fare / p.people)} per traveler for the round trip. Fares stay fixed when optimizing.`
                : "Estimates exclude travel to and from the destination."}
            </small>
          </section>
        </aside>
      </div>
      <PrintItinerary trip={trip} items={items} />
    </main>
  );
}

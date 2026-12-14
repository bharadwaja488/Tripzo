"use client";
import { useState, useEffect } from "react";
import Link from "next/link";
import * as Dialog from "@radix-ui/react-dialog";
import { account, deviceDemo, saved } from "@/lib/client";
import { money, today, tripDates, tripTotal, type Trip } from "@/lib/travel";
import { photo } from "@/lib/demo";
const dates = new Intl.DateTimeFormat("en-IN", {
  day: "numeric",
  month: "short",
  year: "numeric",
  timeZone: "UTC",
});
const filters = ["All", "Upcoming", "Ongoing", "Past"] as const;

export default function Trips() {
  const [list, set] = useState<Trip[]>(),
    [guest, sign] = useState(false),
    [query, search] = useState(""),
    [filter, setFilter] = useState<(typeof filters)[number]>("All"),
    [order, sort] = useState(1),
    [error, msg] = useState(""),
    [edit, pick] = useState<{ trip: Trip; remove: boolean }>(),
    [busy, wait] = useState(false);
  useEffect(() => {
    account()
      .then(async (ok) => (ok ? set(await saved()) : sign(true)))
      .catch(() => msg("Unable to load trips. Refresh to retry."));
  }, []);
  const asOf = today();
  const results = list
    ?.filter((t) =>
      [t.p.origin, t.p.destination, t.plan.title]
        .join(" ")
        .toLowerCase()
        .includes(query.toLowerCase().trim()),
    )
    .map((trip) => ({ trip, ...tripDates(trip.p, asOf) }))
    .filter(({ status }) => filter === "All" || filter === status)
    .sort((a, b) => order * a.trip.p.date.localeCompare(b.trip.p.date));
  return (
    <main className="wrap inner">
      <div className="row mb-6">
        <h1>My Trips</h1>
        <Link className="primary" href="/plan/">
          Plan a trip
        </Link>
      </div>
      {guest ? (
        <div className="panel space-y-5">
          <h3>Keep your itineraries together</h3>
          <Link href="/login/" className="text">
            Sign in to see your trips
          </Link>
        </div>
      ) : list ? (
        <>
          <p>
            {deviceDemo()
              ? "Demo profile · Saved in this browser only"
              : "Saved to your account"}
          </p>
          <div
            className="mt-4 flex flex-wrap"
            role="group"
            aria-label="Trip dates"
          >
            {filters.map((name) => (
              <button
                key={name}
                className="chip"
                aria-pressed={filter === name}
                onClick={() => setFilter(name)}
              >
                {name}
              </button>
            ))}
          </div>
          <div className="pair my-5">
            <input
              type="search"
              value={query}
              placeholder="Search by trip name, start or destination"
              aria-label="Search by starting place or destination"
              onChange={(e) => search(e.target.value)}
            />
            <select
              aria-label="Sort by date"
              onChange={(e) => sort(+e.target.value)}
            >
              <option value="1">Earliest trip first</option>
              <option value="-1">Latest trip first</option>
            </select>
          </div>
          {!results?.length && (
            <div className="panel">
              {list.length ? (
                <div className="row">
                  <p role="status">
                    No matching trips. Try a different search or date filter.
                  </p>
                  <button
                    className="text"
                    onClick={() => {
                      search("");
                      setFilter("All");
                    }}
                  >
                    Clear filters
                  </button>
                </div>
              ) : (
                "No trips saved yet. Plan your first trip to get started."
              )}
            </div>
          )}
          <div className="grid md:grid-cols-2 lg:grid-cols-3 gap-6">
            {results?.map(({ trip: t, status, last }) => (
              <article className="panel flex min-w-0 flex-col gap-4" key={t.id}>
                <div className="relative">
                  <img
                    className="w-full h-44 object-cover rounded-xl"
                    src={photo(t.p.destination)}
                    alt=""
                  />
                  <span className="absolute left-3 top-3 bg-white rounded-full px-3 py-1 text-sm font-semibold">
                    {status}
                  </span>
                </div>
                <div>
                  <h3 className="mb-2">{t.plan.title}</h3>
                  <p>
                    {t.p.origin && t.p.origin + " → "}
                    {t.p.destination}
                  </p>
                  <p className="text-sm">
                    {dates.formatRange(new Date(t.p.date), new Date(last))} ·{" "}
                    {t.p.people} {t.p.people === 1 ? "traveler" : "travelers"}
                  </p>
                </div>
                <div className="mt-auto">
                  <span className="block text-sm text-slate-600">
                    Estimated total
                  </span>
                  <strong className="text-xl">
                    {money(tripTotal(t), t.p.currency)}
                  </strong>
                  <span className="ml-2 text-sm text-slate-600">
                    of {money(t.p.budget, t.p.currency)}
                  </span>
                </div>
                <div className="row border-t border-slate-200 pt-3">
                  <Link
                    className="text"
                    href="/itinerary/"
                    onClick={() => {
                      sessionStorage.removeItem("returnTo");
                      sessionStorage.current = JSON.stringify(t);
                    }}
                  >
                    Open trip
                  </Link>
                  <button onClick={() => pick({ trip: t, remove: false })}>
                    Rename
                  </button>
                  <button
                    className="danger"
                    onClick={() => pick({ trip: t, remove: true })}
                  >
                    Delete
                  </button>
                </div>
              </article>
            ))}
          </div>
        </>
      ) : (
        !error && <div className="skeleton" />
      )}
      <p role="alert">{error}</p>
      <Dialog.Root open={!!edit} onOpenChange={() => pick(undefined)}>
        {edit && (
          <Dialog.Portal>
            <Dialog.Overlay className="fixed inset-0 bg-black/40 z-10" />
            <Dialog.Content className="panel modal">
              <Dialog.Title>
                {edit.remove ? "Delete trip?" : "Rename trip"}
              </Dialog.Title>
              <Dialog.Description className="my-4">
                {edit.trip.plan.title}
              </Dialog.Description>
              <form
                onSubmit={async (e) => {
                  e.preventDefault();
                  const name = String(
                    new FormData(e.currentTarget).get("title"),
                  ).trim();
                  if (!name && !edit.remove) return;
                  wait(true);
                  try {
                    set(
                      await saved(
                        edit.remove ? "DELETE" : "PATCH",
                        edit.trip.id,
                        edit.remove ? undefined : name,
                      ),
                    );
                    if (
                      JSON.parse(sessionStorage.current || "null")?.id ===
                      edit.trip.id
                    )
                      sessionStorage.removeItem("current");
                    msg("");
                  } catch {
                    msg("Could not update. Please retry.");
                  } finally {
                    wait(false);
                    pick(undefined);
                  }
                }}
              >
                {!edit.remove && (
                  <input
                    aria-label="Trip name"
                    name="title"
                    defaultValue={edit.trip.plan.title}
                    maxLength={160}
                    required
                  />
                )}
                <div className="row mt-5">
                  <Dialog.Close type="button">Cancel</Dialog.Close>
                  <button disabled={busy} className="primary">
                    {edit.remove ? "Confirm delete" : "Save name"}
                  </button>
                </div>
              </form>
            </Dialog.Content>
          </Dialog.Portal>
        )}
      </Dialog.Root>
    </main>
  );
}

"use client";
import { useState, useEffect } from "react";
import Link from "next/link";
import * as Dialog from "@radix-ui/react-dialog";
import { account, cloud, saved } from "@/lib/client";
import { money, total, type Trip } from "@/lib/travel";
import { photo } from "@/lib/demo";
export default function Trips() {
  const [list, set] = useState<Trip[]>(),
    [guest, sign] = useState(false),
    [query, search] = useState(""),
    [order, sort] = useState(1),
    [error, msg] = useState(""),
    [edit, pick] = useState<{ trip: Trip; remove: boolean }>(),
    [busy, wait] = useState(false);
  useEffect(() => {
    account()
      .then(async (ok) => (ok ? set(await saved()) : sign(true)))
      .catch(() => msg("Unable to load trips. Refresh to retry."));
  }, []);
  const results = list
    ?.filter((t) =>
      [t.p.origin, t.p.destination, t.plan.title]
        .join(" ")
        .toLowerCase()
        .includes(query.toLowerCase().trim()),
    )
    .sort((a, b) => order * a.p.date.localeCompare(b.p.date));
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
          {!cloud && <p>Demo profile · Saved in this browser only</p>}
          <div className="pair my-5">
            <input
              placeholder="Search by starting place or destination"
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
              {list.length
                ? "No matching trips. Try another destination."
                : "No trips saved yet. Plan your first trip to get started."}
            </div>
          )}
          <div className="grid md:grid-cols-2 lg:grid-cols-3 gap-6">
            {results?.map((t) => (
              <article className="panel space-y-4" key={t.id}>
                <img
                  className="w-full h-44 object-cover rounded-xl"
                  src={photo(t.p.destination)}
                  alt=""
                />
                <h3>{t.plan.title}</h3>
                <p>
                  {t.p.origin && t.p.origin + " → "}
                  {t.p.destination} · {t.p.date} ·{" "}
                  {money(total(t.plan.days), t.p.currency)}
                </p>
                <div className="row">
                  <Link
                    className="text"
                    href="/itinerary/"
                    onClick={() => (sessionStorage.current = JSON.stringify(t))}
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
                    maxLength={100}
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

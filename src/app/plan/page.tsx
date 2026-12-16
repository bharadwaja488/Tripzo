"use client";
import { useForm, useWatch } from "react-hook-form";
import { useEffect, useState, useRef } from "react";
import {
  Compass,
  Heart,
  MapPin,
  Route,
  Sparkles,
  User,
  Users,
  UsersRound,
} from "lucide-react";
import Destination, { useDirectory } from "@/components/Destination";
import { canonical, guide, resolvePlace } from "@/lib/india";
import { covers, cities, photo, demo } from "@/lib/demo";
import {
  today,
  preferences,
  type Pref,
  interests,
  rates,
  money,
  groupFare,
  destinationBudget,
} from "@/lib/travel";
import { api } from "@/lib/client";
import { useRouter } from "next/navigation";
import styles from "./plan.module.css";
export default function Planner() {
  const router = useRouter();
  const {
    register,
    control,
    reset,
    setValue,
    handleSubmit,
    formState: { isSubmitting },
  } = useForm<Pref>({
    defaultValues: {
      origin: "",
      destination: "",
      days: 3,
      people: 2,
      group: "Couple",
      budget: 20000,
      currency: "INR",
      interests: ["Nature", "Food"],
      pace: "Balanced",
    },
  });
  const [ready, setReady] = useState<boolean | null>(null);
  const [ai, setAI] = useState(false);
  const [offerDemo, setOfferDemo] = useState(false);
  const directory = useDirectory();
  const [startRegion, setStartRegion] = useState("");
  const [region, setRegion] = useState("");
  const [error, msg] = useState(""),
    request = useRef<AbortController | null>(null);
  useEffect(() => {
    const status = new AbortController();
    api(
      "health",
      undefined,
      "GET",
      AbortSignal.any([status.signal, AbortSignal.timeout(6000)]),
    )
      .then((data) => {
        if (!status.signal.aborted) {
          setReady(Boolean(data.gemini));
          setAI(Boolean(data.gemini));
        }
      })
      .catch(() => {
        if (!status.signal.aborted) setReady(false);
      });
    const city = new URLSearchParams(location.search).get("city");
    if (city && (cities.includes(city) || guide(city)))
      setValue("destination", city);
    return () => {
      status.abort();
      request.current?.abort();
    };
  }, [setValue]);
  const p = useWatch({ control }) as Pref;
  const fares = groupFare(p);
  const remaining = destinationBudget(p);
  async function submit(input: Pref, useAI: boolean) {
    if (request.current || ready === null) return;
    msg("");
    setOfferDemo(false);
    input.origin = input.origin?.trim() || undefined;
    if (groupFare(input) > 0 && destinationBudget(input) <= 0)
      return msg(
        "Reduce the round-trip fare or increase the total budget to cover your stay.",
      );
    if (!preferences.safeParse(input).success || input.date < today())
      return msg(
        "Check both places, dates and budget. Select at least one interest.",
      );
    const origin = resolvePlace(input.origin || "", startRegion);
    const destination = resolvePlace(input.destination, region);
    if (!destination || (input.origin?.trim() && !origin))
      return msg(
        "Choose a place in the selected state or switch its filter to All India. For a PIN, select a locality.",
      );
    if (origin.length > 120 || destination.length > 120)
      return msg("Please shorten the place name.");
    if (origin && origin.toLowerCase() === destination.toLowerCase())
      return msg("Choose a different destination from your starting place.");
    input.origin = origin || undefined;
    input.destination = destination;
    request.current = new AbortController();
    try {
      const trip = useAI
        ? await api(
            "trips/generate",
            { p: input },
            "POST",
            AbortSignal.any([
              request.current.signal,
              AbortSignal.timeout(60000),
            ]),
          )
        : demo(input);
      if (request.current.signal.aborted) return;
      sessionStorage.removeItem("returnTo");
      sessionStorage.setItem("current", JSON.stringify(trip));
      router.push("/itinerary/");
    } catch (e) {
      setOfferDemo(useAI && !request.current?.signal.aborted);
      msg(
        request.current?.signal.aborted
          ? "Generation cancelled. Your preferences are still here."
          : e instanceof DOMException && e.name === "TimeoutError"
            ? "The planner took too long. Please try again."
            : e instanceof TypeError || e instanceof SyntaxError
              ? "Could not reach the planner. Check your connection and try again."
              : e instanceof Error
                ? e.message
                : "Could not generate. Please retry.",
      );
    } finally {
      request.current = null;
    }
  }
  return (
    <main className={styles.stage}>
      <div className={`wrap row ${styles.heading}`}>
        <h1>Plan your trip</h1>
        <button
          disabled={isSubmitting}
          onClick={() => {
            setStartRegion("");
            setRegion("");
            reset({
              origin: "Ongole, Andhra Pradesh",
              destination: "Jaipur",
              days: 3,
              people: 2,
              group: "Couple",
              date: new Date(Date.now() + 864000000).toISOString().slice(0, 10),
              budget: 20000,
              farePerPerson: 1500,
              currency: "INR",
              pace: "Balanced",
              interests: ["Culture", "Food"],
            });
            msg("");
          }}
        >
          <Route size={18} aria-hidden /> Try an example
        </button>
      </div>
      <div className="wrap columns">
        <form
          className={`panel planner space-y-5 ${styles.form}`}
          onSubmit={(event) => {
            const button = (event.nativeEvent as SubmitEvent).submitter;
            const useAI = ai && button?.getAttribute("value") !== "demo";
            return handleSubmit((input) => submit(input, useAI))(event);
          }}
        >
          <Destination
            field="origin"
            directory={directory}
            state={startRegion}
            setState={setStartRegion}
            value={p.origin || ""}
            change={(s) => {
              setValue("origin", s);
              msg("");
            }}
          />
          <Destination
            field="destination"
            directory={directory}
            state={region}
            setState={setRegion}
            value={p.destination}
            change={(s) => {
              setValue("destination", s);
              msg("");
            }}
          />
          <p className="text-sm">
            Search by city, town, village or PIN. If a place is missing, type
            its name and state.
          </p>
          <div className="pair">
            <label>
              Start date
              <input required type="date" min={today()} {...register("date")} />
            </label>
            <label>
              Days
              <select {...register("days", { valueAsNumber: true })}>
                {[1, 2, 3, 4, 5, 6, 7].map((n) => (
                  <option key={n}>{n}</option>
                ))}
              </select>
            </label>
          </div>
          <div className="pair budget-pair">
            <div>
              <label htmlFor="group-budget">Group budget</label>
              <div className="flex gap-1">
                <select
                  className="shrink-0"
                  style={{ width: 84 }}
                  aria-label="Currency"
                  {...register("currency")}
                >
                  {Object.keys(rates).map((c) => (
                    <option key={c}>{c}</option>
                  ))}
                </select>
                <input
                  type="number"
                  id="group-budget"
                  required
                  min="1"
                  max={100000000}
                  {...register("budget", { valueAsNumber: true })}
                />
              </div>
            </div>
            <label>
              Travelers
              <input
                required
                type="number"
                min={p.group === "Solo" ? 1 : 2}
                max={p.group === "Solo" ? 1 : p.group === "Couple" ? 2 : 20}
                {...register("people", { valueAsNumber: true })}
              />
            </label>
          </div>
          <div>
            <label>
              Round-trip fare per person ({p.currency})
              <input
                type="number"
                min="0"
                step="1"
                max={100000000}
                placeholder="Optional"
                aria-describedby="fare-summary"
                {...register("farePerPerson", {
                  setValueAs: (value) =>
                    value === "" || value == null ? undefined : Number(value),
                })}
              />
            </label>
            <p id="fare-summary" aria-live="polite" className="mt-2 text-sm">
              {fares > 0 && Number.isFinite(remaining) ? (
                remaining > 0 ? (
                  <>
                    <strong className="text-teal-800">
                      {money(remaining, p.currency)} left for your stay
                    </strong>{" "}
                    after {money(fares, p.currency)} in group fares.
                  </>
                ) : (
                  <strong className="text-red-700">
                    Fares use your entire budget or more. Adjust the fare or
                    budget.
                  </strong>
                )
              ) : (
                "Enter your estimate for both directions. Leave blank to budget only for your stay."
              )}
            </p>
          </div>
          <fieldset>
            <legend>Travel type</legend>
            {(["Solo", "Couple", "Family", "Friends"] as const).map((g, i) => {
              const Icon = [User, Heart, UsersRound, Users][i];
              return (
                <button
                  key={g}
                  className="chip"
                  type="button"
                  aria-pressed={g === p.group}
                  onClick={() => {
                    setValue("group", g);
                    setValue("people", [1, 2, 4, 3][i]);
                  }}
                >
                  <Icon size={17} />
                  {g}
                </button>
              );
            })}
          </fieldset>
          <fieldset>
            <legend>Interests</legend>
            {interests.map((g) => (
              <button
                key={g}
                className="chip"
                type="button"
                aria-pressed={p.interests.includes(g)}
                onClick={() =>
                  setValue(
                    "interests",
                    p.interests.includes(g)
                      ? p.interests.filter((x) => x !== g)
                      : [...p.interests, g],
                  )
                }
              >
                {g}
              </button>
            ))}
          </fieldset>
          <fieldset>
            <legend>Travel pace</legend>
            {(["Relaxed", "Balanced", "Busy"] as const).map((g) => (
              <button
                key={g}
                className="chip"
                type="button"
                aria-pressed={p.pace === g}
                onClick={() => setValue("pace", g)}
              >
                {g}
              </button>
            ))}
          </fieldset>
          <fieldset disabled={isSubmitting}>
            <legend>Planning mode</legend>
            <button
              type="button"
              className="chip"
              aria-pressed={ai}
              disabled={!ready}
              onClick={() => {
                setAI(true);
                msg("");
              }}
            >
              <Sparkles size={16} /> Gemini AI
            </button>
            <button
              type="button"
              className="chip"
              disabled={ready === null}
              aria-pressed={!ai && ready !== null}
              onClick={() => {
                setAI(false);
                msg("");
              }}
            >
              Demo
            </button>
            <p className="mt-2 text-sm">
              {ready === null
                ? "Checking Gemini availability…"
                : ai
                  ? "Your trip preferences will be sent to Google Gemini. Review places and costs before travelling."
                  : ready
                    ? "Use sample data without sending your preferences to Gemini."
                    : "Gemini is unavailable. Demo uses sample data and estimated costs."}
            </p>
          </fieldset>
          {error && <p role="alert">{error}</p>}
          <button
            className="primary w-full"
            disabled={isSubmitting || ready === null}
          >
            <Sparkles size={19} />
            {isSubmitting
              ? "Building your itinerary…"
              : "Generate My Itinerary"}
          </button>
          {error && ai && offerDemo && !isSubmitting && (
            <div className="rounded-xl border border-teal-200 bg-teal-50 p-4">
              <p className="text-sm">
                Keep these details and use sample stops and costs. No new Gemini
                request is needed.
              </p>
              <button className="text mt-2 min-h-10" type="submit" value="demo">
                Generate a demo itinerary
              </button>
            </div>
          )}
          {isSubmitting && (
            <button type="button" onClick={() => request.current?.abort()}>
              Cancel
            </button>
          )}
        </form>
        <aside className={styles.preview} aria-label="Trip preview">
          <div className="banner">
            <img src={photo(p.destination)} alt="" />
            {p.destination && !covers.includes(p.destination) && (
              <span className="absolute top-4 left-4 bg-slate-900/70 rounded-lg px-3 py-1 text-sm">
                Illustrative cover · Udaipur
              </span>
            )}
            <h2>
              <MapPin className="inline" /> {p.destination || "Explore India"}
            </h2>
          </div>
          <div className={styles.mode}>
            <h3>
              {ai ? (
                <Sparkles size={22} aria-hidden />
              ) : (
                <Compass size={22} aria-hidden />
              )}
              {ai ? "AI planning" : "Demo planner"}
            </h3>
            <p>
              {ai
                ? "Gemini will use your preferences to generate a plan."
                : !p.destination
                  ? "Search across all 28 states and 8 union territories. Try Hyderabad, Vizag or a six-digit PIN code."
                  : guide(canonical(p.destination)) ||
                      cities.includes(p.destination)
                    ? "Sample sightseeing stops with flexible local searches for extra days. All costs are estimates."
                    : "Flexible plan with activity ideas, local map searches and estimated costs. No verified venues."}
            </p>
          </div>
        </aside>
      </div>
    </main>
  );
}

import { money, total, tripTotal, type Trip } from "@/lib/travel";
import { cities } from "@/lib/demo";

export function mapSearch(place: string, destination: string) {
  const country = cities.includes(destination) ? "" : ", India";
  return (
    "https://www.google.com/maps/search/?api=1&query=" +
    encodeURIComponent(place + ", " + destination + country)
  );
}

export function dayDate(start: string, index: number) {
  const date = new Date(start + "T12:00:00");
  date.setDate(date.getDate() + index);
  return date;
}

export default function PrintItinerary({
  trip,
  items,
}: {
  trip: Trip;
  items: [string, number][];
}) {
  const { p, plan } = trip;
  const fmt = (n: number) => money(n, p.currency);
  const sum = tripTotal(trip);
  const balance = p.budget - sum;
  const dates = new Intl.DateTimeFormat("en-IN", {
    year: "numeric",
    month: "short",
    day: "numeric",
  });

  return (
    <article className="trip-sheet" aria-label="Printable itinerary">
      <section>
        <div className="row">
          <strong className="sheet-brand">Tripzo</strong>
          <span>
            {trip.demo ? "Demo itinerary" : "Gemini itinerary"} · {p.currency}
          </span>
        </div>
        <h1>{plan.title}</h1>
        <b>
          {p.origin && p.origin + " → "}
          {p.destination}
        </b>
        <p>
          {dates.formatRange(dayDate(p.date, 0), dayDate(p.date, p.days - 1))} ·{" "}
          {p.people} traveler{p.people > 1 ? "s" : ""} · {p.pace} ·{" "}
          {p.interests.join(", ")}
        </p>
        <dl className="sheet-summary">
          <div>
            <dt>Estimated total</dt>
            <dd>{fmt(sum)}</dd>
          </div>
          <div>
            <dt>Group budget</dt>
            <dd>{fmt(p.budget)}</dd>
          </div>
          <div>
            <dt>{balance < 0 ? "Over budget" : "Remaining"}</dt>
            <dd>{fmt(Math.abs(balance))}</dd>
          </div>
        </dl>
        <dl className="sheet-costs">
          {items.map(([label, value]) => (
            <div className="row" key={label}>
              <dt>{label === "Transport" ? "Local transport" : label}</dt>
              <dd>{fmt(value)}</dd>
            </div>
          ))}
        </dl>
        <p className="sheet-note">
          {p.people > 1 && <>About {fmt(sum / p.people)} per traveler. </>}
          {p.farePerPerson
            ? "Round-trip fares are included once in the total and excluded from daily estimates."
            : "Travel to and from the destination is excluded."}{" "}
          Confirm prices and opening hours before traveling.
        </p>
      </section>
      {plan.days.map((day, index) => (
        <section key={index}>
          <div className="row sheet-day">
            <h2>
              Day {index + 1} · {dates.format(dayDate(p.date, index))}
            </h2>
            <strong>{fmt(total([day]))}</strong>
          </div>
          {day.stops.map((stop) => (
            <div className="sheet-stop" key={stop.period}>
              <b>{stop.period}</b>
              <div>
                <a href={mapSearch(stop.name, p.destination)}>{stop.name}</a>
                <p>{stop.detail}</p>
              </div>
              <span>{fmt(stop.cost)}</span>
            </div>
          ))}
          <div className="sheet-stop">
            <b>Food</b>
            <div>
              <a href={mapSearch(day.restaurant, p.destination)}>
                {day.restaurant}
              </a>
              <p>Daily food allowance for the group</p>
            </div>
            <span>{fmt(day.Food)}</span>
          </div>
          <p className="sheet-note">
            Stay {fmt(day.Accommodation)} · Local transport {fmt(day.Transport)}{" "}
            · Other {fmt(day.Miscellaneous)}
          </p>
          <p>
            <b>Tip</b> · {day.tip}
          </p>
        </section>
      ))}
    </article>
  );
}

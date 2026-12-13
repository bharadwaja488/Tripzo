import data from "./india.json";
import states from "./states.json";
export const guides: Record<string, { state: number; spots: string[] }> = data;
const aliases: Record<string, string> = {
  bangalore: "Bengaluru",
  mysore: "Mysuru",
  bombay: "Mumbai",
  madras: "Chennai",
  calcutta: "Kolkata",
  vizag: "Visakhapatnam",
  vishakhapatnam: "Visakhapatnam",
  tirupathi: "Tirupati",
  pondicherry: "Puducherry",
  cochin: "Kochi",
  alleppey: "Alappuzha",
  trivandrum: "Thiruvananthapuram",
  "new delhi": "Delhi",
  gurgaon: "Gurugram",
  mangalore: "Mangaluru",
  aurangabad: "Chhatrapati Sambhajinagar",
  ootacamund: "Ooty",
  araku: "Araku Valley",
  banaras: "Varanasi",
  kashi: "Varanasi",
  allahabad: "Prayagraj",
  panjim: "Panaji",
  rajamahendravaram: "Rajahmundry",
  "sri vijaya puram": "Port Blair",
};
export function canonical(value: string) {
  const key = value.trim().toLowerCase();
  return Object.hasOwn(aliases, key)
    ? aliases[key]
    : Object.keys(guides).find(
        (c) =>
          key === c.toLowerCase() ||
          key === (c + ", " + states[guides[c].state]).toLowerCase(),
      ) || value.trim();
}
export function guide(name: string) {
  return Object.hasOwn(guides, name) ? guides[name] : undefined;
}
export function suggestions(query: string, state: string, rows: string[]) {
  const q = query.trim().toLowerCase(),
    city = canonical(q);
  const options = Object.keys(guides)
    .filter(
      (c) =>
        (!state || states[guides[c].state] === state) &&
        (c === city || c.toLowerCase().startsWith(q)),
    )
    .map((name) => ({ name, region: states[guides[name].state], value: name }));
  if (q.length < 2) return options.sort((a, b) => a.name.localeCompare(b.name));
  const result = options.slice(0, 10);
  const exact: typeof options = [];
  const pin = /^\d+$/.test(q);
  for (const row of rows) {
    if (
      pin
        ? !row.endsWith("|" + q) && !row.slice(-6).startsWith(q)
        : !row.toLowerCase().startsWith(q)
    )
      continue;
    const [name, district, code, postal] = row.split("|"),
      region = states[+code];
    if (!region || (state && region !== state)) continue;
    const place = [...new Set([name, district, region].filter(Boolean))].join(
      ", ",
    );
    const value = place + " " + postal;
    if (
      (pin || !options.some((x) => x.name === name && x.region === region)) &&
      value.length <= 120
    )
      (name.toLowerCase() === q ? exact : result).push({
        name,
        region: [district, region, postal].filter(Boolean).join(" · "),
        value,
      });
    if (result.length >= 25 && (pin || name.toLowerCase() > q)) break;
  }
  return [
    ...options.slice(0, 10),
    ...exact,
    ...result.slice(Math.min(options.length, 10)),
  ].slice(0, 25);
}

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
  const [first, state, extra] = key.split(",").map((s) => s.trim());
  if (state && !extra && Object.hasOwn(aliases, first)) {
    const target = aliases[first];
    if (states[guides[target].state].toLowerCase() === state) return target;
  }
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
export function resolvePlace(value: string, state: string) {
  const raw = value.trim();
  if (!/\p{L}/u.test(raw)) return "";
  const name = canonical(raw);
  const city = guide(name);
  if (!state || (city && states[city.state] === state)) return name;
  const region = raw
    .split(",")
    .at(-1)
    ?.trim()
    .replace(/\s+\d{6}$/, "");
  if (region?.toLowerCase() === state.toLowerCase()) return raw;
  if (city || states.some((s) => s.toLowerCase() === region?.toLowerCase()))
    return "";
  return raw + ", " + state;
}

// Keep the original order within each prefix so scrolling stays predictable.
export function indexDirectory(rows: string[]) {
  const names = new Map<string, string[]>();
  const pins = new Map<string, string[]>();
  function add(index: Map<string, string[]>, key: string, row: string) {
    const bucket = index.get(key);
    if (bucket) bucket.push(row);
    else index.set(key, [row]);
  }
  for (const row of rows) {
    add(names, row.slice(0, 2).toLowerCase(), row);
    add(pins, row.slice(-6, -4), row);
  }
  return (query: string, pin: boolean) =>
    query.length < 2 ? rows : (pin ? pins : names).get(query.slice(0, 2)) ?? [];
}

export function suggestions(
  query: string,
  state: string,
  lookup: ReturnType<typeof indexDirectory> | undefined,
  limit = 25,
) {
  const [q, ...parts] = query
    .toLowerCase()
    .split(",")
    .map((s) => s.trim());
  const regionQuery = parts.join(" ").replace(/\s/g, "");
  const matchesRegion = (text: string) =>
    !regionQuery || text.toLowerCase().replace(/\s/g, "").includes(regionQuery);
  const city = canonical(q);
  const options = Object.keys(guides)
    .filter((c) => {
      const region = states[guides[c].state];
      return (
        (!state || region === state) &&
        matchesRegion(region) &&
        (c === city ||
          c.toLowerCase().startsWith(q) ||
          Object.entries(aliases).some(
            ([alias, target]) => target === c && alias.startsWith(q),
          ))
      );
    })
    .sort(
      (a, b) => Number(b === city) - Number(a === city) || a.localeCompare(b),
    )
    .map((name) => ({ name, region: states[guides[name].state], value: name }));
  const exact: typeof options = [],
    other: typeof options = [];
  const pin = /^\d+$/.test(q);
  for (const row of lookup?.(q, pin) ?? []) {
    // An exact town name can occur after a full page of longer names.
    if (other.length >= limit && row[q.length] !== "|") continue;
    if (pin ? !row.slice(-6).startsWith(q) : !row.toLowerCase().startsWith(q))
      continue;
    const [name, district, code, postal] = row.split("|");
    const region = states[+code];
    if (
      !region ||
      (state && region !== state) ||
      !matchesRegion(district + region + postal)
    )
      continue;
    if (!pin && options.some((o) => o.name === name && o.region === region))
      continue;
    const value =
      [...new Set([name, district, region].filter(Boolean))].join(", ") +
      " " +
      postal;
    if (value.length > 120) continue;
    const group = name.toLowerCase() === q ? exact : other;
    group.push({
      name,
      region: [district, region, postal].filter(Boolean).join(" · "),
      value,
    });
    if (exact.length >= limit || ((pin || q.length < 2) && other.length >= limit))
      break;
  }
  return [
    ...options.filter((o) => o.name === city),
    ...exact,
    ...options.filter((o) => o.name !== city),
    ...other,
  ].slice(0, limit);
}

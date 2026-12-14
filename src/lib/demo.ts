import {
  type Pref,
  type Day,
  type Trip,
  interests,
  rates,
  total,
  destinationBudget,
} from "./travel";
import { guide } from "./india";
export const cities = [
  "Bali",
  "Jaipur",
  "Manali",
  "Goa",
  "Kyoto",
  "Paris",
  "Positano",
];
export const covers = [
  "Jaipur",
  "Goa",
  "Manali",
  "Udaipur",
  "Hyderabad",
  "Positano",
];
export const photo = (city: string) =>
  "/" + (covers.includes(city) ? city : "Udaipur") + ".webp";
const guides = [
  [
    "Campuhan Ridge Walk|Tegalalang Rice Terrace|Ubud Art Market|Ubud Palace|Saraswati Temple|Monkey Forest|Goa Gajah|Tirta Empul|Kanto Lampo Waterfall|Sanur Beach|Bajra Sandhi Monument|Sindhu Night Market|Seminyak Beach|Petitenget Temple|Double Six Beach|Uluwatu Temple|Padang Padang Beach|Jimbaran Bay|Tanah Lot|Batu Bolong Beach|Echo Beach",
    "Warung Biah Biah|Clear Cafe Ubud|Bebek Bengil|Warung Mak Beng|Made’s Warung|Menega Cafe|Crate Cafe",
    1.6,
  ],
  [
    "Amber Fort|Anokhi Museum|Jal Mahal|Hawa Mahal|City Palace|Johari Bazaar|Albert Hall Museum|Ram Niwas Garden|Bapu Bazaar|Jaigarh Fort|Nahargarh Fort|Padao|Birla Mandir|Jawahar Kala Kendra|Central Park|Jantar Mantar|Tripolia Bazaar|Govind Dev Ji Temple|Galtaji Temple|Sisodia Rani Garden|Masala Chowk",
    "1135 AD|Laxmi Misthan Bhandar|Niro’s|Padao|Tapri Central|Samrat Restaurant|Spice Court",
    1,
  ],
  [
    "Hadimba Temple|Museum of Himachal Culture|Mall Road|Manu Temple|Old Manali|Club House|Vashisht Temple|Jogini Falls|Beas River|Solang Valley|Anjani Mahadev Temple|Shanag|Naggar Castle|Roerich Art Gallery|Jana Waterfall|Van Vihar|Himalayan Nyingmapa Monastery|Tibetan Market|Nehru Kund|Kothi|Gulaba",
    "Johnson’s Cafe|Cafe 1947|Rose Garden Restaurant|The Lazy Dog|Naggar Castle Restaurant|Chopsticks|Drifters Cafe",
    1.15,
  ],
  [
    "Fort Aguada|Sinquerim Beach|Candolim Beach|Fontainhas|Goa State Museum|Miramar Beach|Basilica of Bom Jesus|Se Cathedral|Dona Paula|Chapora Fort|Vagator Beach|Anjuna Beach|Calangute Beach|Baga Beach|Tito’s Lane|Colva Beach|Goa Chitra Museum|Benaulim Beach|Cabo de Rama Fort|Agonda Beach|Palolem Beach",
    "Calamari Bathe & Binge|Viva Panjim|Ritz Classic Panjim|Thalassa|Britto’s|Martin’s Corner|Dropadi",
    1.3,
  ],
  [
    "Fushimi Inari|Tofuku-ji|Gion|Arashiyama Bamboo Grove|Tenryu-ji|Togetsukyo Bridge|Kiyomizu-dera|Sannenzaka|Yasaka Shrine|Nijo Castle|Nishiki Market|Pontocho|Kinkaku-ji|Ryoan-ji|Kitano Tenmangu|Ginkaku-ji|Philosopher’s Path|Nanzen-ji|Kyoto Imperial Palace|Kyoto Botanical Gardens|Kyoto Tower",
    "Gion Tanto|Shigetsu|Omen Kodaiji|Gogyo Kyoto|Okutan Kiyomizu|Omen Ginkakuji|Honke Owariya",
    3.5,
  ],
  [
    "Eiffel Tower|Rodin Museum|Seine riverbanks|Louvre|Tuileries Garden|Palais Royal|Sacré-Cœur|Place du Tertre|Rue des Abbesses|Notre-Dame|Sainte-Chapelle|Latin Quarter|Musée d’Orsay|Luxembourg Gardens|Saint-Germain-des-Prés|Arc de Triomphe|Champs-Élysées|Pont Alexandre III|Place des Vosges|Musée Carnavalet|Le Marais",
    "Café Constant|Café Marly|Bouillon Pigalle|Le Procope|Les Deux Magots|Ladurée Champs-Élysées|L’As du Fallafel",
    5,
  ],
  [
    "Spiaggia Grande|Santa Maria Assunta|Fornillo Beach|Nocelle|Path of the Gods|Montepertuso|Amalfi Cathedral|Paper Museum Amalfi|Atrani Beach|Villa Rufolo|Villa Cimbrone|Piazza Duomo Ravello|Praiano|Marina di Praia|San Gennaro Church|Capri Marina Grande|Gardens of Augustus|Piazzetta di Capri|Sorrento Cathedral|Villa Comunale Sorrento|Piazza Tasso",
    "Chez Black|La Tagliata|Da Gemma|Cumpa Cosimo|Kasai|Da Paolino|O’Parrucchiano",
    6,
  ],
] as const;
const focus = [
  "Explore the longer walking route",
  "Pause at a scenic spot",
  "Try a regional snack nearby",
  "Look for local architecture",
  "Browse nearby craft stalls",
  "Take a slow photo walk",
  "Make time for quiet reflection",
];
export function sample(p: Pref, i: number, variant = 0): Day {
  const j = (i + variant) % 7;
  const local = guide(p.destination)?.spots || [];
  const searches = [
    "Local landmarks",
    "Regional restaurants",
    "Public parks",
    "Heritage sites",
    "Handicraft shops",
    "Tea shops",
    "Nature trails",
    "Local museums",
    "Street food",
    "Places of worship",
    "Local markets",
    "Sunset viewpoints",
    "Gardens",
    "Art galleries",
    "Cafés",
    "Walking tours",
    "Craft centres",
    "Photography spots",
    "Breakfast spots",
    "Cultural centres",
    "Local sweets",
  ];
  const meals = [
    "Local thali restaurants",
    "Vegetarian restaurants",
    "Regional cuisine",
    "Family restaurants",
    "Local eateries",
    "Traditional restaurants",
    "Cafés",
  ];
  const index = cities.indexOf(p.destination);
  const flexible = index < 0 && 3 * j >= local.length;
  const [locations, food, factor] = guides[index] ?? [
    local.join("|"),
    meals.join("|"),
    1,
  ];

  const scale = factor / rates[p.currency],
    price = (x: number) => Math.round(x * scale * p.people);

  const stops = (["Morning", "Afternoon", "Evening"] as const).map(
    (period, k) => ({
      period,
      name: flexible ? searches[3 * j + k] : locations.split("|")[3 * j + k],
      detail:
        (flexible ? "Use the map search to pick a nearby option. " : "") +
        focus[interests.indexOf(p.interests[(k + i) % p.interests.length])] +
        ". Allow " +
        {
          Relaxed: "60–90 minutes with a break",
          Balanced: "about two hours",
          Busy: "two hours plus a nearby detour",
        }[p.pace] +
        ".",
      cost: price([250, 150, 50][k] + j * 10),
    }),
  );
  return {
    stops,
    restaurant: food.split("|")[j],
    Food: price(800),
    Accommodation:
      i === p.days - 1 ? 0 : Math.round(2200 * scale * Math.ceil(p.people / 2)),
    Transport: price(p.pace === "Busy" ? 650 : 440),
    Miscellaneous: price(200),
    tip: [
      "Download an offline map before heading out.",
      "Check weekly closures before setting out.",
      "Keep small change for local transport.",
      "Check weather and return transport before leaving.",
    ][i % 4],
  };
}
export function demo(p: Pref): Trip {
  const days = Array.from({ length: p.days }, (_, i) => sample(p, i));
  const optimized = total(days) > destinationBudget(p);
  return {
    p,
    demo: true,
    optimized,
    plan: {
      destination: p.destination,
      currency: p.currency,
      title: p.destination + " getaway",
      duration: p.days,
      days: optimized ? days.map(economize) : days,
    },
  };
}
export function economize(d: Day): Day {
  return {
    ...d,
    Accommodation: Math.round(d.Accommodation * 0.65),
    Transport: Math.round(d.Transport * 0.55),
    Food: Math.round(d.Food * 0.7),
    tip:
      "Choose a guesthouse, use shared transport and try local lunch specials. " +
      d.tip,
  };
}

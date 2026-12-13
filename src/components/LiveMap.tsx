import { useEffect, useRef, useState } from "react";
import maplibre from "maplibre-gl";
import "maplibre-gl/dist/maplibre-gl.css";
import { api } from "@/lib/client";
export default function LiveMap({
  city,
  spots,
  selected,
  mark,
}: {
  city: string;
  spots: string[];
  selected: number;
  mark: (i: number) => void;
}) {
  const div = useRef<HTMLDivElement>(null),
    pins = useRef<(maplibre.Marker | null)[]>([]),
    map = useRef<maplibre.Map | null>(null),
    [status, set] = useState("Looking up stops…");
  const query = JSON.stringify({ city, spots });
  useEffect(() => {
    const controller = new AbortController();
    api("places", JSON.parse(query), "POST", controller.signal)
      .then((points: ([number, number] | null)[]) => {
        if (controller.signal.aborted) return;
        const center = points.shift() || points.find(Boolean);
        if (!center) throw Error();
        const m = (map.current = new maplibre.Map({
          container: div.current!,
          center,
          zoom: 11,
          style: {
            version: 8,
            sources: {
              osm: {
                type: "raster",
                tiles: ["https://tile.openstreetmap.org/{z}/{x}/{y}.png"],
                tileSize: 256,
                attribution:
                  '© <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors',
              },
            },
            layers: [{ id: "base", type: "raster", source: "osm" }],
          },
        }));
        m.addControl(new maplibre.NavigationControl());
        m.on("error", () => set("Map unavailable. Use the links below."));
        const bounds = new maplibre.LngLatBounds();
        pins.current = points.map((pos, i) => {
          if (!pos) return null;
          bounds.extend(pos);
          const el = document.createElement("button");
          el.className = "pin";
          el.textContent = String(i + 1);
          el.onclick = () => mark(i);
          return new maplibre.Marker({ element: el }).setLngLat(pos).addTo(m);
        });
        if (!bounds.isEmpty())
          m.fitBounds(bounds, { padding: 40, maxZoom: 15 });
        set(
          points.filter(Boolean).length +
            " matches from Google Maps. Confirm the location.",
        );
      })
      .catch(() => {
        if (!controller.signal.aborted) set("Location lookup unavailable.");
      });
    return () => {
      controller.abort();
      map.current?.remove();
    };
  }, [query, mark]);
  useEffect(() => {
    const pin = pins.current[selected];
    if (pin) map.current?.easeTo({ center: pin.getLngLat() });
  }, [selected]);
  return (
    <>
      <div className="h-60 mt-4" ref={div} />
      <small>{status}</small>
    </>
  );
}

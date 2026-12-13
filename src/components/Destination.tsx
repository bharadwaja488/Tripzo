import { useEffect, useState } from "react";
import { MapPin, Search, X } from "lucide-react";
import states from "@/lib/states.json";
import { suggestions } from "@/lib/india";
export default function Destination({
  value,
  state,
  setState,
  change,
}: {
  value: string;
  state: string;
  setState: (s: string) => void;
  change: (s: string) => void;
}) {
  const [open, show] = useState(false),
    [rows, load] = useState<string[]>([]),
    [failed, fail] = useState(false),
    [options, list] = useState<ReturnType<typeof suggestions>>([]),
    [index, highlight] = useState(-1);
  useEffect(() => {
    const controller = new AbortController();
    fetch("/india.bin", { signal: controller.signal })
      .then(async (r) => {
        if (!r.ok || !r.body) throw Error();
        const stream = r.body.pipeThrough(new DecompressionStream("gzip"));
        load((await new Response(stream).text()).trim().split("\n"));
      })
      .catch(() => {
        if (!controller.signal.aborted) fail(true);
      });
    return () => controller.abort();
  }, []);
  useEffect(() => {
    if (!open) return;
    const id = setTimeout(() => {
      list(suggestions(value, state, rows));
      highlight(-1);
    }, 100);
    return () => clearTimeout(id);
  }, [open, value, state, rows]);
  function choose(s: string) {
    change(s);
    show(false);
    highlight(-1);
  }
  return (
    <div
      className="finder"
      onBlur={(e) => {
        if (!e.currentTarget.contains(e.relatedTarget)) show(false);
      }}
    >
      <label>
        State or union territory
        <select
          value={state}
          onChange={(e) => {
            setState(e.target.value);
            change("");
            show(true);
            document.getElementById("place")?.focus();
          }}
        >
          <option value="">All India</option>
          {states.map((s) => (
            <option key={s}>{s}</option>
          ))}
        </select>
      </label>
      <label htmlFor="place" className="mt-4">
        Destination
      </label>
      <div className="relative">
        <Search size={18} className="absolute left-3 top-5 text-teal-700" />
        <input
          id="place"
          role="combobox"
          aria-expanded={open}
          aria-controls="suggest"
          aria-autocomplete="list"
          aria-activedescendant={index >= 0 ? "place-" + index : undefined}
          value={value}
          required
          minLength={2}
          maxLength={120}
          autoComplete="off"
          placeholder="City, village or PIN code"
          onFocus={() => show(true)}
          onChange={(e) => {
            change(e.target.value);
            show(true);
            highlight(-1);
          }}
          onKeyDown={(e) => {
            if (e.key === "Escape") {
              show(false);
              return;
            }
            if (e.key === "Enter" && open) {
              e.preventDefault();
              if (options[index]) choose(options[index].value);
              else if (/^\d+$/.test(value) && options[0])
                choose(options[0].value);
              else show(false);
              return;
            }
            if (["ArrowDown", "ArrowUp"].includes(e.key)) {
              e.preventDefault();
              show(true);
              const next = Math.max(
                0,
                Math.min(
                  options.length - 1,
                  index + (e.key === "ArrowDown" ? 1 : -1),
                ),
              );
              highlight(next);
              document
                .getElementById("place-" + next)
                ?.scrollIntoView({ block: "nearest" });
            }
          }}
        />
        {value && (
          <button
            type="button"
            aria-label="Clear destination"
            className="absolute right-3 top-5"
            onClick={() => {
              change("");
              document.getElementById("place")?.focus();
            }}
          >
            <X size={18} />
          </button>
        )}
        {open && (
          <div
            id="suggest"
            role="listbox"
            aria-label="Destinations"
            className="suggest"
          >
            {options.map((o, i) => (
              <button
                key={o.value}
                type="button"
                role="option"
                id={"place-" + i}
                aria-selected={index === i}
                onMouseDown={(e) => e.preventDefault()}
                onClick={() => choose(o.value)}
              >
                <MapPin size={17} />
                <span>
                  {o.name}
                  <small>{o.region}</small>
                </span>
              </button>
            ))}
            {!options.length && (
              <p className="p-3">
                {failed
                  ? "Directory unavailable. Type the place name to continue."
                  : !rows.length
                    ? "Loading localities…"
                    : "No match. Enter the place and state to make a flexible plan."}
              </p>
            )}
          </div>
        )}
      </div>
      <p className="mt-2 text-sm">
        Choose a suggestion or enter any place in India. Include the state for
        smaller towns and villages.
      </p>
    </div>
  );
}

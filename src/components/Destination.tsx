import { useEffect, useMemo, useState } from "react";
import { ChevronDown, MapPin, Search, X } from "lucide-react";
import states from "@/lib/states.json";
import { indexDirectory, suggestions } from "@/lib/india";
export function useDirectory() {
  const [lookup, load] = useState<ReturnType<typeof indexDirectory>>();
  const [failed, fail] = useState(false);
  useEffect(() => {
    const controller = new AbortController();
    fetch("/india.bin", { signal: controller.signal })
      .then(async (r) => {
        if (!r.ok || !r.body) throw Error();
        const stream = r.body.pipeThrough(new DecompressionStream("gzip"));
        const rows = (await new Response(stream).text()).trim().split("\n");
        if (!controller.signal.aborted) {
          const index = indexDirectory(rows);
          load(() => index);
        }
      })
      .catch(() => {
        if (!controller.signal.aborted) fail(true);
      });
    return () => controller.abort();
  }, []);
  return { lookup, failed };
}

export default function Destination({
  field,
  directory,
  value,
  state,
  setState,
  change,
}: {
  field: "origin" | "destination";
  directory: ReturnType<typeof useDirectory>;
  value: string;
  state: string;
  setState: (s: string) => void;
  change: (s: string) => void;
}) {
  const [open, show] = useState(false),
    [limit, expand] = useState(25),
    [index, highlight] = useState(-1);
  const { lookup, failed } = directory;
  const label = field === "origin" ? "Starting from" : "Destination";
  const [place, ...details] = value.split(", ");
  const options = useMemo(
    () => (open ? suggestions(value, state, lookup, limit) : []),
    [open, value, state, lookup, limit],
  );
  function choose(s: string) {
    change(s);
    show(false);
    highlight(-1);
  }
  return (
    <div
      className="finder"
      onBlur={(e) => {
        if (!e.currentTarget.contains(e.relatedTarget)) {
          show(false);
          highlight(-1);
        }
      }}
    >
      <div className="row">
        <label htmlFor={field}>{label}</label>
        <div className="area-filter">
          <span aria-hidden>{state || "All India"}</span>
          <ChevronDown size={16} aria-hidden />
          <select
            aria-label={label + " state or union territory"}
            value={state}
            onChange={(e) => {
              setState(e.target.value);
              highlight(-1);
              expand(25);
              change("");
              show(true);
              document.getElementById(field)?.focus();
            }}
          >
            <option value="">All India</option>
            {states.map((s) => (
              <option key={s}>{s}</option>
            ))}
          </select>
        </div>
      </div>
      <div className="place-entry">
        {value && !open ? <MapPin size={18} /> : <Search size={18} />}
        <input
          id={field}
          role="combobox"
          aria-expanded={open}
          aria-controls={field + "-results"}
          aria-autocomplete="list"
          aria-activedescendant={options[index] ? field + "-" + index : undefined}
          value={value}
          required={field === "destination"}
          minLength={2}
          maxLength={120}
          autoComplete="off"
          placeholder="City, town or PIN"
          onFocus={() => show(true)}
          onClick={() => show(true)}
          onChange={(e) => {
            expand(25);
            change(e.target.value);
            show(true);
            highlight(-1);
          }}
          onKeyDown={(e) => {
            if (e.key === "Escape") {
              highlight(-1);
              show(false);
              return;
            }
            if (e.key === "Enter" && open) {
              e.preventDefault();
              if (options[index]) choose(options[index].value);
              else if (/^\d{6}$/.test(value) && options.length === 1)
                choose(options[0].value);
              else show(false);
              return;
            }
            if (["ArrowDown", "ArrowUp"].includes(e.key)) {
              e.preventDefault();
              show(true);
              if (!options.length) {
                highlight(open ? -1 : 0);
                return;
              }
              const next = Math.max(
                0,
                Math.min(
                  options.length - 1,
                  index + (e.key === "ArrowDown" ? 1 : -1),
                ),
              );
              highlight(next);
              document
                .getElementById(field + "-" + next)
                ?.scrollIntoView({ block: "nearest" });
            }
          }}
        />
        {value && !open && (
          <span className="place-value" aria-hidden>
            {place}
            {details.length > 0 && <small>{details.join(", ")}</small>}
          </span>
        )}
        {value && (
          <button
            type="button"
            aria-label={"Clear " + field}
            className="clear-place"
            onClick={() => {
              show(true);
              highlight(-1);
              expand(25);
              change("");
              document.getElementById(field)?.focus();
            }}
          >
            <X size={18} />
          </button>
        )}
        {open && (
          <div
            id={field + "-results"}
            key={value + state}
            onScroll={(e) => {
              const box = e.currentTarget;
              if (
                options.length === limit &&
                box.scrollHeight - box.scrollTop - box.clientHeight < 40
              )
                expand(limit + 25);
            }}
            role="listbox"
            aria-label={label + " suggestions"}
            className="suggest"
          >
            {options.map((o, i) => (
              <button
                key={o.value}
                type="button"
                role="option"
                tabIndex={-1}
                id={field + "-" + i}
                aria-selected={index === i}
                onMouseDown={(e) => e.preventDefault()}
                onClick={(e) => {
                  choose(o.value);
                  if (e.detail > 0) document.getElementById(field)?.blur();
                }}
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
                  : !lookup
                    ? "Loading localities…"
                    : "No match. Enter the place and state to make a flexible plan."}
              </p>
            )}
          </div>
        )}
      </div>
    </div>
  );
}

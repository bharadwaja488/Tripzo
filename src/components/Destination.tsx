import { useEffect, useState } from "react";
import { MapPin, Search, X } from "lucide-react";
import states from "@/lib/states.json";
import { suggestions } from "@/lib/india";
export function useDirectory() {
  const [rows, load] = useState<string[]>([]);
  const [failed, fail] = useState(false);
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
  return { rows, failed };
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
    [options, list] = useState<ReturnType<typeof suggestions>>([]),
    [index, highlight] = useState(-1);
  const { rows, failed } = directory;
  const label = field === "origin" ? "Starting from" : "Destination";
  useEffect(() => {
    if (!open) return;
    const id = setTimeout(() => {
      list(suggestions(value, state, rows, limit));
      highlight(-1);
    }, 100);
    return () => clearTimeout(id);
  }, [open, value, state, rows, limit]);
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
      <div className="row">
        <label htmlFor={field}>{label}</label>
        <select
          className="area-filter"
          aria-label={label + " state or union territory"}
          value={state}
          onChange={(e) => {
            setState(e.target.value);
            list([]);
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
      <div className="relative">
        <Search size={18} className="absolute left-3 top-5 text-teal-700" />
        <input
          id={field}
          role="combobox"
          aria-expanded={open}
          aria-controls={field + "-results"}
          aria-autocomplete="list"
          aria-activedescendant={index >= 0 ? field + "-" + index : undefined}
          value={value}
          required={field === "destination"}
          minLength={2}
          maxLength={120}
          autoComplete="off"
          placeholder="City, town, village or PIN"
          onFocus={() => show(true)}
          onChange={(e) => {
            list([]);
            expand(25);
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
              else if (/^\d{6}$/.test(value) && options.length === 1)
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
                .getElementById(field + "-" + next)
                ?.scrollIntoView({ block: "nearest" });
            }
          }}
        />
        {value && (
          <button
            type="button"
            aria-label={"Clear " + field}
            className="absolute right-3 top-5"
            onClick={() => {
              list([]);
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
                id={field + "-" + i}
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
    </div>
  );
}

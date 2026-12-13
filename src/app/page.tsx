"use client";
import Link from "next/link";
import {
  MapPin,
  ChevronLeft,
  ChevronRight,
  Sparkles,
  Heart,
  CalendarDays,
  Wallet,
  Compass,
} from "lucide-react";
import { photo } from "@/lib/demo";
import { useState, useEffect } from "react";
const cities = ["Jaipur", "Manali", "Goa", "Udaipur", "Hyderabad"],
  countries = [
    "Rajasthan",
    "Himachal Pradesh",
    "India",
    "Rajasthan",
    "Telangana",
  ];
export default function Home() {
  const [slide, set] = useState(3),
    [offset, move] = useState(0),
    [likes, like] = useState<string[]>([]),
    [only, filter] = useState(false);
  useEffect(
    () =>
      like(
        JSON.parse(localStorage.favorites || "[]").filter((s: string) =>
          cities.includes(s),
        ),
      ),
    [],
  );
  const list = only
    ? likes.filter((x) => cities.includes(x))
    : cities.map((_, i) => cities[(i + offset) % cities.length]);
  function controls(hero: boolean) {
    const cycle = (step: number) =>
      hero
        ? set((slide + step + cities.length) % cities.length)
        : move((offset + step + cities.length) % cities.length);
    return (
      <div className="controls">
        {[-1, 1].map((s) => (
          <button
            key={s}
            aria-label={
              (s < 0 ? "Previous" : "Next") + (hero ? " view" : " destinations")
            }
            onClick={() => cycle(s)}
          >
            {s < 0 ? <ChevronLeft /> : <ChevronRight />}
          </button>
        ))}
      </div>
    );
  }
  return (
    <main className="landing">
      <section className="hero">
        <img
          key={slide}
          src={photo(cities[slide])}
          alt=""
          fetchPriority="high"
        />
        <div className="wrap relative">
          <div className="copy">
            <div className="eyebrow">
              <Sparkles size={18} fill="#ffc25a" color="#ffc25a" /> India travel
              planner
            </div>
            <h1>
              Your next adventure
              <br />
              <em>starts here.</em>
            </h1>
            <p>
              From Himalayan villages to coastal cities, plan your trip across
              India.
              <br className="wide" /> Search by place or PIN code and set your
              budget.
            </p>
            <Link href="/plan/" className="primary herocta">
              <Sparkles size={21} />
              Plan My Trip
            </Link>
          </div>
          <div className="caption">
            <Link href={"/plan/?city=" + cities[slide]}>
              <MapPin size={17} />
              {cities[slide]}, India
            </Link>
            {controls(true)}
          </div>
        </div>
      </section>
      <section className="wrap discover">
        <div className="row">
          <h2>Explore India</h2>
          <div className="flex gap-3 items-center">
            {likes.length > 0 && (
              <button className="text" onClick={() => filter(!only)}>
                {only ? "Show all" : "Liked (" + likes.length + ")"}
              </button>
            )}
            {!only && controls(false)}
          </div>
        </div>
        <div className={"cards " + (only ? "all" : "")}>
          {list.map((city, i) => (
            <article className="destination" key={city}>
              <Link href={"/plan/?city=" + city}>
                <img
                  alt=""
                  src={photo(city)}
                  loading={i > 3 ? "lazy" : "eager"}
                />
                <div>
                  <h3>{city}</h3>
                  <span>
                    <MapPin size={15} />
                    {countries[cities.indexOf(city)]}
                  </span>
                </div>
              </Link>
              <button
                aria-label={"Like " + city}
                aria-pressed={likes.includes(city)}
                onClick={() => {
                  const next = likes.includes(city)
                    ? likes.filter((x) => x !== city)
                    : [...likes, city];
                  like(next);
                  localStorage.favorites = JSON.stringify(next);
                  if (!next.length) filter(false);
                }}
              >
                <Heart
                  size={19}
                  fill={likes.includes(city) ? "#e44b60" : "none"}
                />
              </button>
            </article>
          ))}
        </div>
      </section>
      <section className="wrap how" id="how">
        <h2>How it works</h2>
        <div className="grid md:grid-cols-3 gap-8">
          {[Compass, CalendarDays, Wallet].map((Icon, i) => (
            <div key={i}>
              <Icon />
              <h3>
                {
                  [
                    "Pick your destination",
                    "Plan each day",
                    "Go with a budget",
                  ][i]
                }
              </h3>
              <p>
                {
                  [
                    "Set your dates, interests and travel pace.",
                    "Explore stops and restaurants. Regenerate any day to try something different.",
                    "Compare estimated costs with your budget and save your plan.",
                  ][i]
                }
              </p>
            </div>
          ))}
        </div>
      </section>
    </main>
  );
}

"use client";
import TimeMachine from "./TimeMachine";
import { record, estimate as quote } from "../lib/history";
import { useRef, useState, useEffect } from "react";
import Script from "next/script";
import {
  ArrowUpRight,
  ArrowRight,
  Compass,
  BedDouble,
  Utensils,
  MapPin,
  CalendarDays,
  Users,
  Wallet,
  Heart,
  Check,
  Download,
  Phone,
} from "lucide-react";
import {
  types,
  localDate,
  nights,
  targets,
  units,
  searchLink,
  type Vacation,
  type Place,
} from "../lib/travel";
import "./travel.css";
import { useOptions, Offer } from "./Options";
import { rank } from "../lib/picks";

import { Rates, useRates } from "./HotelRates";
import type { Hotel } from "../lib/hotels";
const icons = [BedDouble, Utensils, Compass];
const money = (n: number) => "₹" + n.toLocaleString("en-IN");
import {
  type Saved,
  key,
  archiveKey,
  storePlan,
  fingerprint,
  offersKey,
} from "./shortlist";
const empty: Vacation = {
  destination: "Goa",
  start: "",
  end: "",
  budget: 25000,
  guests: 2,
};
export default function Travel() {
  const [form, setForm] = useState(empty),
    [saved, save] = useState<Saved | null>(null),
    [busy, load] = useState(false),
    [error, warn] = useState(""),
    [tab, choose] = useState(3),
    [filter, search] = useState(""),
    [only, toggle] = useState(false),
    [today, setToday] = useState("");
  const change = (diff: Partial<Vacation>) =>
    setForm((f) => ({ ...f, ...diff }));
  useEffect(() => {
    setToday(localDate());
    change({ start: localDate(14), end: localDate(17) });
    try {
      const previous = JSON.parse(localStorage.getItem(key) || "null");
      if (previous?.data?.places) {
        save(previous);
        setForm(previous.trip);
      }
    } catch {}
  }, []);
  useEffect(() => {
    const sync = () => {
      if (
        ref.current &&
        localStorage.getItem(key) !== JSON.stringify(ref.current)
      )
        location.reload();
    };
    const changed = (e: StorageEvent) => {
      if (e.key === key) sync();
    };
    window.addEventListener("storage", changed);
    window.addEventListener("pageshow", sync);
    return () => {
      window.removeEventListener("storage", changed);
      window.removeEventListener("pageshow", sync);
    };
  }, []);
  const ref = useRef<Saved | null>(null);
  useEffect(() => {
    ref.current = saved;
  }, [saved]);
  function persist(value: Saved) {
    if (saved && value.trip === saved.trip && value.history === saved.history) {
      const add = value.ids.find((id) => !saved.ids.includes(id));
      const remove = saved.ids.find((id) => !value.ids.includes(id));
      const edit = value.ids.find((id) => value.costs[id] !== saved.costs[id]);
      const name = (add ? value : saved).data.places.find(
        (p) => p.id === (add || remove || edit),
      )?.name;
      value = record(
        saved,
        value,
        value.ids.length - saved.ids.length > 1
          ? "Add top picks"
          : (add ? "Save · " : remove ? "Remove · " : "Estimate · ") + name,
      );
    }
    ref.current = value;
    save(value);
    try {
      storePlan(value);
    } catch {
      warn("Browser storage unavailable. Download your trip before closing.");
    }
  }
  const data = saved?.data,
    loc = data?.matches[data.index],
    trip = saved?.trip || form;
  const target = targets(trip);
  const selected = data?.places.filter((p) => saved?.ids.includes(p.id)) || [];
  const sum = selected.reduce((s, p) => s + Number(saved?.costs[p.id] || 0), 0);
  const unpriced = selected.filter((p) => !saved?.costs[p.id]).length;
  const resultTrip = {
    ...trip,
    destination: loc ? loc.name + ", " + loc.country : trip.destination,
  };
  const rates = useRates(resultTrip);
  const [revision, refresh] = useState(0);
  const food = useOptions(
    "food",
    saved ? resultTrip.destination : "",
    target[1],
    revision,
  );
  const tours = useOptions(
    "tour",
    saved ? resultTrip.destination : "",
    target[2],
    revision,
  );
  const services = [rates, food, tours];
  const ranked = [
    rank(rates.fits, Math.min(rates.limit, Math.floor(trip.budget / 2))),
    food.fits,
    tours.fits,
  ];
  function shareOffers() {
    if (!saved) return;
    try {
      sessionStorage.setItem(
        offersKey,
        JSON.stringify({
          trip: fingerprint(saved),
          choices: services.map((s) => rank(s.all, trip.budget)),
          time: Date.now(),
        }),
      );
    } catch {}
  }
  const best = tab === 3 && !only;
  const numberDays = nights(trip) + 1;
  const move = () =>
    setTimeout(
      () =>
        document
          .getElementById("places")
          ?.scrollIntoView({ behavior: "smooth", block: "start" }),
      100,
    );
  async function find(t: Vacation, index = 0) {
    if (
      t.destination.trim().length < 2 ||
      !t.start ||
      !t.end ||
      t.start < localDate() ||
      !(nights(t) > 0) ||
      !Number.isInteger(t.budget) ||
      t.budget > 100000000 ||
      t.budget < 1
    )
      return warn(
        "Enter a destination, future travel dates and a positive budget. Check-out must follow check-in.",
      );
    warn("");
    load(true);
    setForm(t);
    try {
      const r = await fetch(
        "/api/travel?" +
          new URLSearchParams({ q: t.destination, index: String(index) }),
      );
      const d = await r.json();
      if (!r.ok) {
        warn(d.error);
        return;
      }
      const match = d.matches[index];
      refresh((n) => n + 1);
      void rates.run({ ...t, destination: match.name + ", " + match.country });
      const same =
        loc?.lat === d.matches[index].lat && loc?.lon === d.matches[index].lon;
      let prior: Saved | null = same ? saved : null;
      if (!same) {
        try {
          prior = JSON.parse(
            localStorage.getItem(archiveKey(d.matches[index])) || "null",
          );
        } catch {}
      }
      const keepQuotes =
        prior &&
        prior.trip.start === t.start &&
        prior.trip.end === t.end &&
        prior.trip.guests === t.guests;
      const missing =
        prior?.data.places.filter(
          (p) =>
            prior.ids.includes(p.id) &&
            !d.places.some((fresh: Place) => fresh.id === p.id),
        ) || [];
      persist({
        trip: t,
        data: { ...d, places: [...d.places, ...missing] },
        ids: prior?.ids || [],
        history: keepQuotes ? prior!.history : [],
        costs: keepQuotes ? prior!.costs : {},
      });
      if (missing.some((p: Place) => !/^(rate|eat|tour)-/.test(p.id)))
        warn(
          "Some saved places are from a previous search. Check their current details with the provider.",
        );
      choose(3);
      food.change("budget");
      tours.change("budget");
      search("");
      toggle(false);
      move();
    } catch {
      warn("Could not reach travel search. Please retry.");
    } finally {
      load(false);
    }
  }
  function download() {
    const rows = [
      resultTrip.destination,
      trip.start + " to " + trip.end + " · " + trip.guests + " adult(s)",
      "Budget " + money(trip.budget),
      "Saved estimates " + money(sum) + " · " + unpriced + " unpriced",
      "",
      ...selected.map(
        (p) =>
          [
            types[p.group] + " — " + p.name,
            p.area,
            saved!.costs[p.id] ? money(+saved!.costs[p.id]) : "Confirm price",
            p.web || searchLink(resultTrip, p.group, p.name),
            p.map,
            p.source,
          ].join("\n") + "\n",
      ),
      "Confirm rates and availability with providers. No reservations made.",
      "Map data © OpenStreetMap contributors https://www.openstreetmap.org/copyright",
    ];
    const a = document.createElement("a");
    a.href = URL.createObjectURL(
      new Blob([rows.join("\n")], { type: "text/plain" }),
    );
    a.download = "my-trip.txt";
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 1000);
  }
  const category = (i: number): Place[] =>
    i === 3
      ? ranked.map((xs) => xs[0]).filter(Boolean)
      : services[i].shown
        ? services[i].shown
        : data?.places.filter(
            (p) => p.group === i && !/^(rate|eat|tour)-/.test(p.id),
          ) || [];
  const list = (only ? selected : category(tab)).filter((p) =>
    (p.name + " " + p.area + " " + p.kind)
      .toLowerCase()
      .includes(filter.trim().toLowerCase()),
  );
  return (
    <div className="travel">
      <div className="topline">
        <b>Trip planner</b>
        <div>
          {selected.length > 0 && (
            <a href="/operations#travel" onClick={shareOffers}>
              Recover trip ↗
            </a>
          )}
          <button
            disabled={!data}
            onClick={() => {
              toggle(true);
              search("");
              move();
            }}
          >
            <Heart /> Saved ({selected.length})
          </button>
        </div>
      </div>
      <div className="holiday">
        <div className="postcard">
          <div>
            <strong>TRAVEL PLANNER</strong>
            <h1>Where to next?</h1>
            <p>
              Find places to stay, local food and things to do.
              <br />
              Build a shortlist that fits your budget.
            </p>
          </div>
        </div>
        <form
          className="tripform"
          onSubmit={(e) => {
            e.preventDefault();
            void find(form);
          }}
        >
          <label>
            <span>
              <MapPin />
              Destination
            </span>
            <input
              disabled={!today || busy}
              required
              maxLength={90}
              value={form.destination}
              placeholder="City or region"
              onChange={(e) => change({ destination: e.target.value })}
            />
          </label>
          <label>
            <span>
              <CalendarDays />
              Check-in
            </span>
            <input
              disabled={!today || busy}
              required
              type="date"
              min={today}
              value={form.start}
              onChange={(e) => change({ start: e.target.value })}
            />
          </label>
          <label>
            <span>
              <CalendarDays />
              Check-out
            </span>
            <input
              disabled={!today || busy}
              required
              type="date"
              min={form.start || today}
              value={form.end}
              onChange={(e) => change({ end: e.target.value })}
            />
          </label>
          <label>
            <span>
              <Users />
              Adults
            </span>
            <select
              disabled={!today || busy}
              aria-label="Adults"
              value={form.guests}
              onChange={(e) => change({ guests: +e.target.value })}
            >
              {Array.from({ length: 10 }, (_, i) => (
                <option key={i}>{i + 1}</option>
              ))}
            </select>
          </label>
          <label>
            <span>
              <Wallet />
              Budget (₹)
            </span>
            <input
              disabled={!today || busy}
              required
              type="number"
              min={1}
              max={100000000}
              value={form.budget || ""}
              onChange={(e) => change({ budget: +e.target.value })}
            />
          </label>
          <button className="sea" disabled={busy || !today}>
            {busy ? "Searching…" : "Find places"}
            <ArrowRight />
          </button>
        </form>
        <div className="quick">
          Try{" "}
          <>
            {["Goa", "Jaipur", "Bali", "Kyoto"].map((q) => (
              <button
                key={q}
                disabled={busy || !today}
                onClick={() => find({ ...form, destination: q })}
              >
                {q}
              </button>
            ))}
          </>
        </div>
        {error && (
          <div className="notice" role="alert">
            {error}
          </div>
        )}
        {busy && (
          <div role="status" className="notice">
            Looking up {form.destination} and checking local listings…
          </div>
        )}
        {!saved ? (
          <div className="intro">
            <h2>One trip, three lists</h2>
            <div className="travelcards">
              {types.map((type, i) => {
                const Icon = icons[i];
                return (
                  <article key={type}>
                    <Icon />
                    <h3>{type}</h3>
                    <p>
                      {
                        [
                          "Browse resorts and hotels. Carry your dates and group size into a booking search.",
                          "Discover local kitchens. Check the menu and contact the restaurant for a table.",
                          "Explore guides, excursions and attractions. Check tour times with the operator.",
                        ][i]
                      }
                    </p>
                  </article>
                );
              })}
            </div>
          </div>
        ) : (
          <div id="places">
            <div className="placehead">
              <div>
                <strong>
                  {nights(trip)} NIGHTS · {trip.guests} ADULT
                  {trip.guests === 1 ? "" : "S"} · {trip.start} – {trip.end}
                </strong>
                <h2>
                  {loc!.name}, {loc!.country}
                </h2>
              </div>
              <div>
                {data!.matches.length > 1 && (
                  <select
                    aria-label="Matched location"
                    value={data!.index}
                    disabled={busy}
                    onChange={(e) => find(trip, +e.target.value)}
                  >
                    {data!.matches.map((l, i) => (
                      <option value={i} key={i}>
                        {l.name}, {l.country}
                      </option>
                    ))}
                  </select>
                )}
              </div>
            </div>
            <p>
              {loc!.goa
                ? "Goa highlights and nearby listings"
                : "Within about " +
                  (loc!.region ? 22 : 9.5) +
                  " km of the map center"}
              . Verify opening times, prices and dates on the provider’s site.
              No bookings have been made.
            </p>
            {data!.partial && (
              <p className="notice">
                Map service unavailable or incomplete. Showing the available
                listings.
              </p>
            )}
            <div className="budgetbox">
              <div>
                <strong>TRIP BUDGET</strong>
                <h3>{money(trip.budget)}</h3>
              </div>
              {target.map((v, i) => (
                <div key={i}>
                  <b>
                    {types[i]} · {money(v)}
                  </b>
                  <p>{units[i]}</p>
                </div>
              ))}
            </div>
            <p>
              Suggested limits, not quotes. We split the budget across lodging
              (50%), meals for {numberDays} days (25%) and tours (25%). Travel
              to your destination is extra.
            </p>
            <div className="choices">
              <button
                className={best ? "sea" : ""}
                onClick={() => {
                  choose(3);
                  toggle(false);
                  search("");
                }}
              >
                ★ Top picks
              </button>
              {types.map((name, i) => {
                const Icon = icons[i];
                return (
                  <button
                    key={name}
                    className={!only && tab === i ? "sea" : ""}
                    onClick={() => {
                      choose(i);
                      toggle(false);
                      search("");
                    }}
                  >
                    <Icon />
                    {name} ({category(i).length})
                  </button>
                );
              })}
              <button
                className={only ? "sea" : ""}
                onClick={() => {
                  toggle(true);
                  search("");
                }}
              >
                <Heart /> Saved ({selected.length})
              </button>
              {!best && (
                <input
                  type="search"
                  aria-label="Filter places"
                  placeholder="Filter by name or area"
                  value={filter}
                  onChange={(e) => search(e.target.value)}
                />
              )}
            </div>
            {best ? (
              <div className="picksintro">
                <h3>Best within your budget</h3>
                <p>
                  We compare price, ratings, review counts and table booking
                  options. Without reviews, we favor lower prices. Restaurant
                  ranges cover one visit. Tour prices are starting rates.
                </p>
                {category(3).length > 0 && (
                  <button
                    className="sea"
                    onClick={() => {
                      const picks = category(3).filter(
                        (p) => !saved.ids.includes(p.id),
                      );
                      if (picks.length)
                        persist({
                          ...saved,
                          data: {
                            ...saved.data,
                            places: [...saved.data.places, ...picks],
                          },
                          ids: [...saved.ids, ...picks.map((p) => p.id)],
                          costs: {
                            ...saved.costs,
                            ...Object.fromEntries(
                              picks.map((p) => [p.id, String(quote(p, trip))]),
                            ),
                          },
                        });
                      toggle(true);
                      search("");
                      move();
                    }}
                  >
                    Add top picks to Time Machine
                  </button>
                )}
                {types.map(
                  (label, i) =>
                    !ranked[i].length && (
                      <button key={i} onClick={() => choose(i)}>
                        {label} ·{" "}
                        {services[i].loading
                          ? "Checking prices…"
                          : "No priced match yet · See options ↗"}
                      </button>
                    ),
                )}
              </div>
            ) : (
              !only && services[tab].panel
            )}
            {only ? (
              <div className="quotes">
                <div>
                  <b>
                    {money(sum)} in saved estimates ·{" "}
                    {money(Math.abs(trip.budget - sum))}{" "}
                    {sum > trip.budget ? "over budget" : "remaining"}
                  </b>
                  <p>
                    {unpriced} unpriced. Enter the whole group’s total for each
                    booking, including taxes. Saved prices are estimates. Meal
                    ranges use the high end for one visit. Recheck before
                    booking. Search this destination again to restore your
                    shortlist in this browser. Changing dates or guests clears
                    quotes.
                  </p>
                </div>
                <button disabled={!selected.length} onClick={download}>
                  <Download />
                  Download trip
                </button>
              </div>
            ) : best ? null : (
              <a
                className="findmore"
                target="_blank"
                rel="noreferrer"
                href={searchLink(resultTrip, tab)}
              >
                {
                  [
                    "Check dated stays on Booking.com",
                    "Explore restaurants on Google Maps",
                    "Search tours on GetYourGuide",
                  ][tab]
                }{" "}
                <ArrowUpRight />
              </a>
            )}
            {only && selected.length > 0 && (
              <a href="/operations#travel" onClick={shareOffers}>
                Open saved trip in Operations ↗
              </a>
            )}
            {only && (
              <TimeMachine
                key={JSON.stringify(resultTrip)}
                plan={saved}
                trip={resultTrip}
                choices={ranked}
                commit={persist}
                current={() => ref.current!}
              />
            )}
            {!best && !list.length && (
              <p className="notice">
                {only && !selected.length
                  ? "Use the heart on a place to save it here."
                  : !only && tab === 0 && rates.shown?.length === 0
                    ? "No prices fit this stay limit. Raise it or choose All prices."
                    : !only && tab > 0 && services[tab].shown?.length === 0
                      ? "No listed prices fit this allowance. Try All prices."
                      : "No matching listings. Clear the filter, use the link above or try a nearby town."}
              </p>
            )}
            <div className="travelcards">
              {list.map((p) => {
                const hotel =
                  !only && p.group === 0 && (p as Hotel).rate
                    ? (p as Hotel)
                    : null;
                const priced = !!hotel || !!p.provider;
                const estimate = hotel?.rate.total || p.price * trip.guests;
                const active = saved.ids.includes(p.id),
                  Icon = icons[p.group];
                return (
                  <article className={best ? "pick" : ""} key={p.id}>
                    {best && (
                      <div className="ribbon">
                        ★ Best {["stay", "restaurant", "tour"][p.group]} within
                        budget
                      </div>
                    )}
                    <div className="placehead">
                      <span>
                        <Icon />
                        {p.kind}
                      </span>
                      <button
                        aria-label={(active ? "Remove " : "Save ") + p.name}
                        aria-pressed={active}
                        onClick={() =>
                          persist({
                            ...saved,
                            data: priced
                              ? {
                                  ...saved.data,
                                  places: [
                                    ...saved.data.places.filter(
                                      (x) => x.id !== p.id,
                                    ),
                                    ...(active
                                      ? []
                                      : [
                                          {
                                            ...p,
                                            id: p.id,
                                            name: p.name,
                                            kind: p.kind,
                                            area: p.area,
                                            web: p.web,
                                            map: p.map,
                                            source: p.source,
                                            group: p.group,
                                            phone: p.phone,
                                          },
                                        ]),
                                  ],
                                }
                              : saved.data,
                            costs: active
                              ? { ...saved.costs, [p.id]: "" }
                              : priced
                                ? {
                                    ...saved.costs,
                                    [p.id]: String(estimate),
                                  }
                                : saved.costs,
                            ids: active
                              ? saved.ids.filter((i) => i !== p.id)
                              : [...saved.ids, p.id],
                          })
                        }
                      >
                        <Heart fill={active ? "currentColor" : "none"} />
                      </button>
                    </div>
                    <h3>{p.name}</h3>
                    {!!p.rating && (
                      <p className="review">
                        ★ {p.rating}{" "}
                        {p.reviews
                          ? " · " +
                            p.reviews.toLocaleString("en-IN") +
                            " reviews"
                          : ""}
                      </p>
                    )}
                    <a href={p.map} target="_blank" rel="noreferrer">
                      <MapPin />
                      {p.area} ↗
                    </a>
                    {hotel ? (
                      <Rates
                        key={rates.checked}
                        hotel={hotel}
                        trip={resultTrip}
                        limit={rates.limit}
                        budgetOnly={best || rates.mode === "budget"}
                      />
                    ) : p.provider ? (
                      <Offer
                        key={trip.start + trip.end + trip.guests}
                        p={p}
                        t={resultTrip}
                      />
                    ) : (
                      <p>
                        {p.price
                          ? "From " +
                            money(p.price) +
                            " / person · " +
                            (p.price > target[2]
                              ? "Above tour target"
                              : "Within tour target")
                          : "Confirm price with provider"}
                      </p>
                    )}
                    {only && (
                      <label>
                        Total quote (₹)
                        <input
                          type="number"
                          min={0}
                          placeholder="Enter price"
                          value={saved.costs[p.id] ?? ""}
                          onChange={(e) => {
                            if (+e.target.value >= 0 && +e.target.value < 1e10)
                              persist({
                                ...saved,
                                costs: {
                                  ...saved.costs,
                                  [p.id]: e.target.value,
                                },
                              });
                          }}
                        />
                      </label>
                    )}
                    <div className="outlinks">
                      {p.web && !(p.provider && p.group === 2) && (
                        <a href={p.web} target="_blank" rel="noreferrer">
                          {p.id === "goa-1"
                            ? "Reserve a table"
                            : p.id.startsWith("goa-")
                              ? "Booking page"
                              : "Visit website"}{" "}
                          <ArrowUpRight />
                        </a>
                      )}
                      {p.group !== 1 && !p.provider && (
                        <a
                          href={searchLink(resultTrip, p.group, p.name)}
                          target="_blank"
                          rel="noreferrer"
                        >
                          {p.group === 0 ? "Check rates" : "Search tours"}{" "}
                          <ArrowUpRight />
                        </a>
                      )}
                      {p.phone && (
                        <a href={"tel:" + p.phone}>
                          <Phone />
                          Call
                        </a>
                      )}
                      {p.group === 1 && !p.provider && !p.web && !p.phone && (
                        <a
                          href={searchLink(resultTrip, 1, p.name)}
                          target="_blank"
                          rel="noreferrer"
                        >
                          Find contact <ArrowUpRight />
                        </a>
                      )}
                    </div>
                    <a
                      className="source"
                      target="_blank"
                      rel="noreferrer"
                      href={p.source}
                    >
                      {p.id.startsWith("eat-")
                        ? "Google Maps"
                        : p.id.startsWith("tour-")
                          ? "Tour operator"
                          : p.id.startsWith("rate-")
                            ? "Google Hotels"
                            : p.id.startsWith("goa-")
                              ? "Provider listing"
                              : "OpenStreetMap record"}{" "}
                      ↗
                    </a>
                    {best && (
                      <button
                        className="morepicks"
                        onClick={() => {
                          services[p.group].change("budget");
                          choose(p.group);
                          search("");
                        }}
                      >
                        Options within budget ({ranked[p.group].length}) →
                      </button>
                    )}
                  </article>
                );
              })}
            </div>
          </div>
        )}
        <div className="attribution">
          Map data ©{" "}
          <a href="https://www.openstreetmap.org/copyright">
            OpenStreetMap contributors
          </a>{" "}
          · Photon and Overpass · Third-party links open separately.
        </div>
        <div hidden id="trip-summary">
          {JSON.stringify({
            summary: {
              simulation: false,
              destination: resultTrip.destination,
              dates: [trip.start, trip.end],
              budget: trip.budget,
              adults: trip.guests,
              targets: types.map((category, i) => ({
                category,
                limit: target[i],
                unit: units[i],
              })),
              suggestions: types.map((label, i) => ({
                category: label,
                places:
                  category(i)
                    .slice(0, 5)
                    .map((p) => ({
                      name: p.name,
                      area: p.area,
                      kind: p.kind,
                      startingPricePerAdult:
                        p.group === 2 ? p.price : undefined,
                      mealRangeINR:
                        p.group === 1 && p.low ? [p.low, p.price] : undefined,
                      hotelTotalINR: (p as Hotel).rate?.total,
                    })) || [],
              })),
              saved: selected.map((p) => ({
                name: p.name,
                groupQuote: saved?.costs[p.id] || "unknown",
              })),
              quotes: sum,
              unpriced,
            },
            recovery: {
              message:
                "No bookings made in this planner. Contact each provider for cancellation terms.",
            },
          })}
        </div>
        <details className="guide">
          <summary>Ask the trip guide</summary>
          <p>
            Optional assistant with your own provider key. Only share trip
            details you are comfortable sending to your chosen model.
          </p>
          <div id="trip-guide" />
        </details>
        <Script src="/mount.js" type="module" strategy="afterInteractive" />
      </div>
    </div>
  );
}

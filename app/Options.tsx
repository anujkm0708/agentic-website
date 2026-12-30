"use client";
import { useEffect, useState } from "react";
import type { Place, Vacation } from "../lib/travel";
import { rank } from "../lib/picks";
type Data = {
  places?: Place[];
  slots?: { time: string; providers: string }[];
  error?: string;
  expires?: number;
  loading?: boolean;
};
const money = (n: number) => "₹" + n.toLocaleString("en-IN");
async function ask(payload: object): Promise<Data> {
  try {
    return await (
      await fetch("/api/options", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      })
    ).json();
  } catch {
    return { error: "Search unavailable. Try again." };
  }
}
export function useOptions(
  kind: "food" | "tour",
  destination: string,
  cap: number,
  revision: number,
) {
  const [result, set] = useState<Data>({});
  const [mode, change] = useState("budget");
  const [tryAgain, retry] = useState(0);
  useEffect(() => {
    if (!destination) return;
    let active = true;
    change("budget");
    set({ loading: true });
    ask({ kind, destination }).then((x) => {
      if (active) set(x);
    });
    return () => {
      active = false;
    };
  }, [kind, destination, tryAgain, revision]);
  useEffect(() => {
    if (!result.expires) return;
    const timer = setTimeout(
      () => set({ error: "Listings expired. Refresh prices." }),
      Math.max(0, result.expires - Date.now()),
    );
    return () => clearTimeout(timer);
  }, [result.expires]);
  const all = result.places || [],
    fits = rank(all, cap);
  const shown =
    mode === "map" || !all.length ? null : mode === "all" ? all : fits;
  const panel = (
    <section className="ratebox">
      <div role="status">
        {result.loading
          ? "Looking up prices…"
          : result.error ||
            (!all.length ? (
              "No verified price ranges found. Showing map listings."
            ) : (
              <>
                <b>
                  {fits.length} of {all.length} within {money(cap)} per person
                </b>
                <p>
                  {kind === "food"
                    ? "We compare the high end of one visit with your daily food allowance. Leave room for other meals."
                    : "Starting rates per adult. Verify group charges and availability on the provider’s calendar."}
                </p>
              </>
            ))}
      </div>
      {all.length > 0 ? (
        <div className="ratefilter">
          {Object.entries({
            budget: "Within budget",
            all: "All prices",
            map: "Map listings",
          }).map(([k, v]) => (
            <button key={k} aria-pressed={mode === k} onClick={() => change(k)}>
              {v}
            </button>
          ))}
        </div>
      ) : (
        !result.loading && (
          <button onClick={() => retry((i) => i + 1)}>Refresh prices</button>
        )
      )}
    </section>
  );
  return { all, shown, panel, fits, change, loading: result.loading, mode };
}
function Table({ p, t }: { p: Place; t: Vacation }) {
  const tour = !!p.slug;
  const [date, day] = useState(t.start),
    [time, hour] = useState("19:00"),
    [result, set] = useState<Data>({});
  useEffect(() => {
    if (!result.expires) return;
    const timer = setTimeout(
      () => set({ error: "Times expired. Check again." }),
      Math.max(0, result.expires - Date.now()),
    );
    return () => clearTimeout(timer);
  }, [result.expires]);
  return (
    <div className="tablecheck">
      <label>
        {tour ? "Tour date" : "Dining date"}
        <input
          aria-label={tour ? "Tour date" : "Dining date"}
          disabled={result.loading}
          type="date"
          min={t.start}
          max={t.end}
          value={date}
          onChange={(e) => {
            day(e.target.value);
            set({});
          }}
        />
      </label>
      {!tour && (
        <label>
          Local time
          <input
            aria-label="Dining time"
            disabled={result.loading}
            type="time"
            value={time}
            onChange={(e) => {
              hour(e.target.value);
              set({});
            }}
          />
        </label>
      )}
      <button
        disabled={
          result.loading || !time || !date || date < t.start || date > t.end
        }
        onClick={async () => {
          set({ loading: true });
          set(
            await ask(
              tour
                ? { kind: "calendar", slug: p.slug, date }
                : {
                    kind: "table",
                    token: p.table,
                    date,
                    time,
                    guests: t.guests,
                  },
            ),
          );
        }}
      >
        {result.loading
          ? "Checking…"
          : tour
            ? "Check departures"
            : "Check tables for " + t.guests}
      </button>
      {result.error && <p role="alert">{result.error}</p>}
      {result.slots && (
        <div role="status">
          {result.slots.length
            ? tour
              ? "Scheduled times · confirm remaining seats with the operator"
              : "Available times · confirm on booking page"
            : "No slots returned for this time. Try another time or call."}
          {result.slots.map((s) => (
            <div className="roomrow" key={s.time}>
              <b>{s.time}</b> {s.providers}
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
export function Offer({ p, t }: { p: Place; t: Vacation }) {
  const food = p.group === 1;
  return (
    <div className="roominfo">
      <b>
        {food && p.low !== p.price ? money(p.low) + "–" : !food ? "From " : ""}
        {money(p.price)}
      </b>{" "}
      / person
      <p>
        {money(p.price * t.guests)}{" "}
        {food ? "at the high end per visit" : "starting estimate"} for{" "}
        {t.guests} · {p.provider}
      </p>
      {food ? (
        <>
          {p.table ? (
            <Table p={p} t={t} />
          ) : (
            <p>Confirm table availability directly.</p>
          )}
          <a target="_blank" rel="noreferrer" href={p.reserve || p.map}>
            {p.reserve ? "Reserve a table" : "Contact on Maps"} ↗
          </a>
        </>
      ) : (
        <>
          <p>
            {p.slug
              ? "Listed for booking by the operator."
              : "Listed from " + p.original + " · approximate conversion."}{" "}
            Check seats for {t.start} – {t.end} with the provider.
          </p>
          {p.slug && <Table p={p} t={t} />}
          <a href={p.web} target="_blank" rel="noreferrer">
            Check dates & book ↗
          </a>
        </>
      )}
    </div>
  );
}

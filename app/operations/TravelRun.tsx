import { useEffect, useState, useRef } from "react";
import TimeMachine from "../TimeMachine";
import {
  type Saved,
  key,
  storePlan,
  offersKey,
  fingerprint,
} from "../shortlist";
import { types, type Place } from "../../lib/travel";
import { rank } from "../../lib/picks";

const money = (n: number) => "₹" + n.toLocaleString("en-IN");
export default function TravelRun() {
  const [saved, show] = useState<Saved | null>(null),
    [error, warn] = useState("");
  const ref = useRef<Saved | null>(null);
  useEffect(() => {
    function read() {
      try {
        const value = JSON.parse(localStorage.getItem(key) || "null");
        if (value && !value.data?.matches?.[value.data.index]) throw Error();
        show((ref.current = value));
      } catch {
        warn(
          "Cannot read this shortlist. Open the planner and save your trip again.",
        );
      }
    }
    read();
    const changed = (e: StorageEvent) => {
      if (e.key === key) read();
    };
    window.addEventListener("storage", changed);
    window.addEventListener("pageshow", read);
    return () => {
      window.removeEventListener("storage", changed);
      window.removeEventListener("pageshow", read);
    };
  }, []);
  function commit(value: Saved) {
    try {
      if (localStorage.getItem(key) !== JSON.stringify(saved)) {
        warn("This trip changed elsewhere. Reload before editing.");
        return;
      }
      storePlan(value);
      show((ref.current = value));
      warn("");
    } catch {
      warn("Storage unavailable. Reload to verify your saved trip.");
    }
  }
  return (
    <section className="realrun">
      {error && <p role="alert">{error}</p>}
      {saved && (saved.ids.length || saved.history?.length) ? (
        <Trip
          key={fingerprint(saved)}
          saved={saved}
          commit={commit}
          current={() => ref.current!}
        />
      ) : (
        <>
          <h2>Bring your trip into Operations</h2>
          <p>
            Search Goa in the travel planner. Choose Add top picks to Time
            Machine or save individual places, then open Operations in this
            browser.
          </p>
          <a href="/">Find places →</a>
        </>
      )}
    </section>
  );
}

function Trip({
  saved,
  commit,
  current,
}: {
  saved: Saved;
  commit: (s: Saved) => void;
  current: () => Saved;
}) {
  const loc = saved.data.matches[saved.data.index];
  const trip = { ...saved.trip, destination: loc.name + ", " + loc.country };
  const [choices, set] = useState<Place[][]>([[], [], []]);
  const [busy, wait] = useState(false),
    [notice, say] = useState("");
  const id = fingerprint(saved);
  useEffect(() => {
    try {
      const cache = JSON.parse(sessionStorage.getItem(offersKey) || "null");
      if (cache?.trip === id && Date.now() - cache.time < 300000)
        set(cache.choices);
    } catch {}
  }, [id]);
  useEffect(() => {
    const timer = setTimeout(() => set([[], [], []]), 300000);
    return () => clearTimeout(timer);
  }, [choices]);
  async function refresh() {
    wait(true);
    say("");
    const { destination, start, end, guests } = trip;
    const results = await Promise.allSettled(
      types.map(async (_, i) => {
        const response = await fetch(i ? "/api/options" : "/api/hotels", {
          method: "POST",
          headers: { "Content-Type": "application/json", "x-recheck": "1" },
          body: JSON.stringify(
            i
              ? { destination, kind: i === 1 ? "food" : "tour" }
              : { destination, start, end, guests },
          ),
          signal: AbortSignal.timeout(62000),
        });
        const data = await response.json();
        if (!response.ok || data.error || data.setup) throw Error();
        return rank(i ? data.places : data.hotels, trip.budget);
      }),
    );
    const next = results.map((r) => (r.status === "fulfilled" ? r.value : []));
    set(next);
    try {
      sessionStorage.setItem(
        offersKey,
        JSON.stringify({ trip: id, choices: next, time: Date.now() }),
      );
    } catch {}
    say(
      results
        .map(
          (r, i) =>
            types[i] +
            " · " +
            (r.status === "fulfilled"
              ? r.value.length + " priced listings"
              : "unavailable, retry later"),
        )
        .join(" / "),
    );
    wait(false);
  }
  const total = saved.ids.reduce((a, k) => a + Number(saved.costs[k] || 0), 0);
  return (
    <>
      <h2>{trip.destination}</h2>
      <p>
        {trip.start} → {trip.end} · {trip.guests} adults
      </p>
      <strong>
        {money(total)} of {money(trip.budget)}
      </strong>
      <p>
        Saved estimates for the stay and selected visits.{" "}
        {saved.ids.some((k) => !saved.costs[k])
          ? "Add missing estimates in the planner."
          : total > trip.budget
            ? "Over budget."
            : money(trip.budget - total) + " remaining."}
      </p>
      <button disabled={busy} onClick={refresh}>
        {busy ? "Searching…" : "Refresh alternatives"}
      </button>
      <p role="status">
        {notice ||
          "Refresh to search for more priced options. This may use search quota. Replacements must fit your remaining trip budget."}
      </p>
      <TimeMachine
        plan={saved}
        trip={trip}
        choices={choices}
        commit={commit}
        current={current}
        operations
      />
      <p>
        <a href="/">Return to travel planner →</a>
      </p>
    </>
  );
}

"use client";
import { useState, useRef, useEffect } from "react";
import { withinBudget, type Hotel, type Room, type Query } from "../lib/hotels";
import { nights, type Vacation } from "../lib/travel";
type ResponseData = {
  hotels?: Hotel[];
  rooms?: Room[];
  checked?: number;
  error?: string;
  setup?: boolean;
  loading?: boolean;
};
const money = (v: number) => "₹" + v.toLocaleString("en-IN");
async function request(t: Vacation, token?: string): Promise<ResponseData> {
  const { destination, start, end, guests } = t;
  const q: Query = { destination, start, end, guests, token };
  try {
    const r = await fetch("/api/hotels", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(q),
    });
    return await r.json();
  } catch {
    return { error: "Could not reach the hotel service." };
  }
}
export function useRates(trip: Vacation) {
  const [state, set] = useState<ResponseData>({});
  const [mode, change] = useState("budget");
  const [cap, edit] = useState("");
  const serial = useRef(0);
  const limit = cap === "" ? Math.floor(trip.budget / 2) : Number(cap);
  const hotels = state.hotels || [],
    fits = withinBudget(hotels, limit);
  const shown =
    mode === "map" || !hotels.length ? null : mode === "budget" ? fits : hotels;
  async function run(t: Vacation, reset = true) {
    const id = ++serial.current;
    if (reset) {
      edit("");
      change("budget");
    }
    set({ loading: true });
    const next = await request(t);
    if (id === serial.current) set(next);
  }
  useEffect(() => {
    if (!state.checked) return;
    const timer = setTimeout(
      () =>
        set({
          error: "Prices have expired. Check again to see current offers.",
        }),
      Math.max(0, state.checked + 300000 - Date.now()),
    );
    return () => clearTimeout(timer);
  }, [state.checked]);
  const panel = (
    <section className="ratebox" aria-label="Hotel prices">
      <div role="status">
        {state.loading ? (
          "Checking room offers for your dates…"
        ) : state.setup ? (
          <>
            <b>Map listings only</b> · Connect{" "}
            <a
              href="https://serpapi.com/manage-api-key"
              target="_blank"
              rel="noreferrer"
            >
              SerpApi ↗
            </a>{" "}
            for live prices and availability. Set SERPAPI_KEY in .env.local and
            restart the server.
          </>
        ) : (
          state.error ||
          (state.checked ? (
            <>
              <b>
                {fits.length} of {hotels.length} priced stays within{" "}
                {money(limit)}
              </b>{" "}
              · Google Hotels via SerpApi · Checked{" "}
              {new Date(state.checked).toLocaleTimeString()}
              <p>
                {hotels.length
                  ? "Prices cover the entire stay. Confirm room capacity, taxes and final availability before booking."
                  : "No priced offers returned. Map listings have no confirmed availability."}
              </p>
            </>
          ) : (
            "Saved trip · Check hotel rates for these dates."
          ))
        )}
      </div>
      {hotels.length > 0 && (
        <div className="ratefilter">
          <label>
            Stay limit (₹){" "}
            <input
              type="number"
              min="0"
              max="100000000"
              placeholder={String(Math.floor(trip.budget / 2))}
              value={cap}
              onChange={(e) => {
                if (+e.target.value >= 0 && +e.target.value <= 100000000) {
                  edit(e.target.value);
                  change("budget");
                }
              }}
            />
          </label>
          {Object.entries({
            budget: "Within budget",
            all: "All prices",
            map: "Unpriced map listings",
          }).map(([k, v]) => (
            <button key={k} aria-pressed={mode === k} onClick={() => change(k)}>
              {v}
            </button>
          ))}
        </div>
      )}
      {!state.loading && !state.setup && !state.checked && (
        <button onClick={() => run(trip)}>Check hotel rates</button>
      )}
    </section>
  );
  return {
    all: hotels,
    run,
    panel,
    shown,
    limit,
    mode,
    change,
    loading: state.loading,
    fits,
    checked: state.checked,
  };
}
export function Rates({
  hotel,
  trip,
  limit,
  budgetOnly,
}: {
  hotel: Hotel;
  trip: Vacation;
  limit: number;
  budgetOnly: boolean;
}) {
  const [details, set] = useState<ResponseData>({});
  const rooms = details.rooms || [];
  const list = budgetOnly ? withinBudget(rooms, limit) : rooms;
  return (
    <div className="roominfo">
      <b>{money(hotel.rate.total)} total</b> ·{" "}
      {money(Math.round(hotel.rate.total / nights(trip)))}/night
      <p>
        {hotel.rate.total > limit ? "Over budget" : "Within budget"} ·{" "}
        {hotel.rate.inclusive
          ? "Includes taxes and fees"
          : "Verify taxes and fees"}
      </p>
      {hotel.token && !details.rooms && (
        <button
          disabled={details.loading}
          onClick={async () => {
            set({ loading: true });
            set(await request(trip, hotel.token));
          }}
        >
          {details.loading ? "Checking rooms…" : "Check rooms"}
        </button>
      )}
      {details.error && <p role="alert">{details.error}</p>}
      {details.rooms && !list.length && (
        <p>
          {rooms.length
            ? "No matching rooms within budget. Try All prices."
            : "No matching room offers returned. Check with the hotel."}
        </p>
      )}
      {list.slice(0, 5).map((r, i) => (
        <div key={i} className="roomrow">
          <strong>{r.name}</strong>
          <br />
          {r.provider}
          {r.capacity ? " · " + r.capacity + " guests" : ""}
          <br />
          {money(r.rate.total)} total ·{" "}
          {r.rate.inclusive ? "Taxes included" : "Check fees"}{" "}
          {r.link && (
            <a target="_blank" rel="noreferrer" href={r.link}>
              View deal ↗
            </a>
          )}
        </div>
      ))}
    </div>
  );
}

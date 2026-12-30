"use client";
import Timeline from "./Timeline";
import { useState, useRef, useEffect } from "react";
import {
  estimate,
  record,
  restore,
  swap,
  totalStep,
  type Plan,
} from "../lib/history";
import { types, type Place, type Vacation } from "../lib/travel";
import type { Hotel, Room } from "../lib/hotels";
const money = (x: number) => "₹" + x.toLocaleString("en-IN");
async function check(p: Place, t: Vacation, date: string, time: string) {
  const hotel = p.group === 0;
  const listing = !hotel && !p.table && !p.slug;
  const body = listing
    ? { kind: p.group === 1 ? "food" : "tour", destination: t.destination }
    : hotel
      ? {
          destination: t.destination,
          start: t.start,
          end: t.end,
          guests: t.guests,
          token: (p as Hotel).token,
        }
      : p.table
        ? { kind: "table", token: p.table, date, time, guests: t.guests }
        : { kind: "calendar", slug: p.slug, date };
  const res = await fetch(hotel ? "/api/hotels" : "/api/options", {
    method: "POST",
    headers: { "Content-Type": "application/json", "x-recheck": "1" },
    body: JSON.stringify(body),
    signal: AbortSignal.timeout(62000),
  });
  const data = await res.json();
  if (!res.ok || data.error || data.setup) throw Error();
  if (listing || (hotel && !(p as Hotel).token)) {
    const match: Place | undefined = (hotel ? data.hotels : data.places)?.find(
      (x: Place) => x.id === p.id,
    );
    return match
      ? {
          ok: true,
          note:
            money(estimate(match, t)) +
            " group estimate · Listed price only. Confirm availability with provider.",
        }
      : {
          ok: false,
          note: "No matching priced listing returned. Check with provider.",
        };
  }
  if (hotel) {
    const room: Room = data.rooms?.[0];
    return room
      ? {
          ok: true,
          note:
            room.provider +
            " · " +
            room.name +
            " · " +
            money(room.rate.total) +
            " total. Confirm taxes and availability.",
        }
      : { ok: false, note: "No room offers returned." };
  }
  const times = data.slots?.map((s: { time: string }) => s.time);
  return times?.length
    ? {
        ok: true,
        note:
          date +
          " · " +
          times.join(", ") +
          (p.table
            ? " · Confirm table with provider."
            : " · Scheduled departures only. Confirm seats."),
      }
    : { ok: false, note: "No times returned for " + date + "." };
}
export default function TimeMachine<T extends Plan>({
  plan,
  trip,
  choices,
  commit,
  current,
  operations = false,
}: {
  plan: T;
  trip: Vacation;
  choices: Place[][];
  commit: (value: T) => void;
  current: () => T;
  operations?: boolean;
}) {
  const [preview, view] = useState(-1),
    [busy, set] = useState(""),
    [message, say] = useState(""),
    [date, day] = useState(trip.start),
    [time, hour] = useState("19:00");
  const serial = useRef(0);
  useEffect(
    () => () => {
      serial.current++;
    },
    [],
  );
  const history = plan.history || [],
    last = history.at(-1),
    step = history[preview];
  const items = plan.ids
    .map((id) => plan.data.places.find((p) => p.id === id))
    .filter(Boolean) as Place[];
  const apply = (v: T) => {
    commit(v);
    view(-1);
    say("");
  };
  async function retry(p: Place) {
    const n = ++serial.current;
    set(p.id);
    say("");
    const result = await check(p, trip, date, time).catch(() => ({
      ok: false,
      note: "Provider unavailable. Retry or open the provider page.",
    }));
    if (n !== serial.current) return;
    set("");
    if (current() !== plan) {
      say("Plan changed. Check again.");
      return;
    }
    apply(
      record(
        plan,
        plan,
        (result.ok ? "Checked · " : "Needs review · ") + p.name,
        result.note,
      ),
    );
  }
  return (
    <section className="machine">
      <div className="placehead">
        <h3>Agent Time Machine</h3>
        <button
          disabled={busy !== "" || !(last && last.parent >= 0)}
          onClick={() => apply(restore(plan, last!.parent, true))}
        >
          Undo
        </button>
      </div>
      <p>
        Changes affect your local shortlist only. Checks read offers and may use
        search quota. Restoring a plan cannot cancel a booking.
      </p>
      {items.some((p) => p.table || p.slug) && (
        <div className="recoveryrow">
          <label>
            Activity date{" "}
            <input
              type="date"
              min={trip.start}
              max={trip.end}
              value={date}
              disabled={!!busy}
              onChange={(e) => day(e.target.value)}
            />
          </label>
          <label>
            Dining time{" "}
            <input
              type="time"
              value={time}
              disabled={!!busy}
              onChange={(e) => hour(e.target.value)}
            />
          </label>
        </div>
      )}
      {items.map((p) => {
        const rest = items.filter((x) => x.id !== p.id);
        const left =
          trip.budget -
          rest.reduce((v, x) => v + Number(plan.costs[x.id] || 0), 0);
        const options = choices[p.group].filter(
          (x) =>
            !plan.ids.includes(x.id) &&
            estimate(x, trip) > 0 &&
            estimate(x, trip) <= left,
        );
        const can = /^(rate|eat|tour)-/.test(p.id) || p.table || p.slug;
        const checked = history.findLast(
          (s) => s.note && s.label.endsWith("· " + p.name),
        );
        return (
          <div className="recoveryrow" key={p.id}>
            <div>
              <small>{types[p.group]}</small>
              <br />
              <b>{p.name}</b>
              {operations && (
                <p>
                  {plan.costs[p.id]
                    ? money(Number(plan.costs[p.id]))
                    : "Estimate missing"}{" "}
                  ·{" "}
                  <a
                    href={p.reserve || p.web || p.map}
                    target="_blank"
                    rel="noreferrer"
                  >
                    Provider ↗
                  </a>
                </p>
              )}
            </div>
            {can ? (
              <button
                disabled={
                  !!busy ||
                  (p.group !== 0 &&
                    (!date ||
                      date < trip.start ||
                      date > trip.end ||
                      (!!p.table && !time)))
                }
                onClick={() => retry(p)}
              >
                {busy === p.id
                  ? "Checking…"
                  : checked
                    ? "Retry"
                    : operations
                      ? p.table || p.slug || (p as Hotel).token
                        ? "Check live offer"
                        : "Recheck price"
                      : "Check offer"}
              </button>
            ) : (
              <a href={p.web || p.map} target="_blank" rel="noreferrer">
                Check with provider ↗
              </a>
            )}
            {rest.some((x) => !plan.costs[x.id]) ? (
              <small>Enter other estimates before replacing.</small>
            ) : (
              <select
                aria-label={"Replace " + p.name}
                disabled={!!busy || !options.length}
                value=""
                onChange={(e) => {
                  const x = options.find((o) => o.id === e.target.value);
                  if (x) apply(swap(plan, p.id, x, trip));
                }}
              >
                <option disabled value="">
                  {options.length
                    ? "Replace with…"
                    : "No priced alternatives loaded"}
                </option>
                {options.map((x) => (
                  <option key={x.id} value={x.id}>
                    {x.name} · {money(estimate(x, trip))}
                  </option>
                ))}
              </select>
            )}
            {checked && (
              <p role="status">
                {new Date(checked.time).toLocaleTimeString()} · {checked.note}
              </p>
            )}
          </div>
        );
      })}
      {message && <p>{message}</p>}
      {history.length > 0 && (
        <>
          <Timeline rows={history} index={preview} select={view} />
          {step && preview !== history.length - 1 && last && (
            <p role="status">
              Preview only · {step.label} ·{" "}
              {money(totalStep(step) - totalStep(last))} difference from current
              estimates. {step.note}
            </p>
          )}
          <label>
            Timeline · {history.length} checkpoints{" "}
            <select
              aria-label="Timeline"
              value={step ? preview : history.length - 1}
              onChange={(e) => view(+e.target.value)}
            >
              {history.map((s, i) => (
                <option key={i} value={i}>
                  {i + 1} · {new Date(s.time).toLocaleString()} · {s.label}
                </option>
              ))}
            </select>
          </label>
          <p>
            {(step || last)!.places.map((p) => p.name).join(" · ") ||
              "Empty shortlist"}{" "}
            · {money(totalStep((step || last)!))} in known estimates
          </p>
          {step && preview !== history.length - 1 && (
            <button
              className="sea"
              disabled={!!busy}
              onClick={() => apply(restore(plan, preview))}
            >
              Restore checkpoint
            </button>
          )}
        </>
      )}
    </section>
  );
}

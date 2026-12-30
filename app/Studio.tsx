"use client";
import Connect from "./Connect";
import Script from "next/script";
import { useEffect, useState } from "react";
import {
  History,
  Hotel,
  Ship,
  Pizza,
  ArrowRight,
  RotateCcw,
  GitBranch,
  Waypoints,
  Clock3,
  Settings2,
  Play,
  RefreshCw,
  ChevronRight,
  ShieldCheck,
  Undo2,
  Activity,
} from "lucide-react";
import { departure } from "../lib/provider";
import Timeline from "./Timeline";
import { partners, discover } from "../lib/partners";
import {
  sequence,
  nextTask,
  expires,
  reviewFlags,
  prices,
  total,
  validate,
  outcome,
  type Receipt,
} from "../lib/engine";

const money = (n: number) => "₹" + n.toLocaleString("en-IN");
const icons = [Hotel, Ship, Pizza];
const policies = [
  "Name, dates · ₹500 cancellation fee",
  "Name, email · Free cancellation",
  "Name · Final once prepared",
];
const models = ["Gemini", "Nemotron"];
type Selection = (string | null)[];
type Plan = {
  model: string;
  choices: Selection;
  reason: string;
  error?: string;
  ms: number;
  tokens?: number;
};
const initial = {
  tourFirst: false,
  date: "",
  id: "",
  version: 0,
  undo: [] as number[],
  items: partners.map((p) => p.sample[0]) as Selection,
  budget: 12000,
  events: [] as Receipt[],
  phase: "Preview",
  fail: true,
  source: "Sample trip",
};
const storage = "atm:trip:3";
export default function Studio() {
  const [trip, set] = useState(initial),
    [ready, loaded] = useState(false),
    [tab, view] = useState("Workflow");
  const [catalog, update] = useState(
    partners.map((p) => ({ items: p.sample, status: "Checking" })),
  );
  const [prompt, edit] = useState(
    "Plan a night in Marrow Point with a harbor tour and vegetarian pizza.",
  );
  const [provider, pick] = useState("Gemini"),
    [keys, configure] = useState<Record<string, boolean>>({});
  const [busy, wait] = useState(false),
    [plans, show] = useState<Plan[]>([]),
    [error, warn] = useState("");
  const [paused, pause] = useState(false);
  const [selected, select] = useState([true, true]),
    [active, focus] = useState(-1),
    [detail, inspect] = useState(-1);
  const { items, budget, phase, events, fail } = trip;
  const preview = phase === "Preview",
    failed = phase === "Interrupted",
    recover = phase === "Review recovery";
  const [node, openNode] = useState(-1),
    [trace, log] = useState<string[]>([]);
  const schedule = sequence(items, trip.tourFirst);
  const date = trip.date || departure(items[1]);
  const flags = reviewFlags(events, date);
  const amount = total(items),
    issue = validate(items, budget);
  const booked = events.filter((r) => r.state === "Confirmed");
  const cancelling = booked.filter((r) => selected[r.index]).reverse();
  const fee = cancelling.some((r) => !r.index) ? 500 : 0;
  const latest = (i: number) => events.filter((r) => r.index === i).at(-1);
  function scan() {
    partners.forEach(async (p, i) => {
      log((rows) => [
        ...rows.slice(-19),
        JSON.stringify({ request: p.action, site: p.origin, args: {} }),
      ]);
      const items = await discover(p).catch(() => null);
      log((rows) => [
        ...rows.slice(-19),
        JSON.stringify({ response: p.action, items }),
      ]);
      update((old) =>
        old.map((row, j) =>
          j === i
            ? {
                items: items || p.sample,
                status: items ? "Connected" : "Sample data",
              }
            : row,
        ),
      );
    });
  }
  useEffect(() => {
    try {
      const saved = localStorage.getItem(storage);
      if (saved) {
        const prior = JSON.parse(saved);
        set(prior);
        if (prior.id) {
          void send("read", prior);
        }
      }
    } catch {
      warn("Could not load the saved trip.");
    }
    loaded(true);
    scan();
    fetch("/api/workflow")
      .then((r) => r.json())
      .then(configure)
      .catch(() => warn("Provider status unavailable."));
  }, []);
  useEffect(() => {
    if (ready)
      try {
        localStorage.setItem(storage, JSON.stringify(trip));
      } catch {
        warn("Storage unavailable. Progress will not persist.");
      }
  }, [ready, trip]);
  async function send(action: string, current = trip, undo?: number[]) {
    wait(true);
    warn("");
    pause(false);
    const id = current.id || crypto.randomUUID();
    try {
      log((rows) => [
        ...rows.slice(-19),
        JSON.stringify({
          request: action,
          version: current.version,
          step:
            action === "advance"
              ? partners[
                  current.phase === "Reversing"
                    ? current.undo[0]
                    : nextTask(current.items, current.events, current.tourFirst)
                ]?.name
              : undefined,
          selections: action === "start" ? current.items : undefined,
          undo,
        }),
      ]);
      if (action === "start")
        localStorage.setItem(storage, JSON.stringify({ ...current, id }));
      const response = await fetch("/api/runs", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action,
          id,
          version: current.version,
          plan: ["start", "reject"].includes(action) ? current : undefined,
          undo,
        }),
      });
      if (!response.ok) throw Error();
      const next = await response.json();
      log((rows) => [
        ...rows,
        JSON.stringify({
          response: response.status,
          phase: next.phase,
          version: next.version,
          receipt: next.events.at(-1),
        }),
      ]);
      set(next);
      show([]);
    } catch {
      log((rows) => [...rows, "Unverified response · manual review required"]);
      if (action === "reject") {
        warn("Rejection could not be recorded. No actions started.");
        return;
      }
      pause(true);
      set({ ...current, id });
      warn(
        "Checkpoint unverified. Execution paused. Retry to check the saved state.",
      );
    } finally {
      wait(false);
      focus(-1);
    }
  }
  useEffect(() => {
    if (!ready || paused || busy || !["Running", "Reversing"].includes(phase))
      return;
    const index =
      phase === "Reversing"
        ? trip.undo[0]
        : nextTask(items, events, trip.tourFirst);
    focus(index);
    const timer = setTimeout(() => void send("advance"), 1600);
    return () => clearTimeout(timer);
  }, [trip, busy, paused, ready]);
  async function plan() {
    wait(true);
    warn("");
    show([]);
    try {
      const res = await fetch("/api/workflow", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          prompt,
          budget,
          options: catalog.map((c) => c.items),
          models: provider === "Compare both" ? models : [provider],
        }),
      });
      if (!res.ok) throw Error();
      const results: Plan[] = await res.json();
      show(results);
      if (results.length === 1 && !results[0].error)
        set({ ...trip, items: results[0].choices, source: results[0].model });
    } catch {
      warn("Check the budget and trip request, then retry.");
    } finally {
      wait(false);
    }
  }
  function change(next: Partial<typeof initial>) {
    set({ ...trip, ...next });
    show([]);
  }
  const report = outcome(events);
  const payout = report.refunded;
  const pending = report.pending > 0;
  function download() {
    const json = JSON.stringify(
      {
        simulation: true,
        currency: "INR",
        source: trip.source,
        phase,
        budget,
        planned: amount,
        date: trip.date,
        items,
        report,
        manualReview: flags,
        events,
      },
      null,
      2,
    );
    const href = URL.createObjectURL(
      new Blob([json], { type: "application/json" }),
    );
    const a = document.createElement("a");
    a.download = "marrow-point-simulation.json";
    a.href = href;
    a.click();
    setTimeout(() => URL.revokeObjectURL(href), 1000);
  }
  return (
    <>
      <header>
        <nav>
          {["Workflow", "Timeline", "Connections"].map((s, i) => {
            const Icon = [GitBranch, Clock3, Waypoints][i];
            return (
              <button
                key={s}
                className={tab === s ? "on" : ""}
                onClick={() => view(s)}
              >
                <Icon />
                {s}
              </button>
            );
          })}
        </nav>

        <span className="sim">
          <ShieldCheck />
          Simulation
        </span>
      </header>
      <main>
        <div className="headline">
          <div>
            <small>WORKSPACE &nbsp; / &nbsp; MARROW POINT</small>
            <h1>{tab === "Workflow" ? "Marrow Point getaway" : tab}</h1>
            {tab === "Workflow" && (
              <p suppressHydrationWarning>
                {trip.date || departure(items[1])} · Two demo guests ·{" "}
                {items[0] ? "One night" : "Day trip"}
              </p>
            )}
          </div>
          <button
            disabled={
              !ready ||
              busy ||
              (!paused && ["Running", "Reversing"].includes(phase))
            }
            onClick={() => {
              if (
                events.length &&
                !confirm(
                  "Start a fresh preview? The current simulation will remain in the local database.",
                )
              )
                return;
              log([]);
              openNode(-1);
              set(initial);
              pause(false);
              pick("Gemini");
              edit(
                "Plan a night in Marrow Point with a harbor tour and vegetarian pizza.",
              );
              show([]);
              select([true, true]);
              inspect(-1);
              view("Workflow");
              warn("");
            }}
          >
            <RotateCcw />
            Reset trip
          </button>
        </div>
        {["Running", "Reversing", "Paused"].includes(phase) && !paused && (
          <button
            className="wide"
            disabled={busy}
            onClick={() => send(phase === "Paused" ? "resume" : "pause")}
          >
            {phase === "Paused" ? "Resume workflow" : "Pause workflow"}
          </button>
        )}
        {phase === "Declined" && (
          <p role="status">
            Plan rejected and recorded. No reservations made. Reset trip to
            start again.
          </p>
        )}
        {(flags.length > 0 || paused) && (
          <div className="inset" role="status">
            <b>Manual review</b>
            {paused && (
              <p>
                Verify the last request before continuing. Do not create another
                reservation.
              </p>
            )}
            {flags.map((x) => (
              <p key={x}>{x}</p>
            ))}
          </div>
        )}
        {error && <p className="bad">{error}</p>}
        {paused && (
          <button onClick={() => send(trip.version ? "read" : "start")}>
            Retry checkpoint
          </button>
        )}
        {tab === "Connections" ? (
          <section>
            <h2>Model providers</h2>
            {models.map((m) => (
              <div className="row" key={m}>
                <Activity />
                {m}
                <span>{keys[m] ? "Key configured" : "Key missing"}</span>
              </div>
            ))}
            <p>
              Add GEMINI_API_KEY and NVIDIA_API_KEY to .env.local and restart
              the server. Keys stay on the server. Only the request, budget and
              listing names go to your chosen provider.
            </p>
            <Connect />
            <h2>Partner websites</h2>
            {partners.map((p, i) => (
              <div key={p.name} className="row">
                <div>
                  <a href={p.origin} target="_blank" rel="noreferrer">
                    {p.name} ↗
                  </a>
                  <p>{catalog[i].items.join(" · ")}</p>
                  <code>{p.action}</code>
                </div>
                <span>{catalog[i].status}</span>
              </div>
            ))}
            <button onClick={scan}>
              <RefreshCw />
              Reconnect
            </button>
          </section>
        ) : tab === "Timeline" ? (
          <section>
            <div className="bar">
              <h2>Execution checkpoints</h2>
              <small>
                {trip.version ? "SQLite · v" + trip.version : "Preview"}
              </small>
            </div>
            {events.length > 0 && (
              <div className="inset">
                <b>
                  Inspect checkpoint {detail < 0 ? events.length : detail + 1}{" "}
                  of {events.length}
                </b>
                <Timeline
                  rows={events.map((e) => ({
                    time: e.time,
                    label: partners[e.index].name + " · " + e.state,
                  }))}
                  index={detail}
                  select={inspect}
                  sliderLabel="Inspect checkpoint"
                />
                {(failed || recover) &&
                  detail >= 0 &&
                  events
                    .slice(detail + 1)
                    .some((e) => e.state === "Confirmed") && (
                    <button
                      className="wide"
                      onClick={() => {
                        select(
                          [0, 1].map((i) =>
                            events
                              .slice(detail + 1)
                              .some(
                                (e) => e.index === i && e.state === "Confirmed",
                              ),
                          ),
                        );
                        change({ phase: "Review recovery" });
                        view("Workflow");
                      }}
                    >
                      Review cancellations after checkpoint {detail + 1}
                    </button>
                  )}
                <p>
                  Planned {money(amount)} · Confirmed at this point{" "}
                  {money(
                    events
                      .slice(0, detail < 0 ? events.length : detail + 1)
                      .filter(
                        (r, i, a) =>
                          r.state === "Confirmed" &&
                          !a.slice(i + 1).some((v) => v.index === r.index),
                      )
                      .reduce((s, e) => s + prices[e.index], 0),
                  )}
                </p>
              </div>
            )}
            <p>
              Inspect a saved step without changing the trip. All receipts are
              simulated.
            </p>
            {!events.length && (
              <button onClick={() => view("Workflow")}>
                Review the trip first <ArrowRight />
              </button>
            )}
            {events.map((e, j) => (
              <div key={j}>
                <button
                  className={detail === j ? "row wide on" : "row wide"}
                  onClick={() => inspect(j === detail ? -1 : j)}
                >
                  <code>{new Date(e.time).toLocaleTimeString()}</code>
                  {partners[e.index].name}
                  <span>{e.state}</span>
                  <ChevronRight />
                </button>
                {detail === j && (
                  <div className="inset">
                    {items[e.index]} ·{" "}
                    {money(e.state === "Rejected" ? 0 : prices[e.index])} ·{" "}
                    {e.ref}
                    <p className="proof">
                      Partner lookup · {e.providerStatus || "Legacy simulation"}
                    </p>
                    <p>At this checkpoint</p>
                    {events
                      .slice(0, j + 1)
                      .filter(
                        (r, k, a) =>
                          !a.slice(k + 1).some((v) => v.index === r.index),
                      )
                      .map((r) => (
                        <p key={r.index}>
                          {partners[r.index].name} — {r.state}
                        </p>
                      ))}
                  </div>
                )}
              </div>
            ))}
          </section>
        ) : (
          <>
            <div className="journey" aria-label="Progress">
              {["Preview", "Execute", "Review", "Report"].map((step, i) => {
                const stage = preview
                  ? 0
                  : phase === "Running"
                    ? 1
                    : failed || recover || phase === "Reversing"
                      ? 2
                      : 3;
                return (
                  <div
                    key={step}
                    className={
                      i === stage ? "current" : i < stage ? "passed" : ""
                    }
                  >
                    <b>{i < stage ? "✓" : "0" + (i + 1)}</b>
                    {step}
                  </div>
                );
              })}
            </div>
            <div className="grid">
              <div className="left">
                <section className="map">
                  <div className="bar">
                    <h2>
                      <Waypoints />
                      Agent network
                    </h2>
                    <small>
                      {catalog.filter((c) => c.status === "Connected").length}/3
                      CONNECTED
                    </small>
                  </div>
                  <div className="root">
                    <History />
                    {trip.source === "Gemini" || trip.source === "Nemotron"
                      ? trip.source
                      : "Trip planner"}
                  </div>
                  <svg
                    viewBox="0 0 600 70"
                    preserveAspectRatio="none"
                    className={
                      phase === "Reversing" ? "wires reverse" : "wires"
                    }
                  >
                    {[
                      "M300 0 C300 50 100 8 100 70",
                      "M300 0 V70",
                      "M300 0 C300 50 500 8 500 70",
                    ].map((d, i) => (
                      <path
                        key={d}
                        d={d}
                        className={
                          active === i ? "pulse" : items[i] ? "enabled" : ""
                        }
                      />
                    ))}
                  </svg>
                  <div className="nodes">
                    {partners.map((p, i) => {
                      const Icon = icons[i];
                      return (
                        <div
                          key={i}
                          className={
                            active === i
                              ? "lit"
                              : latest(i)?.providerStatus || ""
                          }
                        >
                          <button
                            className="inspectPartner"
                            aria-label={"Inspect " + p.name}
                            aria-pressed={node === i}
                            onClick={() => openNode(node === i ? -1 : i)}
                          >
                            <i>
                              <Icon />
                            </i>
                            <strong>
                              {["Guesthouse", "Harbor Tours", "Little Oven"][i]}
                            </strong>
                            <small>
                              {active === i
                                ? phase === "Reversing"
                                  ? "Cancelling…"
                                  : "Verifying…"
                                : latest(i)?.state ||
                                  (!items[i] ? "Skipped" : catalog[i].status)}
                            </small>
                          </button>
                        </div>
                      );
                    })}
                  </div>
                  {node >= 0 && (
                    <div className="inset">
                      <b>{partners[node].name}</b>
                      <p>
                        {partners[node].origin} · {catalog[node].status}
                      </p>
                      <code>{partners[node].action}</code>
                      <p>{catalog[node].items.join(" · ")}</p>
                      <p>
                        {items[node] || "Skipped"} ·{" "}
                        {latest(node)?.ref || "No receipt"}
                      </p>
                    </div>
                  )}
                  <details>
                    <summary>
                      Live requests and responses ({trace.length})
                    </summary>
                    <div aria-live="polite" className="wirelog">
                      {trace
                        .slice()
                        .reverse()
                        .map((line, i) => (
                          <code key={i}>{line}</code>
                        ))}
                    </div>
                  </details>
                </section>
                <section>
                  <div className="bar">
                    <h2>
                      <GitBranch />
                      Execution plan
                    </h2>
                    <small>{trip.source}</small>
                  </div>
                  {preview && (
                    <label>
                      Service order
                      <select
                        aria-label="Service order"
                        disabled={busy}
                        value={trip.tourFirst ? "tour" : "room"}
                        onChange={(e) =>
                          change({ tourFirst: e.target.value === "tour" })
                        }
                      >
                        <option value="room">Stay first</option>
                        <option value="tour">Tour first</option>
                      </select>
                    </label>
                  )}
                  <p>
                    {schedule.map((x) => partners[x.index].name).join(" → ")}
                  </p>
                  {partners.map((p, i) => {
                    const Icon = icons[i];
                    return (
                      <div className="row" key={i}>
                        <Icon />
                        <div className="grow">
                          <select
                            aria-label={p.name}
                            disabled={!preview || busy}
                            value={items[i] || ""}
                            onChange={(e) =>
                              change({
                                items: items.map((x, j) =>
                                  j === i ? e.target.value || null : x,
                                ),
                                source: "Edited plan",
                              })
                            }
                          >
                            <option value="">Skip {p.name}</option>
                            {[...new Set([...catalog[i].items, items[i]])].map(
                              (x) => x && <option key={x}>{x}</option>,
                            )}
                          </select>
                          <p>{items[i] ? policies[i] : "No data shared"}</p>
                          {items[i] && (
                            <>
                              <p>
                                {i === 2
                                  ? "Order final on confirmation"
                                  : "Cancel before " +
                                    date +
                                    " 00:00 UTC · simulation"}
                              </p>
                              <p>
                                Requires{" "}
                                {schedule
                                  .find((x) => x.index === i)
                                  ?.requires.map((j) => partners[j].name)
                                  .join(" + ") || "no earlier confirmation"}
                              </p>
                            </>
                          )}
                        </div>
                        <div className="right">
                          {items[i] ? money(prices[i]) : "—"}
                          <p
                            className={
                              latest(i)?.state === "Rejected" ? "bad" : ""
                            }
                          >
                            {active === i
                              ? "Processing…"
                              : latest(i)?.state || ""}
                          </p>
                        </div>
                      </div>
                    );
                  })}
                  <button className="flat" onClick={() => view("Timeline")}>
                    <Clock3 />
                    {events.length} checkpoints <ChevronRight />
                  </button>
                </section>
              </div>
              <aside>
                {preview && (
                  <section>
                    <h2>
                      <Settings2 />
                      Trip request
                    </h2>
                    <textarea
                      aria-label="Trip request"
                      maxLength={600}
                      value={prompt}
                      disabled={busy}
                      onChange={(e) => {
                        edit(e.target.value);
                        show([]);
                      }}
                    />
                    <div className="bar">
                      <select
                        aria-label="Provider"
                        disabled={busy}
                        value={provider}
                        onChange={(e) => {
                          pick(e.target.value);
                          show([]);
                        }}
                      >
                        {[...models, "Compare both"].map((m) => (
                          <option key={m}>{m}</option>
                        ))}
                      </select>
                      <button
                        disabled={busy || prompt.trim().length < 3}
                        onClick={plan}
                      >
                        {busy ? "Planning…" : "Generate"}
                        <ArrowRight />
                      </button>
                    </div>
                    <p>
                      {(provider === "Compare both"
                        ? models
                        : [provider]
                      ).every((m) => keys[m])
                        ? "Sends your request, limit and listings to selected APIs."
                        : "API keys missing. Try the sample plan or configure providers in Connections."}
                    </p>
                    {plans.map((p) => (
                      <div key={p.model} className="inset">
                        <b>{p.model}</b>
                        {p.error ? (
                          <p>{p.error}</p>
                        ) : (
                          <>
                            <p>{p.reason}</p>
                            <p>{p.choices.filter(Boolean).join(" · ")}</p>
                            <p>
                              {money(total(p.choices))} · {p.ms} ms{" "}
                              {p.tokens ? " · " + p.tokens + " tokens" : ""}
                            </p>
                            <button
                              disabled={trip.source === p.model}
                              onClick={() =>
                                change({ items: p.choices, source: p.model })
                              }
                            >
                              {trip.source === p.model
                                ? "In preview"
                                : "Use plan"}
                            </button>
                          </>
                        )}
                      </div>
                    ))}
                  </section>
                )}
                <section aria-live="polite">
                  <div className="bar">
                    <h2>{preview ? "Budget review" : phase}</h2>
                    <small>INR</small>
                  </div>
                  <div className="amount">
                    {money(amount)} <span>planned</span>
                  </div>
                  <progress value={amount} max={Math.max(1, budget)} />
                  <label>
                    Spending limit{" "}
                    {preview ? (
                      <input
                        aria-label="Spending limit"
                        type="number"
                        value={budget || ""}
                        disabled={busy}
                        onChange={(e) =>
                          change({ budget: Number(e.target.value) })
                        }
                      />
                    ) : (
                      money(budget)
                    )}
                  </label>
                  {preview ? (
                    <>
                      {issue ? (
                        <p className="bad">{issue}</p>
                      ) : (
                        <p>{money(budget - amount)} remaining</p>
                      )}
                      {catalog.some(
                        (c, i) => items[i] && c.status !== "Connected",
                      ) && (
                        <p className="bad">
                          Connect selected partners to run. See Connections.
                        </p>
                      )}
                      <label className="toggle">
                        <input
                          type="checkbox"
                          checked={fail}
                          disabled={!items[2]}
                          onChange={() => change({ fail: !fail })}
                        />
                        Simulate dinner rejection
                      </label>
                      <button
                        className="primary wide"
                        disabled={
                          !!issue ||
                          busy ||
                          !ready ||
                          paused ||
                          catalog.some(
                            (c, i) => items[i] && c.status !== "Connected",
                          )
                        }
                        onClick={() => send("start")}
                      >
                        <Play />
                        Approve & run simulation
                      </button>
                      <button
                        className="wide"
                        disabled={busy || !ready || paused}
                        onClick={() => send("reject")}
                      >
                        Reject plan
                      </button>
                    </>
                  ) : (
                    <>
                      {failed && (
                        <>
                          <p className="bad">
                            Restaurant closed. No dinner charge.
                          </p>
                          <p>
                            {booked.length} confirmed reservations. Choose which
                            ones to keep.
                          </p>
                          {!!booked.length && (
                            <button
                              className="primary wide"
                              onClick={() =>
                                change({ phase: "Review recovery" })
                              }
                            >
                              <Undo2 />
                              Review recovery
                            </button>
                          )}
                          <button
                            className="wide"
                            disabled={busy || paused}
                            onClick={() => send("keep")}
                          >
                            {booked.length ? "Keep reservations" : "Close run"}
                          </button>
                        </>
                      )}
                      {recover && (
                        <>
                          <p>
                            Choose reservations to cancel. Unchecked
                            reservations stay confirmed.
                          </p>
                          {booked.map((r) => (
                            <label className="toggle" key={r.index}>
                              <input
                                type="checkbox"
                                checked={selected[r.index]}
                                onChange={() =>
                                  select(
                                    selected.map((b, i) =>
                                      i === r.index ? !b : b,
                                    ),
                                  )
                                }
                              />
                              {items[r.index]}
                            </label>
                          ))}
                          <p>
                            Fees {money(fee)} · Expected refund{" "}
                            {money(
                              cancelling.reduce(
                                (s, r) => s + prices[r.index],
                                0,
                              ) - fee,
                            )}
                          </p>
                          <button
                            className="primary wide"
                            disabled={
                              !cancelling.length ||
                              busy ||
                              paused ||
                              Date.now() >= expires(date)
                            }
                            onClick={() => {
                              void send(
                                "reverse",
                                trip,
                                cancelling.map((r) => r.index),
                              );
                            }}
                          >
                            Approve cancellations
                          </button>
                          <button
                            className="wide"
                            onClick={() => change({ phase: "Interrupted" })}
                          >
                            Back
                          </button>
                        </>
                      )}
                      {["Complete", "Closed", "Recovered"].includes(phase) && (
                        <>
                          <div className="summary">
                            <small>VERIFIED PARTNER RECORDS</small>
                            {items.map(
                              (name, i) =>
                                name && (
                                  <div key={i}>
                                    <span>{latest(i)?.ref}</span>{" "}
                                    <b>{latest(i)?.providerStatus}</b>
                                  </div>
                                ),
                            )}
                          </div>
                          <p>Simulated outcome</p>
                          {[
                            ["Reservations kept", report.retained],
                            ["Refunded", report.refunded],
                            ["Pending refund", report.pending],
                            ["Fees", report.fees],
                            [
                              "Net spend after refunds",
                              report.retained + report.fees,
                            ],
                          ].map(([l, v]) => (
                            <label key={l}>
                              {l}
                              <b>{money(Number(v))}</b>
                            </label>
                          ))}
                          {pending && (
                            <p>
                              Follow up with the guesthouse to verify the
                              pending refund.
                            </p>
                          )}
                          <button
                            className="wide"
                            onClick={() => view("Timeline")}
                          >
                            View receipts <ArrowRight />
                          </button>
                          <button className="flat" onClick={download}>
                            Download simulation report ↓
                          </button>
                        </>
                      )}
                    </>
                  )}
                  <p>
                    Local demo reservations for fictional guests. INR prices,
                    fees and refunds are simulated. No payments.
                  </p>
                </section>
              </aside>
            </div>
          </>
        )}
        <div hidden id="trip-summary">
          {JSON.stringify({
            summary: {
              simulation: true,
              phase,
              budget,
              planned: amount,
              remaining: budget - amount,
              services: items.map((name, i) =>
                name
                  ? {
                      name,
                      amount: prices[i],
                      terms: policies[i],
                      state: latest(i)?.state || "Planned",
                    }
                  : null,
              ),
            },
            recovery: {
              refunded: payout,
              pending: report.pending,
              feesCharged: report.fees,
              eligible: booked
                .filter(
                  (r) => r.index < 2 && latest(r.index)?.state === "Confirmed",
                )
                .map((r) => ({
                  service: items[r.index],
                  fee: r.index === 0 ? 500 : 0,
                  expectedRefund: prices[r.index] - (r.index === 0 ? 500 : 0),
                })),
            },
          })}
        </div>
        <details className="guide">
          <summary>
            Ask the trip guide <small>OPEN AGENTIC WEB</small>
          </summary>
          <p>
            Read-only assistant for the current trip and refund estimates. This
            optional browser runtime uses a separate visitor key. The planner
            above uses server keys. Only use sample data.
          </p>
          <div id="trip-guide" />
        </details>
        <Script src="/mount.js" type="module" strategy="afterInteractive" />
      </main>
    </>
  );
}

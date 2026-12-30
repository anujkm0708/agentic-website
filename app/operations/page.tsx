"use client";
import { useEffect, useState, useRef } from "react";
import {
  names,
  fields,
  needs,
  blocked,
  defaults,
  faults,
  summary,
  batch,
  type Job,
  type Policy,
} from "../../lib/ops";
import { partners } from "../../lib/partners";
import "./ops.css";
import Timeline from "../Timeline";
import TravelRun from "./TravelRun";
const money = (x: number) => "₹" + x.toLocaleString("en-IN");
const rate = (a: number, b: number) =>
  b ? Math.round((a * 100) / b) + "%" : "—";
const terminal = ["Complete", "Stopped", "Recovered"];
const flags = ["Approval", "Price approval", "Final approval", "Needs review"];
type Store = {
  studio: {
    id: string;
    phase: string;
    date: string;
    source: string;
    items: string[];
    budget: number;
    events: { ref: string; state: string }[];
  }[];
  jobs: Job[];
  rules: Policy[];
  usage: { model: string; calls: number; tokens: number; ms: number }[];
};
export default function Operations() {
  const [data, set] = useState<Store>({
      studio: [],
      jobs: [],
      rules: defaults(),
      usage: [],
    }),
    [error, warn] = useState(""),
    [busy, wait] = useState(false),
    [filter, choose] = useState("All"),
    [q, search] = useState(""),
    [tab, view] = useState("Workflows"),
    [id, select] = useState(""),
    [title, name] = useState("Marrow Point getaway"),
    [budget, limit] = useState(12000),
    [fault, simulate] = useState(faults[0]),
    [links, discover] = useState<string[]>([]);
  const { jobs, rules } = data;
  const [term, find] = useState(""),
    [stage, stageFilter] = useState("All");
  const visible = jobs.filter(
    (j) =>
      (filter === "All" ||
        (filter === "Attention" && flags.includes(j.phase)) ||
        (filter === "Failed" && j.hadFailure) ||
        j.phase === filter) &&
      [j.title, j.id, j.date, j.fault, ...j.tasks.map((t) => names[t.agent])]
        .join(" ")
        .toLowerCase()
        .includes(q.toLowerCase()),
  );
  const j = visible.find((j) => j.id === id) || visible[0];
  const calls = jobs.flatMap((x) => x.log);
  const complete = jobs.filter((x) => x.phase === "Complete").length;
  const failed = jobs.filter((x) => x.hadFailure).length;
  const resolved = jobs.filter(
    (x) => x.hadFailure && ["Complete", "Recovered"].includes(x.phase),
  ).length;
  const pending = jobs.filter((x) => flags.includes(x.phase)).length;
  const mean = calls.length
    ? calls.reduce((s, x) => s + x.ms, 0) / calls.length
    : 500;
  const serial = useRef(0);
  async function send(action: string, extra: object = {}) {
    const ticket = ++serial.current;
    if (action !== "list") {
      wait(true);
      warn("");
    }
    try {
      const res = await fetch("/api/operations", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action,
          ...(j && !["create", "list", "policy"].includes(action)
            ? { id: j.id, version: j.version }
            : {}),
          ...extra,
        }),
      });
      if (action === "pdf" && res.ok) {
        const a = document.createElement("a");
        a.href = URL.createObjectURL(await res.blob());
        a.download = "recovery-report.pdf";
        a.click();
        setTimeout(() => URL.revokeObjectURL(a.href), 2000);
        return;
      }
      const result = await res.json();
      if (ticket !== serial.current) return;
      if (!res.ok) throw Error(result.error);
      set(result);
      if (["create", "replay"].includes(action)) {
        select(result.jobs[0].id);
        choose("All");
        search("");
        view("Workflows");
      }
    } catch (e) {
      warn(e instanceof Error ? e.message : "Refresh and try again");
    } finally {
      if (ticket === serial.current) wait(false);
    }
  }
  useEffect(() => {
    void send("list");
    if (location.hash === "#travel") view("Real trip");
  }, []);
  useEffect(() => {
    if (busy) return;
    const t = setInterval(() => void send("list"), 8000);
    return () => clearInterval(t);
  }, [busy]);
  async function scan() {
    const origins = new Set<string>();
    const checked: string[] = [];
    const pending = partners
      .filter((_, i) => !blocked(rules[i], i, 0))
      .map((p) => p.origin);
    while (pending.length) {
      const origin = pending.shift()!;
      if (origins.has(origin)) continue;
      origins.add(origin);
      try {
        const manifest = await (
          await fetch(origin + "/agent-manifest.json", {
            credentials: "omit",
            redirect: "error",
            signal: AbortSignal.timeout(4000),
          })
        ).json();
        const match = partners.findIndex((x) => x.origin === origin);
        const ok = manifest.actions?.agentTools?.includes(
          partners[match].action,
        );
        checked.push(
          origin +
            " · " +
            (ok
              ? "Compatible · " + partners[match].action
              : "Missing required action"),
        );
        for (const u of manifest.allowed_peers || []) {
          const i = partners.findIndex((p) => p.origin === u);
          if (i >= 0 && !blocked(rules[i], i, 0)) pending.push(u);
          else if (
            typeof u === "string" &&
            !checked.includes(u + " · Discovered, awaiting permission")
          )
            checked.push(u + " · Discovered, awaiting permission");
        }
      } catch {
        checked.push(origin + " · Unavailable");
      }
    }
    discover(
      checked.length ? checked : ["Trust a demo partner before discovery."],
    );
  }
  const trustKey = rules.map((r, i) => blocked(r, i, 0)).join("|");
  useEffect(() => {
    if (tab === "Permissions") void scan();
  }, [tab, trustKey]);
  function rule(i: number, change: Partial<Policy>) {
    void send("policy", {
      rules: rules.map((x, k) => (k === i ? { ...x, ...change } : x)),
    });
  }
  const run = (action: string) => send(action, { consent: true });
  const count = jobs.filter((x) => x.phase === "Running").length;
  return (
    <main className="ops">
      <div className="ophead">
        <div>
          <h1>Operations</h1>
          {tab === "Real trip" ? (
            <p>Travel planner · Live provider checks · Local changes</p>
          ) : (
            <p>Local simulations · Two fictional guests · No real charges</p>
          )}
        </div>
        {tab !== "Real trip" && (
          <button
            onClick={() => {
              choose("Attention");
              view("Workflows");
              search("");
            }}
            aria-live="polite"
          >
            {pending} need attention
          </button>
        )}
      </div>
      {tab !== "Real trip" && (
        <div className="metrics">
          {[
            ["Running", count],
            ["Completed", complete],
            ["Had failures", failed],
            ["Success", rate(complete, jobs.length)],
            ["Recovery", rate(resolved, failed)],
          ].map(([k, v]) => (
            <div key={k}>
              {k}
              <strong>{v}</strong>
            </div>
          ))}
        </div>
      )}
      <div className="buttons">
        {[
          "Workflows",
          "Real trip",
          "New simulation",
          "Permissions",
          "Performance",
          "Studio archive",
        ].map((t) => (
          <button
            key={t}
            aria-pressed={tab === t}
            onClick={() => {
              view(t);
              history.replaceState(
                null,
                "",
                t === "Real trip" ? "#travel" : location.pathname,
              );
            }}
          >
            {t}
          </button>
        ))}
      </div>
      {error && (
        <p role="alert" className="bad">
          {error}
        </p>
      )}
      {tab === "Real trip" && <TravelRun />}
      {tab === "New simulation" && (
        <section>
          <h2>Plan a simulation</h2>
          <p>
            Stay and tour run together. Dinner is final and needs separate
            approval. The two bookings plus dinner cost ₹11,000.
          </p>
          <label>
            Trip name
            <input
              value={title}
              maxLength={64}
              onChange={(e) => name(e.target.value)}
            />
          </label>
          <label>
            Budget (₹)
            <input
              type="number"
              value={budget || ""}
              onChange={(e) => limit(+e.target.value)}
            />
          </label>
          <label>
            Test scenario
            <select value={fault} onChange={(e) => simulate(e.target.value)}>
              {faults.map((f) => (
                <option key={f}>{f}</option>
              ))}
            </select>
          </label>
          {!title.trim() ||
          !Number.isInteger(budget) ||
          budget < 11000 ||
          budget > 1000000 ? (
            <p>
              Enter a trip name and a whole rupee budget between ₹11,000 and
              ₹10,00,000.
            </p>
          ) : (
            <button
              className="primary"
              disabled={busy}
              onClick={() => send("create", { title, budget, fault })}
            >
              Create preview
            </button>
          )}
        </section>
      )}
      {tab === "Permissions" && (
        <>
          <section>
            <h2>Operations permissions</h2>
            <p>
              Changes save immediately for future calls in this dashboard. Trust
              grants access to the selected demo fields. Revoking cannot recall
              data already sent. Backup providers run locally.
            </p>
            <button onClick={scan}>Discover trusted sites</button>
            {links.map((x) => (
              <p key={x}>{x}</p>
            ))}
          </section>
          <div className="policies">
            {rules.map((r, i) => (
              <section key={i}>
                <h2>{names[i]}</h2>
                <p>
                  {blocked(r, i, 0) || "Allowed"} · Required{" "}
                  {needs[i % 3].map((k) => fields[k]).join(", ")}
                </p>
                <fieldset disabled={busy}>
                  <label>
                    Enabled
                    <input
                      type="checkbox"
                      checked={r.enabled}
                      onChange={() => rule(i, { enabled: !r.enabled })}
                    />
                  </label>
                  <label>
                    Trusted
                    <input
                      type="checkbox"
                      checked={r.trusted}
                      onChange={() =>
                        rule(i, { trusted: !r.trusted, until: 0 })
                      }
                    />
                  </label>
                  <label>
                    Agent limit ₹
                    <input
                      key={r.limit}
                      type="number"
                      min={0}
                      max={1000000}
                      defaultValue={r.limit}
                      onBlur={(e) => {
                        if (+e.target.value !== r.limit)
                          rule(i, { limit: +e.target.value });
                      }}
                    />
                  </label>
                  {fields.map((f, k) => (
                    <label key={f}>
                      {f}
                      <input
                        type="checkbox"
                        checked={r.allow[k]}
                        onChange={() =>
                          rule(i, {
                            allow: r.allow.map((a, b) => (b === k ? !a : a)),
                          })
                        }
                      />
                    </label>
                  ))}
                  {r.until > 0 && (
                    <p>Expires {new Date(r.until).toLocaleString()}</p>
                  )}
                  <div className="buttons">
                    <button
                      onClick={() =>
                        rule(i, { trusted: true, until: Date.now() + 900000 })
                      }
                    >
                      Allow 15 min
                    </button>
                    <button
                      onClick={() => rule(i, { trusted: false, until: 0 })}
                    >
                      Revoke
                    </button>
                  </div>
                </fieldset>
              </section>
            ))}
          </div>
        </>
      )}
      {tab === "Studio archive" && (
        <section>
          <h2>Recovery studio history</h2>
          <div className="buttons">
            <input
              type="search"
              placeholder="Search past studio trips"
              aria-label="Studio history"
              value={term}
              onChange={(e) => find(e.target.value)}
            />
            <select
              value={stage}
              aria-label="Studio phase"
              onChange={(e) => stageFilter(e.target.value)}
            >
              {["All", ...new Set(data.studio.map((s) => s.phase))].map((x) => (
                <option key={x}>{x}</option>
              ))}
            </select>
          </div>
          {data.studio
            .filter(
              (s) =>
                (stage === "All" || s.phase === stage) &&
                JSON.stringify(s).toLowerCase().includes(term.toLowerCase()),
            )
            .map((s) => (
              <details className="stat" key={s.id}>
                <summary>
                  {s.phase} · {s.date} · {s.source} · {s.id.slice(0, 8)}
                </summary>
                <p>
                  {s.items.filter(Boolean).join(" · ")} · {money(s.budget)}
                </p>
                {s.events.map((e, i) => (
                  <p key={i}>
                    {e.state} · {e.ref}
                  </p>
                ))}
              </details>
            ))}
        </section>
      )}
      {tab === "Performance" && (
        <section>
          <h2>Partner comparison</h2>
          <p>
            Success counts completed runs over all previews. Recovery counts
            failed runs later completed or reversed. Times include status
            checks.
          </p>
          {names.map((n, i) => {
            const a = calls.filter((l) => l.agent === i);
            return (
              <div className="stat" key={n}>
                <b>{n}</b> · {a.length} calls ·{" "}
                {a.length
                  ? Math.round(a.reduce((s, l) => s + l.ms, 0) / a.length) +
                    " ms average"
                  : "No readings"}{" "}
                ·{" "}
                {
                  a.filter((l) =>
                    ["Unverified", "Unavailable", "rejected"].includes(
                      l.response,
                    ),
                  ).length
                }{" "}
                issues
              </div>
            );
          })}
          <h2>Studio model usage</h2>
          {data.usage.length ? (
            data.usage.map((u) => (
              <p key={u.model}>
                {u.model} · {u.calls} valid plans · {u.tokens ?? "Unreported"}{" "}
                tokens · {u.ms} ms average
              </p>
            ))
          ) : (
            <p>Generate a plan in the studio to record usage.</p>
          )}
        </section>
      )}
      {tab === "Workflows" && (
        <>
          <div className="buttons">
            <input
              type="search"
              aria-label="Search workflows"
              placeholder="Search trips and agents"
              value={q}
              onChange={(e) => search(e.target.value)}
            />
            <select
              aria-label="Filter workflows"
              value={filter}
              onChange={(e) => choose(e.target.value)}
            >
              {[
                "All",
                "Attention",
                "Failed",
                "Running",
                ...flags,
                ...terminal,
              ].map((f) => (
                <option key={f}>{f}</option>
              ))}
            </select>
          </div>
          <div className="workspace">
            <div>
              {visible.map((x) => (
                <button
                  className="triprow"
                  key={x.id}
                  onClick={() => select(x.id)}
                  aria-pressed={j?.id === x.id}
                >
                  {x.title}
                  <small>
                    {x.phase} · {new Date(x.created).toLocaleString()}
                  </small>
                </button>
              ))}
            </div>
            {!j ? (
              <section>
                <h2>No matching workflows</h2>
                <p>
                  Open Permissions to trust your demo partners, then create a
                  simulation. Try Lost tour response to practice a safe retry.
                </p>
                <button onClick={() => view("New simulation")}>
                  Plan a trip
                </button>
              </section>
            ) : (
              <section>
                <h2>{j.title}</h2>
                {busy && <p role="status">Working…</p>}
                <p role="status">
                  {j.phase} · {j.fault} · {j.date}
                </p>
                <p>
                  {money(summary(j).planned)} of {money(j.budget)} · Estimated
                  processing {Math.ceil((mean * 6) / 1000)} s excluding
                  approvals
                </p>
                {j.tasks.map((t, i) => (
                  <div className="stat" key={i}>
                    <b>{names[t.agent]}</b> · {money(t.cost)} · {t.state}
                    <p>
                      {t.item} {t.ref} · Allowed fields{" "}
                      {fields
                        .filter((_, k) => rules[t.agent].allow[k])
                        .join(", ") || "none"}
                    </p>
                    {["Pending", "Failed", "Unknown"].includes(t.state) &&
                      blocked(rules[t.agent], t.agent, t.cost) && (
                        <button onClick={() => view("Permissions")}>
                          {blocked(rules[t.agent], t.agent, t.cost)} →
                        </button>
                      )}
                    {t.state === "Failed" && j.phase === "Needs review" && (
                      <button
                        disabled={busy}
                        onClick={() => send("replace", { index: i })}
                      >
                        Replace with {names[i + 3]}
                      </button>
                    )}
                  </div>
                ))}
                <p>
                  Confirmed {money(summary(j).held)} · Fees{" "}
                  {money(summary(j).fee)} · Pending {money(summary(j).pending)}{" "}
                  · Refunded {money(summary(j).refunded)}
                </p>
                {j.phase === "Price approval" && (
                  <p role="alert">
                    Dinner increased from ₹1,000 to ₹1,500. New total ₹11,500.
                  </p>
                )}
                {j.phase === "Needs review" && (
                  <p>
                    Retry checks existing records first. Unknown outcomes
                    require reconciliation before replacement.
                  </p>
                )}
                <fieldset
                  disabled={busy || j.phase === "Running"}
                  className="buttons"
                >
                  {j.phase === "Approval" && (
                    <button className="primary" onClick={() => run("approve")}>
                      Approve partner requests
                    </button>
                  )}
                  {j.phase === "Final approval" && (
                    <button className="primary" onClick={() => run("final")}>
                      Confirm irreversible dinner
                    </button>
                  )}
                  {j.phase === "Needs review" && (
                    <button onClick={() => run("retry")}>
                      Verify and retry
                    </button>
                  )}
                  {j.phase === "Price approval" && (
                    <button onClick={() => run("price")}>
                      Approve extra ₹500
                    </button>
                  )}
                  {!terminal.includes(j.phase) &&
                    !j.tasks.some((t) => t.state === "Unknown") && (
                      <button onClick={() => send("stop")}>
                        Stop pending actions
                      </button>
                    )}
                  {[
                    "Needs review",
                    "Final approval",
                    "Price approval",
                    "Stopped",
                  ].includes(j.phase) &&
                    j.tasks.some((t) => t.state === "Confirmed") &&
                    !j.tasks.some((t) => t.state === "Unknown") && (
                      <button onClick={() => run("cancel")}>
                        Cancel confirmed bookings · ₹500 room fee
                      </button>
                    )}
                  <button onClick={() => send("replay")}>
                    Replay as new preview
                  </button>
                  <button onClick={() => send("pdf")}>Download PDF</button>
                </fieldset>
                <Trace key={j.id} job={j} />
                <details>
                  <summary>
                    Tool calls and data sharing ({j.log.length})
                  </summary>
                  {j.log.map((l, i) => (
                    <pre key={i}>
                      {JSON.stringify({ ...l, agent: names[l.agent] }, null, 2)}
                    </pre>
                  ))}
                </details>
              </section>
            )}
          </div>
        </>
      )}
    </main>
  );
}

function Trace({ job }: { job: Job }) {
  const [i, select] = useState(-1);
  const entry = job.log[i] || job.log.at(-1);
  if (!entry) return null;
  return (
    <>
      <Timeline
        rows={job.log.map((e) => ({
          time: e.time,
          label: names[e.agent] + " · " + e.tool,
        }))}
        index={i}
        select={select}
      />
      <p>
        {names[entry.agent]} · {entry.tool} · {entry.ms} ms · {entry.response}
      </p>
    </>
  );
}

import { DatabaseSync } from "node:sqlite";
import { z } from "zod";
import {
  base,
  blocked,
  defaults,
  fields,
  needs,
  faults,
  summary,
  batch,
  type Job,
  type Task,
  type Policy,
} from "./ops.ts";
import { departure } from "./provider.ts";
import { partners } from "./partners.ts";
export const input = z.object({
  action: z.enum([
    "create",
    "policy",
    "approve",
    "retry",
    "replace",
    "stop",
    "cancel",
    "final",
    "price",
    "replay",
  ]),
  id: z.uuid().optional(),
  version: z.number().int().optional(),
  title: z.string().trim().min(1).max(64).optional(),
  budget: z.number().int().min(1).max(1000000).optional(),
  fault: z.enum(faults).optional(),
  index: z.number().int().min(0).max(2).optional(),
  rules: z
    .array(
      z.object({
        enabled: z.boolean(),
        trusted: z.boolean(),
        until: z.number().int().nonnegative(),
        limit: z.number().int().nonnegative().max(1000000),
        allow: z.array(z.boolean()).length(3),
      }),
    )
    .length(6)
    .optional(),
  consent: z.boolean().optional(),
});
export function open(path = process.env.ATM_TEST_DB || "trips.sqlite") {
  const db = new DatabaseSync(path);
  db.exec(
    "PRAGMA busy_timeout=3000;CREATE TABLE IF NOT EXISTS jobs(id TEXT PRIMARY KEY,data TEXT);CREATE TABLE IF NOT EXISTS access_rules(id INTEGER PRIMARY KEY,data TEXT);CREATE TABLE IF NOT EXISTS standby(id TEXT PRIMARY KEY,data TEXT);CREATE TABLE IF NOT EXISTS usage(model TEXT,tokens INTEGER,ms INTEGER)",
  );
  return db;
}
export function state(db: DatabaseSync) {
  const rules: Policy[] =
    JSON.parse(
      String(
        db.prepare("SELECT data FROM access_rules WHERE id=1").get()?.data ||
          "null",
      ),
    ) || defaults();
  const jobs: Job[] = db
    .prepare("SELECT data FROM jobs ORDER BY rowid DESC")
    .all()
    .map((r) => JSON.parse(String(r.data)));
  // A crashed worker may leave a write unverified. Never assume it failed.
  for (const job of jobs) {
    if (
      job.phase !== "Running" ||
      !job.started ||
      Date.now() - job.started < 120000
    )
      continue;
    job.phase = "Needs review";
    job.version++;
    job.hadFailure = true;
    if (!job.recovering) for (const task of batch(job)) task.state = "Unknown";
    db.prepare("UPDATE jobs SET data=? WHERE id=?").run(
      JSON.stringify(job),
      job.id,
    );
  }
  const studio = db
    .prepare("SELECT 1 FROM sqlite_master WHERE type='table' AND name='runs'")
    .get()
    ? db
        .prepare("SELECT data FROM runs ORDER BY rowid DESC")
        .all()
        .map((row) => {
          const r = JSON.parse(String(row.data));
          return {
            id: r.id,
            phase: r.phase,
            date: r.date,
            source: r.source,
            items: r.items,
            budget: r.budget,
            events: r.events,
          };
        })
    : [];
  return {
    studio,
    rules,
    jobs,
    usage: db
      .prepare(
        "SELECT model,count(*) calls,sum(tokens) tokens,round(avg(ms)) ms FROM usage GROUP BY model",
      )
      .all(),
  };
}
const endpoint = ["127.0.0.1:8080", "127.0.0.1:8081", "[::1]:8083"];
export async function execute(db: DatabaseSync, c: z.infer<typeof input>) {
  const { rules, jobs } = state(db);
  if (c.action === "policy" && c.rules) {
    db.prepare("INSERT OR REPLACE INTO access_rules VALUES(1,?)").run(
      JSON.stringify(c.rules),
    );
    return;
  }
  let j = jobs.find((x) => x.id === c.id);
  if (c.action === "create" || c.action === "replay") {
    const title =
      c.action === "replay" && j ? j.title.slice(0, 55) + " · Replay" : c.title;
    if (
      !title ||
      (!c.budget && !j) ||
      (c.action === "create" && (!c.budget || c.budget < 11000))
    )
      throw Error("Enter trip name and spending limit");
    j = {
      title,
      id: crypto.randomUUID(),
      version: 0,
      phase: "Approval",
      date: departure(null),
      budget: j?.budget || c.budget!,
      fault: j?.fault || c.fault || "None",
      created: new Date().toISOString(),
      tasks: partners.map((p, i) => ({
        agent: i,
        item: p.sample[0],
        state: "Pending",
        cost: base[i],
      })),
      log: [],
      recovering: false,
      hadFailure: false,
    };
  } else {
    if (!j || j.version !== c.version || j.phase === "Running")
      throw Error("Refresh the workflow before continuing");
    const job = j;
    const persist = () =>
      db
        .prepare("UPDATE jobs SET data=? WHERE id=?")
        .run(JSON.stringify(job), job.id);
    const phase = j.phase,
      fault = j.fault;
    const failed = phase === "Needs review";
    if (
      c.action === "stop" &&
      !j.tasks.some((t) => t.state === "Unknown") &&
      !["Complete", "Recovered", "Stopped"].includes(phase)
    ) {
      j.phase = "Stopped";
    } else if (
      c.action === "replace" &&
      failed &&
      !j.recovering &&
      c.index !== undefined &&
      j.tasks[c.index].state === "Failed"
    ) {
      const t = j.tasks[c.index];
      t.agent = c.index + 3;
      t.item = ["Bay room", "River trip", "Garden dinner"][c.index];
      t.state = "Pending";
      delete t.ref;
      j.phase = "Approval";
    } else if (
      c.action === "price" &&
      phase === "Price approval" &&
      c.consent
    ) {
      if (
        summary(j).planned + 500 > j.budget ||
        rules[j.tasks[2].agent].limit < j.tasks[2].cost + 500
      )
        throw Error("Price exceeds the trip or agent limit");
      j.tasks[2].cost += 500;
      j.phase = "Final approval";
    } else {
      const cancelling =
        c.action === "cancel" &&
        [
          "Needs review",
          "Stopped",
          "Final approval",
          "Price approval",
        ].includes(phase) &&
        !j.tasks.some((t) => t.state === "Unknown");
      if (
        !(
          cancelling ||
          (c.action === "approve" && phase === "Approval") ||
          (c.action === "retry" && failed) ||
          (c.action === "final" && phase === "Final approval")
        ) ||
        !c.consent
      )
        throw Error("Approval required");
      if (cancelling) j.recovering = true;
      if (!j.recovering && summary(j).planned > j.budget)
        throw Error("Total exceeds budget");
      const tasks = batch(j);
      if (!tasks.length) throw Error("No eligible tasks");
      if (!j.recovering && tasks[0].agent % 3 === 2 && c.action !== "final") {
        j.phase = "Final approval";
      } else {
        for (const t of tasks) {
          const reason = blocked(
            rules[t.agent],
            t.agent,
            j.recovering ? 0 : t.cost,
          );
          if (reason) throw Error(reason);
        }
        j.phase = "Running";
        j.started = Date.now();
        j.version++;
        persist();
        const operate = async (t: Task) => {
          const agent = t.agent,
            i = agent % 3,
            rev = job.recovering;
          const first = !job.log.some(
            (l) =>
              l.agent === agent &&
              l.tool !== "lookup" &&
              l.tool !== "manifest" &&
              (rev ? l.tool === "cancel" : l.tool === "book"),
          );
          const call = async (tool: string) => {
            const start = performance.now(),
              time = new Date().toISOString();
            const live = state(db).rules[agent];
            const profile = Object.fromEntries(
              fields.flatMap((f, k) =>
                live.allow[k]
                  ? [
                      [
                        f,
                        ["Demo Traveler", "traveler@example.com", "5550100200"][
                          k
                        ],
                      ],
                    ]
                  : [],
              ),
            );
            const request = {
              op: tool,
              item: t.item,
              date: job.date,
              shared: tool === "book" ? Object.keys(profile) : [],
            };
            let response = "Unverified";
            try {
              if (blocked(live, agent, rev ? 0 : t.cost)) throw Error();
              if (
                (tool === "book" &&
                  first &&
                  agent === 0 &&
                  fault === faults[1]) ||
                (tool === "cancel" && first && fault === faults[6])
              ) {
                response = "Unavailable";
                throw Error();
              }
              if (tool === "manifest") {
                const res = await fetch(
                  "http://" + endpoint[i] + "/agent-manifest.json",
                  {
                    redirect: "error",
                    signal: AbortSignal.timeout(5000),
                    cache: "no-store",
                  },
                );
                if (
                  !res.ok ||
                  !(await res.json()).actions?.agentTools?.includes(
                    partners[i].action,
                  )
                )
                  throw Error();
                response = "Compatible";
                return;
              }
              let result;
              if (agent >= 3) {
                const id = job.id + ":" + agent;
                result = JSON.parse(
                  String(
                    db.prepare("SELECT data FROM standby WHERE id=?").get(id)
                      ?.data || "null",
                  ),
                );
                if (tool === "book" && !result)
                  result = {
                    status: "confirmed",
                    ref: crypto.randomUUID(),
                    date: job.date,
                    item: t.item,
                  };
                if (tool === "cancel" && result) result.status = "cancelled";
                if (result)
                  db.prepare("INSERT OR REPLACE INTO standby VALUES(?,?)").run(
                    id,
                    JSON.stringify(result),
                  );
                else result = { status: "missing" };
              } else {
                const r = await fetch("http://" + endpoint[i] + "/simulation", {
                  method: "POST",
                  headers: {
                    "Content-Type": "application/json",
                    "X-ATM-Demo": "1",
                  },
                  body: JSON.stringify({
                    id: job.id,
                    op: tool,
                    date: job.date,
                    item: t.item,
                    ref: t.ref,
                    profile: tool === "book" ? profile : undefined,
                    fail: i === 2 && fault === faults[3],
                  }),
                  redirect: "error",
                  signal: AbortSignal.timeout(6000),
                });
                if (!r.ok) throw Error();
                result = await r.json();
              }
              if (first && tool === "book" && i === 1 && fault === faults[2])
                throw Error();
              if (
                result.status !== "missing" &&
                (result.item !== t.item ||
                  result.date !== job.date ||
                  !result.ref)
              )
                throw Error();
              response = result.status;
              return result;
            } finally {
              job.log.push({
                agent,
                time,
                tool,
                request,
                response,
                ms: Math.round(performance.now() - start),
              });
              persist();
            }
          };
          try {
            if (agent < 3) await call("manifest");
            let result = await call("lookup");
            if (
              (rev && result.status === "confirmed") ||
              (!rev && result.status === "missing")
            ) {
              const tool = rev ? "cancel" : "book";
              const issued = await call(tool);
              if (
                first &&
                fault === faults[5] &&
                i === 0 &&
                !rev &&
                issued.ref !== (await call(tool)).ref
              )
                throw Error();
              result = await call("lookup");
              if (result.ref !== issued.ref) throw Error();
            }
            if (result.status !== (rev ? "cancelled" : "confirmed")) {
              if (result.status === "rejected") {
                t.state = "Failed";
                return false;
              }
              throw Error();
            }
            t.ref = result.ref;
            t.state = rev ? "Cancelled" : "Confirmed";
            return true;
          } catch {
            if (!rev)
              t.state =
                job.log.findLast((l) => l.agent === agent)?.response ===
                "Unavailable"
                  ? "Failed"
                  : "Unknown";
            return false;
          }
        };
        const ok = await Promise.all(tasks.map(operate));
        if (!ok.every(Boolean)) {
          j.hadFailure = true;
          j.phase = "Needs review";
        } else
          j.phase = j.recovering
            ? "Recovered"
            : j.tasks[2].state === "Confirmed"
              ? "Complete"
              : fault === faults[4] && j.tasks[2].cost === 1000
                ? "Price approval"
                : "Final approval";
      }
    }
  }
  j.version++;
  db.prepare(
    "INSERT INTO jobs VALUES(?,?) ON CONFLICT(id) DO UPDATE SET data=excluded.data",
  ).run(j.id, JSON.stringify(j));
}

import { DatabaseSync } from "node:sqlite";
import { z } from "zod";
import {
  validate,
  nextTask,
  expires,
  checkpoint,
  cancel,
  prices,
  type Receipt,
} from "./engine.ts";

const draft = z.object({
  tourFirst: z.boolean().optional(),
  date: z.string().optional(),
  items: z.array(z.string().trim().min(1).max(100).nullable()).length(3),
  budget: z.number().int(),
  fail: z.boolean(),
  source: z.string().max(60),
});
export const command = z.object({
  id: z.uuid(),
  action: z.enum([
    "start",
    "advance",
    "keep",
    "reverse",
    "read",
    "reject",
    "pause",
    "resume",
  ]),
  version: z.number().int().nonnegative().default(0),
  plan: draft.optional(),
  undo: z.array(z.number().int().min(0).max(1)).max(2).optional(),
});
export type Run = z.infer<typeof draft> & {
  id: string;
  version: number;
  events: Receipt[];
  phase: string;
  pausedFrom?: string;
  undo: number[];
};
export function database(path: string) {
  const db = new DatabaseSync(path);
  db.exec(`PRAGMA busy_timeout=3000;
 CREATE TABLE IF NOT EXISTS runs(id TEXT PRIMARY KEY, data TEXT NOT NULL);
 CREATE TABLE IF NOT EXISTS reservations(run TEXT,slot INTEGER,ref TEXT UNIQUE,state TEXT,item TEXT,amount INTEGER,PRIMARY KEY(run,slot));
 CREATE TABLE IF NOT EXISTS checkpoints(run TEXT,version INTEGER,data TEXT,PRIMARY KEY(run,version));`);
  return db;
}
export function transact(
  db: DatabaseSync,
  c: z.infer<typeof command>,
  proof?: Pick<Receipt, "index" | "ref" | "providerStatus">,
) {
  db.exec("BEGIN IMMEDIATE");
  try {
    const saved = db.prepare("SELECT data FROM runs WHERE id=?").get(c.id);
    let run: Run;
    if (!saved) {
      if (
        !["start", "reject"].includes(c.action) ||
        !c.plan ||
        (c.action === "start" && validate(c.plan.items, c.plan.budget))
      )
        throw Error("No valid approved plan");
      run = {
        ...c.plan,
        id: c.id,
        version: 0,
        events: [],
        phase: c.action === "reject" ? "Declined" : "Running",
        undo: [],
      };
    } else {
      run = JSON.parse(String(saved.data));
      // A retried or stale command returns the canonical state without repeating a step.
      if (
        c.action === "read" ||
        c.action === "start" ||
        run.version !== c.version
      ) {
        db.exec("COMMIT");
        return run;
      }
      const latest = (i: number) =>
        run.events.filter((e) => e.index === i).at(-1);
      if (
        c.action === "pause" &&
        ["Running", "Reversing"].includes(run.phase)
      ) {
        run.pausedFrom = run.phase;
        run.phase = "Paused";
      } else if (
        c.action === "resume" &&
        run.phase === "Paused" &&
        run.pausedFrom
      ) {
        run.phase = run.pausedFrom;
        delete run.pausedFrom;
      } else if (c.action === "keep" && run.phase === "Interrupted")
        run.phase = "Closed";
      else if (c.action === "reverse" && run.phase === "Interrupted") {
        if (run.date && Date.now() >= expires(run.date))
          throw Error("Deadline passed");
        const choices = [...new Set(c.undo)].sort(
          (a, b) =>
            run.events.findIndex((e) => e.index === b) -
            run.events.findIndex((e) => e.index === a),
        );
        if (
          !choices.length ||
          choices.some((i) => latest(i)?.state !== "Confirmed")
        )
          throw Error("Invalid reversal");
        run.undo = choices;
        run.phase = "Reversing";
      } else if (
        c.action === "advance" &&
        ["Running", "Reversing"].includes(run.phase)
      ) {
        const reverse = run.phase === "Reversing";
        const i = reverse
          ? run.undo[0]
          : nextTask(run.items, run.events, run.tourFirst);
        if (i == null || i < 0) throw Error("No pending action");
        const next = reverse
          ? cancel(run.events, i)
          : checkpoint(run.events, i, run.fail);
        if (next === run.events) throw Error("Duplicate operation");
        const receipt = next.at(-1)!;
        if (run.date) {
          if (
            !proof ||
            proof.index !== i ||
            !proof.providerStatus ||
            (reverse && receipt.ref !== proof.ref)
          )
            throw Error("Missing partner verification");
          Object.assign(receipt, proof);
        }
        if (reverse) {
          const result = db
            .prepare(
              "UPDATE reservations SET state=? WHERE run=? AND slot=? AND ref=? AND state='Confirmed'",
            )
            .run(receipt.state, c.id, i, receipt.ref);
          if (result.changes !== 1) throw Error("Reference mismatch");
          run.undo.shift();
        } else {
          db.prepare("INSERT INTO reservations VALUES(?,?,?,?,?,?)").run(
            c.id,
            i,
            receipt.ref,
            receipt.state,
            run.items[i],
            receipt.state === "Rejected" ? 0 : prices[i],
          );
        }
        const row = db
          .prepare("SELECT ref,state FROM reservations WHERE run=? AND slot=?")
          .get(c.id, i);
        if (row?.ref !== receipt.ref || row?.state !== receipt.state)
          throw Error("Receipt mismatch");
        run.events = next;
        if (reverse && !run.undo.length) run.phase = "Recovered";
        if (receipt.state === "Rejected") run.phase = "Interrupted";
        else if (!reverse && run.items.every((x, j) => !x || latest(j)))
          run.phase = "Complete";
      } else throw Error("Invalid phase");
    }
    run.version++;
    const json = JSON.stringify(run);
    db.prepare("INSERT OR REPLACE INTO runs VALUES(?,?)").run(run.id, json);
    db.prepare("INSERT INTO checkpoints VALUES(?,?,?)").run(
      run.id,
      run.version,
      json,
    );
    db.exec("COMMIT");
    return run;
  } catch (e) {
    db.exec("ROLLBACK");
    throw e;
  }
}

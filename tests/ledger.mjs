import test from "node:test";
import assert from "node:assert/strict";
import { database, transact, command } from "../lib/ledger.ts";
import { input } from "../lib/planner.ts";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
const plan = {
  items: ["Room", "Tour", "Dinner"],
  budget: 12000,
  source: "Sample",
  fail: true,
};
test("Gemini is the sole default provider", () =>
  assert.deepEqual(
    input.parse({
      prompt: "trip",
      options: plan.items.map((i) => [i]),
      budget: 12000,
    }).models,
    ["Gemini"],
  ));
test("recovery survives restart, verifies balances and ignores stale advances", () => {
  const dir = mkdtempSync(join(tmpdir(), "atm-")),
    file = join(dir, "db"),
    id = crypto.randomUUID();
  let db = database(file);
  try {
    const run = (action, version, undo) =>
      transact(db, command.parse({ id, plan, action, version, undo }));
    run("start", 0);
    run("advance", 1);
    assert.equal(run("advance", 1).events.length, 1);
    db.close();
    db = database(file);
    assert.equal(run("read").version, 2);
    run("advance", 2);
    assert.equal(run("advance", 3).phase, "Interrupted");
    assert.throws(() => run("reverse", 4, [2]));
    run("reverse", 4, [0, 1]);
    assert.equal(run("advance", 5).events.at(-1).index, 1);
    const end = run("advance", 6);
    assert.equal(end.phase, "Recovered");
    assert.deepEqual(
      db
        .prepare("select state from reservations order by slot")
        .all()
        .map((x) => x.state),
      ["Pending refund", "Cancelled", "Rejected"],
    );
    assert.equal(db.prepare("select count(*) n from checkpoints").get().n, 7);
  } finally {
    db.close();
    rmSync(dir, { recursive: true });
  }
});
test("block over budget and preserve unselected reservations", () => {
  const db = database(":memory:"),
    id = crypto.randomUUID();
  const run = (action, version, undo) =>
    transact(db, { id, plan, action, version, undo });
  assert.throws(() =>
    transact(db, {
      id,
      plan: { ...plan, budget: 1000 },
      action: "start",
      version: 0,
    }),
  );
  run("start", 0);
  for (let i = 1; i <= 3; i++) run("advance", i);
  run("reverse", 4, [1]);
  assert.equal(run("advance", 5).phase, "Recovered");
  assert.equal(
    db.prepare("select state from reservations where slot=0").get().state,
    "Confirmed",
  );
  db.close();
});
import { propose } from "../lib/planner.ts";
import { outcome } from "../lib/engine.ts";
test("refund report distinguishes held money, fees and settled credits", () => {
  assert.deepEqual(
    outcome([
      { index: 0, state: "Confirmed" },
      { index: 1, state: "Confirmed" },
      { index: 2, state: "Rejected" },
      { index: 1, state: "Cancelled" },
      { index: 0, state: "Pending refund" },
    ]),
    { retained: 0, refunded: 3000, pending: 6500, fees: 500 },
  );
});
test("retry temporary planning errors only once", async () => {
  let attempts = 0;
  await assert.rejects(
    propose("Gemini", {}, "fake", async () => {
      attempts++;
      return new Response(null, { status: 503 });
    }),
    /503/,
  );
  assert.equal(attempts, 2);
});
test("decline records a checkpoint without executing any action", () => {
  const db = database(":memory:");
  const r = transact(db, {
    action: "reject",
    id: crypto.randomUUID(),
    version: 0,
    plan,
  });
  assert.equal(r.phase, "Declined");
  assert.deepEqual(r.events, []);
  assert.throws(() =>
    transact(db, { action: "advance", id: r.id, version: 1 }),
  );
  db.close();
});
test("pause survives read and resume runs tour first, with inverse compensation", () => {
  const db = database(":memory:"),
    id = crypto.randomUUID();
  let r = transact(db, {
    action: "start",
    id,
    version: 0,
    plan: { ...plan, tourFirst: true },
  });
  const step = (action, undo) =>
    (r = transact(db, { id, action, undo, version: r.version }));
  step("pause");
  step("read");
  assert.equal(r.phase, "Paused");
  assert.throws(() => step("advance"));
  step("resume");
  step("advance");
  step("advance");
  step("advance");
  assert.deepEqual(
    r.events.map((e) => e.index),
    [1, 0, 2],
  );
  step("reverse", [1, 0]);
  assert.deepEqual(r.undo, [0, 1]);
  step("pause");
  step("resume");
  assert.equal(r.phase, "Reversing");
  step("advance");
  step("advance");
  assert.equal(r.phase, "Recovered");
  db.close();
});

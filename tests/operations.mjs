import test from "node:test";
import assert from "node:assert/strict";
import { blocked, defaults, batch } from "../lib/ops.ts";
import { execute, state, open } from "../lib/operations.ts";
test("Permission gates enforce trust, expiry, fields, enablement and limits", () => {
  const rule = { ...defaults()[1], trusted: true };
  assert.equal(blocked(rule, 1, 3000), "");
  for (const diff of [
    { allow: [true, false, false] },
    { trusted: false },
    { until: 1 },
    { enabled: false },
    { limit: 2999 },
  ])
    assert.ok(blocked({ ...rule, ...diff }, 1, 3000));
});
test("Reversible tasks precede irreversible tasks", () => {
  const j = { tasks: [2, 0, 1].map((agent) => ({ agent, state: "Pending" })) };
  assert.deepEqual(
    batch(j).map((t) => t.agent),
    [0, 1],
  );
});
test("Stopped jobs block execution and replay starts from a new approval", async () => {
  const db = open(":memory:");
  await execute(db, { action: "create", title: "Trip", budget: 12000 });
  const { id, version } = state(db).jobs[0];
  await assert.rejects(execute(db, { action: "approve", id, version }));
  await execute(db, { action: "stop", id, version });
  await assert.rejects(
    execute(db, { action: "approve", id, version: 2, consent: true }),
  );
  await execute(db, { action: "replay", id, version: 2 });
  const [copy, original] = state(db).jobs;
  assert.notEqual(copy.id, id);
  assert.equal(copy.phase, "Approval");
  assert.equal(original.phase, "Stopped");
  db.close();
});
test("Interrupted worker requires reconciliation before replacement", async () => {
  const db = open(":memory:");
  await execute(db, { action: "create", title: "Trip", budget: 12000 });
  const j = state(db).jobs[0];
  db.prepare("UPDATE jobs SET data=?").run(
    JSON.stringify({ ...j, phase: "Running", started: 1 }),
  );
  const saved = state(db).jobs[0];
  assert.equal(saved.phase, "Needs review");
  assert.equal(saved.tasks[0].state, "Unknown");
  await assert.rejects(
    execute(db, {
      action: "replace",
      id: j.id,
      version: saved.version,
      index: 0,
    }),
  );
  db.close();
});

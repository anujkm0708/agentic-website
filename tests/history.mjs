import test from "node:test";
import assert from "node:assert/strict";
import { record, restore, swap } from "../lib/history.ts";
const bay = { id: "rate-bay", name: "Bay", group: 0 },
  hill = { id: "rate-hill", name: "Hill", group: 0, rate: { total: 4500 } };
const plan = {
  ids: [bay.id, "eat-1"],
  data: { places: [bay, { id: "eat-1", group: 1 }] },
  costs: { "rate-bay": "3000", "eat-1": "500" },
};
test("Replacing keeps other items and rejects over-budget or wrong category", () => {
  assert.throws(() => swap(plan, bay.id, hill, { budget: 4999 }));
  assert.throws(() =>
    swap(plan, bay.id, { ...hill, group: 1 }, { budget: 5000 }),
  );
  const changed = swap(plan, bay.id, hill, { budget: 5000 });
  assert.deepEqual(changed.ids, [hill.id, "eat-1"]);
  assert.deepEqual(restore(changed, 0).costs, plan.costs);
  assert.deepEqual(restore(restore(changed, 0), 1).ids, changed.ids);
});
test("Bounded checkpoint chain permits consecutive undo after reload", () => {
  let next = plan;
  for (let i = 0; i < 45; i++)
    next = record(
      next,
      { ...next, costs: { ...next.costs, "eat-1": String(i) } },
      "Change",
    );
  assert.equal(next.history.length, 40);
  for (const value of ["43", "42"]) {
    next = restore(
      JSON.parse(JSON.stringify(next)),
      next.history.at(-1).parent,
      true,
    );
    assert.equal(next.costs["eat-1"], value);
  }
});

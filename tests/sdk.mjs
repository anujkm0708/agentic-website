import test from "node:test";
import assert from "node:assert/strict";
import {
  checkpoint,
  inspect,
  rewind,
  restore,
  readStep,
} from "../sdk/index.js";
import { catalogue } from "../sdk/browser.js";
test("standalone history preserves branches and snapshot isolation", () => {
  const task = { label: "Start", value: { items: [1] } };
  const initial = checkpoint([], task);
  task.value.items.push(2);
  const history = checkpoint(initial, task);
  assert.deepEqual(inspect(initial).value.items, [1]);
  const reverted = rewind(history);
  assert.deepEqual(inspect(reverted).value.items, [1]);
  assert.throws(() => rewind(reverted), RangeError);
  const recovered = restore(reverted, 1);
  assert.equal(recovered.length, 4);
  assert.deepEqual(inspect(recovered).value.items, [1, 2]);
  assert.deepEqual(inspect(rewind(recovered)).value.items, [1]);
});
test("history bounds retain valid parents and reject missing indices", () => {
  let rows = [];
  for (let i = 0; i < 6; i++) rows = checkpoint(rows, { label: String(i) }, 3);
  assert.deepEqual(
    rows.map((x) => x.parent),
    [-1, 0, 1],
  );
  assert.throws(() => restore(rows, 3), RangeError);
  assert.throws(() => checkpoint(rows, { parent: 3 }), RangeError);
});
test("selective read retry retains failures without logging thrown secrets", async () => {
  const rows = await readStep([], "menu", () => {
    throw Error("private message");
  });
  assert.equal(inspect(rows).status, "failed");
  assert(!JSON.stringify(rows).includes("private message"));
  const next = await readStep(rows, "menu", () => ["Pizza"]);
  assert.equal(inspect(next).status, "ok");
  assert.equal(next.length, 2);
});
test("browser adapter rejects unapproved origins before sending requests", async () => {
  const site = {
    origin: "https://example.org",
    action: "read",
    field: "rooms",
  };
  await assert.rejects(catalogue(site, []), /Unapproved/);
  await assert.rejects(
    catalogue({ ...site, action: "unknown" }, [site]),
    /Unapproved/,
  );
});

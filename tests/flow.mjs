import test from "node:test";
import assert from "node:assert/strict";
import { validate, cancel, checkpoint, total } from "../lib/engine.ts";
import { propose, providers } from "../lib/planner.ts";
const names = ["room", "tour", "pizza"];
test("budget checks", () => {
  assert.equal(total(names), 11000);
  assert.ok(validate(names, 10999));
  assert.ok(validate([null, null, null], 1));
  assert.equal(validate(names, 11000), "");
});
test("rejected dinner, reverse only the confirmed reservations once", () => {
  let e = [0, 1, 2].reduce((a, i) => checkpoint(a, i, true), []);
  assert.equal(e[2].state, "Rejected");
  assert.equal(cancel(e, 2), e);
  e = cancel(cancel(e, 1), 0);
  assert.deepEqual(
    e.slice(3).map((r) => r.state),
    ["Cancelled", "Pending refund"],
  );
  assert.equal(cancel(e, 0), e);
  assert.equal(checkpoint(e, 1, false), e);
});
test("successful dinner is final", () => {
  const e = checkpoint([], 2, false);
  assert.equal(cancel(e, 2), e);
});
for (const model of Object.keys(providers))
  test(model + " adapter with simulated HTTP", async () => {
    const req = {
      prompt: "weekend",
      options: names.map((n) => [n]),
      budget: 12000,
      models: [model],
    };
    const mock = (choices) => async (url, init) => {
      assert.equal(url, providers[model].url);
      assert.equal(init.headers.Authorization, "Bearer fake");
      return Response.json({
        choices: [
          { message: { content: JSON.stringify({ choices, reason: "test" }) } },
        ],
      });
    };
    assert.deepEqual(
      (await propose(model, req, "fake", mock(names))).choices,
      names,
    );
    await assert.rejects(
      propose(model, req, "fake", mock(["unknown", null, null])),
    );
  });

import { open, execute, state } from "../lib/operations.ts";
import { defaults, faults } from "../lib/ops.ts";
import assert from "node:assert/strict";
for (const fault of faults) {
  const db = open(":memory:");
  const read = () => state(db).jobs[0];
  const act = async (action, extra = {}) =>
    execute(db, {
      id: read()?.id,
      version: read()?.version,
      action,
      consent: true,
      ...extra,
    });
  await act("create", { title: "QA", budget: 12000, fault });
  await assert.rejects(act("approve"));
  await act("policy", {
    rules: defaults().map((r) => ({ ...r, trusted: true })),
  });
  await act("approve");
  if (fault === faults[1])
    await act("replace", { index: 0 }).then(() => act("approve"));
  if (fault === faults[2]) {
    await act("retry");
    assert.equal(
      read().log.filter((l) => l.agent === 1 && l.tool === "book").length,
      1,
    );
  }
  if (fault === faults[4]) await act("price");
  if (fault === faults[6]) {
    await act("cancel");
    assert.equal(read().phase, "Needs review");
    await act("retry");
    assert.equal(read().phase, "Recovered");
  } else {
    assert.equal(read().phase, "Final approval");
    await act("final");
    if (fault === faults[3]) {
      await act("replace", { index: 2 });
      await act("approve");
      await act("final");
    }
    assert.equal(read().phase, "Complete");
  }
  console.log(fault, read().phase, read().log.length);
  db.close();
}

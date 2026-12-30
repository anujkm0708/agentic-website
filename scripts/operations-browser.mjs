import { chromium } from "playwright-core";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
const browser = await chromium.launch({ channel: "chrome" });
const p = await browser.newPage();
const btn = (name) => p.getByRole("button", { name, exact: true }).first();
p.setDefaultTimeout(12000);
p.on("pageerror", (e) => console.log(e.message));
try {
  await p.goto("http://localhost:3021/operations");
  await btn("Permissions").click();
  for (let i = 0; i < 3; i++) {
    const el = p.getByLabel("Trusted", { exact: true }).nth(i);
    if (!(await el.isChecked())) {
      const response = p.waitForResponse(
        (r) =>
          r.url().endsWith("operations") &&
          r.request().method() === "POST" &&
          r.request().postDataJSON().action === "policy",
      );
      await el.click();
      assert((await response).ok());
    }
  }
  await p
    .getByText(/Compatible · get_tours_state/)
    .first()
    .waitFor();
  await btn("New simulation").click();
  await p.getByLabel("Test scenario").selectOption("Lost tour response");
  await btn("Create preview").click();
  await btn("Approve partner requests").click();
  await btn("Verify and retry").click();
  await btn("Confirm irreversible dinner").click();
  await p
    .getByText(/Complete · Lost/)
    .first()
    .waitFor();
  const download = p.waitForEvent("download");
  await btn("Download PDF").click();
  const pdf = await readFile(await (await download).path());
  assert.equal(pdf.subarray(0, 4).toString(), "%PDF");
  await btn("Replay as new preview").click();
  await btn("Stop pending actions").click();
  await p
    .getByText(/Stopped · Lost/)
    .first()
    .waitFor();
  await p.setViewportSize({ width: 390, height: 840 });
  for (const name of [
    "Workflows",
    "Performance",
    "Permissions",
    "New simulation",
  ]) {
    await btn(name).click();
    assert(
      await p.evaluate(() => document.body.scrollWidth <= innerWidth),
      name,
    );
  }
  console.log(
    "Permissions, discovery, failure, retry, final approval, PDF, replay, stop and mobile passed",
  );
} catch (e) {
  console.log((await p.locator("body").innerText()).slice(0, 850));
  throw e;
} finally {
  await browser.close();
}

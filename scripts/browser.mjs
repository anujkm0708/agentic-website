import { chromium } from "playwright-core";
import assert from "node:assert/strict";
const browser = await chromium.launch({ channel: "chrome" });
try {
  const page = await browser.newPage({
    viewport: { width: 1440, height: 1024 },
  });
  const button = (name) => page.getByRole("button", { name });
  const see = async (text) =>
    page.getByText(text, { exact: true }).first().waitFor({ timeout: 14000 });
  const errors = [];
  page.on("pageerror", (e) => errors.push(e.message));
  page.on("response", (r) => {
    if (r.status() >= 400) console.log(r.status(), r.url().split("?")[0]);
  });
  await page.goto("http://localhost:3010/studio");
  await see("3/3 CONNECTED");
  assert.equal(
    await page.getByLabel("Provider", { exact: true }).inputValue(),
    "Gemini",
  );
  const limit = page.getByLabel("Spending limit");
  await limit.fill("8500");
  assert(await button(/Approve & run/).isDisabled());
  await limit.fill("12000");
  await page.screenshot({ path: "/private/tmp/atm-overview.png" });
  for (const mode of ["selective", "keep", "success", "reverse"]) {
    if (mode !== "selective") {
      page.once("dialog", (d) => d.accept());
      await button("Reset trip").click();
    }
    if (mode === "success")
      await page.getByLabel("Simulate dinner rejection").uncheck();
    await button(/Approve & run/).click();
    if (mode === "success") {
      await see("Complete");
    } else {
      await see("Interrupted");
      await page.reload();
      await see("Review recovery");
      if (mode === "keep") {
        await button("Keep reservations").click();
        await see("Closed");
      } else {
        if (mode === "selective") {
          await button("Timeline").click();
          await page.getByLabel("Inspect checkpoint").press("Home");
          await button(/Review cancellations after checkpoint 1/).click();
          assert.equal(
            await page.getByRole("checkbox").first().isChecked(),
            false,
          );
        } else await button("Review recovery").click();
        await button("Approve cancellations").click();
        await see("Recovered");
      }
    }
    const event = page.waitForEvent("download");
    await button(/Download simulation/).click();
    const stream = await (await event).createReadStream();
    let json = "";
    for await (const part of stream) json += part;
    const { events, report } = JSON.parse(json);
    console.log(
      mode,
      events.map((e) => e.providerStatus),
      report,
    );
    assert.equal(
      report.retained,
      { selective: 7000, keep: 10000, success: 11000, reverse: 0 }[mode],
    );
    assert.equal(
      events.length,
      { selective: 4, keep: 3, success: 3, reverse: 5 }[mode],
    );
    assert.ok(events.every((e) => e.providerStatus));
    if (mode === "reverse") {
      assert.equal(report.pending, 6500);
      assert.equal(report.refunded, 3000);
    }
  }
  await button("Timeline").click();
  await see("Execution checkpoints");
  await page.setViewportSize({ width: 390, height: 844 });
  for (const tab of ["Workflow", "Timeline", "Connections"]) {
    await button(tab).first().click();
    assert(
      await page.evaluate(() => document.body.scrollWidth <= innerWidth),
      tab + " overflows",
    );
  }
  assert.deepEqual(errors, []);
} catch (e) {
  console.log(
    (await browser.contexts()[0].pages()[0].locator("body").innerText()).slice(
      -560,
    ),
  );
  throw e;
} finally {
  await browser.close();
}

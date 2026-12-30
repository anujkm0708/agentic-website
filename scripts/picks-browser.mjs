import { chromium } from "playwright-core";
import assert from "node:assert/strict";
const b = await chromium.launch({ channel: "chrome" });
try {
  const p = await b.newPage({ viewport: { width: 1400, height: 950 } });
  p.on("pageerror", (e) => console.log(e.message));
  p.setDefaultTimeout(65000);
  const btn = (name) => p.getByRole("button", { name }).first();
  await p.goto("http://localhost:3010/");
  await btn("Find places").click();
  await p.locator("article.pick").nth(2).waitFor();
  console.log(await p.locator("article.pick h3").allInnerTexts());
  const tour = p.locator("article.pick").filter({ hasText: "Best tour" });
  await tour.getByRole("button", { name: "Check departures" }).click();
  await tour.locator('[role="status"],[role="alert"]').waitFor();
  console.log(await tour.innerText());
  assert.match(await tour.innerText(), /Scheduled times/);
  await p.locator(".choices").scrollIntoViewIfNeeded();
  await p.screenshot({ path: "/private/tmp/picks.png" });
  await p.setViewportSize({ width: 390, height: 844 });
  assert(await p.evaluate(() => document.body.scrollWidth <= innerWidth));
  await p.locator(".morepicks").nth(1).click();
  console.log("food", await p.locator("article").count());
  await btn("All prices").click();
  const card = p.locator("article").filter({ hasText: "Just Lobo" });
  await card.getByRole("button", { name: /Check tables/ }).click();
  await card.getByRole("status").waitFor();
  console.log((await card.innerText()).slice(0, 360));
  await btn(/Top picks/).click();
  await p.locator(".morepicks").nth(2).click();
  console.log("tours", await p.locator("article").count());
  await p
    .locator("article")
    .first()
    .getByRole("button", { name: /Save / })
    .click();
  await btn(/Saved \(1/).click();
  console.log("saved total", await p.getByLabel("Total quote").inputValue());
} finally {
  await b.close();
}

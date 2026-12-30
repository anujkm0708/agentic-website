const future = (days) => {
  const d = new Date();
  d.setDate(d.getDate() + days);
  return d.toLocaleDateString("sv-SE");
};
const start = future(42),
  end = future(45);
import { chromium } from "playwright-core";
import assert from "node:assert/strict";
const browser = await chromium.launch({ channel: "chrome" });
const p = await browser.newPage({ viewport: { width: 1440, height: 980 } });
const btn = (name) => p.getByRole("button", { name }).first();
const check = async (name) => {
  await p.screenshot({ path: "/private/tmp/travel-" + name + ".png" });
  assert(await p.evaluate(() => document.body.scrollWidth <= innerWidth), name);
};
try {
  await p.route("**/api/options", (r) => r.fulfill({ json: { places: [] } }));
  await p.route("**/api/hotels", (r) => r.fulfill({ json: { setup: true } }));
  await p.goto("http://localhost:3010/");
  await p.waitForSelector("form button:not([disabled])");
  await p.getByLabel("Check-in", { exact: true }).fill(start);
  await p.getByLabel("Check-out", { exact: true }).fill(end);
  await check("home");
  await btn("Find places").click();
  await p
    .getByText("Goa, India", { exact: true })
    .first()
    .waitFor({ timeout: 50000 });
  await p.waitForTimeout(700);
  await btn(/^Stays/).click();
  await check("results");
  console.log("Stays", await p.locator("article").count());
  const href = new URL(
    await p.getByText("Check rates").first().getAttribute("href"),
  );
  assert.equal(href.searchParams.get("checkin"), start);
  assert.equal(href.searchParams.get("checkout"), end);
  await btn(/Save Taj/).click();
  await btn(/Restaurants/).click();
  console.log("Restaurants", await p.locator("article").count());
  await btn(/Save Chia/).click();
  await btn(/Tours/).click();
  console.log("Tours", await p.locator("article").count());
  await btn(/Save Fontainhas/).click();
  await btn(/Saved/).click();
  await p.getByLabel("Total quote").first().fill("26000");
  assert((await p.locator(".quotes").innerText()).includes("over budget"));
  await p.reload();
  await btn(/Saved \(3/).click();
  assert.equal(await p.getByLabel("Total quote").first().inputValue(), "26000");
  const download = p.waitForEvent("download");
  await btn("Download trip").click();
  console.log((await download).suggestedFilename());
  await p.setViewportSize({ width: 390, height: 844 });
  await p.waitForTimeout(600);
  await check("saved");
  await p.evaluate(() => scrollTo(0, 0));
  await check("mobile");
  await btn("Jaipur").click();
  await p
    .getByRole("heading", { name: "Jaipur, India" })
    .waitFor({ timeout: 50000 });
  await btn(/^Stays/).click();
  assert((await p.locator("article").count()) > 0);
  console.log("Jaipur live results passed");
  await btn("Goa").click();
  await btn(/Saved \(3/).click();
  assert.equal(await p.getByLabel("Total quote").first().inputValue(), "26000");
  await p.getByLabel("Adults", { exact: true }).selectOption({ label: "3" });
  await btn("Find places").click();
  await p
    .getByText(/3 ADULTS/)
    .first()
    .waitFor();
  await btn(/Saved \(3/).click();
  assert.equal(await p.getByLabel("Total quote").first().inputValue(), "");
  console.log("Restoration and quote reset passed");
} catch (e) {
  console.log((await p.locator("body").innerText()).slice(0, 560));
  throw e;
} finally {
  await browser.close();
}

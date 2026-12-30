import { chromium } from "playwright-core";
import assert from "node:assert/strict";
const browser = await chromium.launch({ channel: "chrome" });
try {
  const p = await browser.newPage({ viewport: { width: 390, height: 844 } });
  p.setDefaultTimeout(35000);
  p.on("pageerror", (e) => console.error(e.message));
  p.on("console", (m) => {
    if (m.type() === "error") console.log(m.text().slice(0, 180));
  });
  const bridges = new Map();
  p.on("framenavigated", (f) => {
    if (f.url().endsWith("action-bridge.html"))
      bridges.set(new URL(f.url()).origin, f.parentFrame()?.url());
  });
  await p.goto("http://localhost:3010/network");
  await p.getByRole("button", { name: "Allow and read catalogues" }).click();
  const replies = p.locator(".peers [role=status]");
  await replies.nth(2).waitFor();
  console.log(await replies.allTextContents(), bridges);
  assert.match(await replies.nth(0).innerText(), /Seal Rocks/);
  assert.match(await replies.nth(1).innerText(), /Room/);
  assert.match(await replies.nth(2).innerText(), /Margherita/);
  for (const host of ["http://127.0.0.1:8080", "http://localhost:8083"])
    assert.equal(bridges.get(host), "http://localhost:8081/atm-relay");
  await p.getByLabel("Inspect recovery event").press("Home");
  assert.match(
    await p.locator(".ticks [aria-pressed=true]").innerText(),
    /Harbor Tours/,
  );
  assert(await p.evaluate(() => document.body.scrollWidth <= innerWidth));
  await p.route("**/atm-relay", (r) => r.abort());
  await p.getByText("Refresh Little Oven Pizza").click();
  await p.getByText("Retry Little Oven Pizza").waitFor();
  await p.unroute("**/atm-relay");
  await p.getByText("Retry Little Oven Pizza").click();
  await p.getByText("Refresh Little Oven Pizza").waitFor();
  assert.equal(await p.locator(".ticks button").count(), 5);
  console.log("Cross-origin reads, failure, retry and mobile timeline passed");
} finally {
  await browser.close();
}

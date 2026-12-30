import { chromium } from "playwright-core";
import assert from "node:assert/strict";
const b = await chromium.launch({ channel: "chrome" });
try {
  const p = await b.newPage({ viewport: { width: 390, height: 844 } });
  p.setDefaultTimeout(68000);
  p.on("pageerror", (e) => console.error(e.message));
  p.on("response", (r) => {
    if (r.url().includes("/api/"))
      console.log(r.url().split("?")[0], r.status());
  });
  const btn = (name) => p.getByRole("button", { name, exact: true });
  await p.goto("http://localhost:3010/");
  await btn("Find places").click();
  await p.locator("article.pick").nth(2).waitFor();
  await btn("Add top picks to Time Machine").click();
  await p.getByText(/Open saved trip in Operations/).click();
  const names = () => p.locator(".recoveryrow b").allTextContents();
  await p.locator(".recoveryrow b").nth(2).waitFor();
  const original = await names();
  console.log(original);
  for (let i = 0; i < 3; i++) {
    const row = p
      .locator(".recoveryrow")
      .filter({ has: p.locator("b") })
      .nth(i);
    const check = row.getByRole("button");
    if (await check.count()) {
      await check.click();
      await row.getByText("Retry", { exact: true }).waitFor();
      console.log(await row.getByRole("status").innerText());
      if (i === 0 && (await row.innerText()).includes("unavailable")) {
        await check.click();
        await row.getByText("Retry", { exact: true }).waitFor();
        console.log("Retry", await row.getByRole("status").innerText());
      }
    } else console.log("manual only");
    const options = row.locator("select option");
    if ((await options.count()) > 1) {
      await row.locator("select").selectOption({ index: 1 });
      assert.notDeepEqual(await names(), original);
      await btn("Undo").click();
      assert.deepEqual(await names(), original);
      console.log("swap and undo passed", i);
    } else console.log("no alternatives", i);
  }
  await p.reload();
  await p.locator(".recoveryrow b").nth(2).waitFor();
  assert.deepEqual(await names(), original);
  assert(await p.evaluate(() => document.body.scrollWidth <= innerWidth));
  console.log("reload and mobile passed");
} finally {
  await b.close();
}

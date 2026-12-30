import { chromium } from "playwright-core";
import assert from "node:assert/strict";
const b = await chromium.launch({ channel: "chrome" });
try {
  const p = await b.newPage({ viewport: { width: 390, height: 844 } });
  p.setDefaultTimeout(12000);
  const btn = (name) => p.getByRole("button", { name }).first();
  const place = (id, name, group) => ({
    id,
    name,
    group,
    kind: "Example",
    area: "Goa",
    map: "https://example.org",
    source: "https://example.org",
  });
  let checks = 0;
  await p.route("**/api/travel?*", (r) =>
    r.fulfill({
      json: {
        matches: [{ name: "Goa", country: "India", lat: 15, lon: 74 }],
        index: 0,
        places: [],
      },
    }),
  );
  await p.route("**/api/options", (r) =>
    r.fulfill({
      json: {
        places:
          r.request().postDataJSON().kind === "food"
            ? [
                {
                  ...place("eat-1", "Dinner", 1),
                  price: 500,
                  low: 300,
                  provider: "Test",
                },
              ]
            : [{ ...place("tour-1", "Walk", 2), price: 800, provider: "Test" }],
      },
    }),
  );
  await p.route("**/api/hotels", (r) => {
    if (r.request().postDataJSON().token)
      return ++checks === 1
        ? r.fulfill({ status: 503, json: { error: "Busy" } })
        : r.fulfill({
            json: {
              rooms: [
                { name: "Twin", provider: "Partner", rate: { total: 3000 } },
              ],
            },
          });
    return r.fulfill({
      json: {
        checked: Date.now(),
        hotels: ["Bay", "Hill"].map((name, i) => ({
          ...place("rate-" + name, name, 0),
          token: "test" + i,
          rate: { total: 3000 + i * 1000 },
        })),
      },
    });
  });
  await p.goto("http://localhost:3010/");
  await btn("Find places").click();
  await p.locator("article.pick").nth(2).waitFor();
  await btn(/Add top picks/).click();
  const ops = process.argv.includes("--operations");
  if (ops) await p.getByText(/Open saved trip in Operations/).click();
  await btn(ops ? "Check live offer" : "Check offer").click();
  await btn("Retry").click();
  await p.getByText(/Partner · Twin/).waitFor();
  const change = () => p.getByLabel("Replace Bay").selectOption("rate-Hill");
  await change();
  await p.getByLabel("Replace Hill").waitFor();
  await btn("Undo").click();
  await change();
  await p.reload();
  if (!ops) await btn(/Saved \(3/).click();
  await p.getByLabel("Timeline").selectOption("1");
  await btn("Restore checkpoint").click();
  await p.getByLabel("Replace Bay").waitFor();
  if (ops) {
    await p.getByText("Return to travel planner →").click();
    await btn(/Saved \(3/).click();
    await p.getByLabel("Replace Bay").waitFor();
  }
  assert.equal(await p.getByLabel("Total quote").first().inputValue(), "3000");
  assert.equal(checks, 2);
  assert(await p.evaluate(() => document.body.scrollWidth <= innerWidth));
  console.log("Passed recovery flow on mobile");
} finally {
  await b.close();
}

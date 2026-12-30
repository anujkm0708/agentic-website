import assert from "node:assert/strict";
import { chromium } from "playwright-core";
const b = await chromium.launch({ channel: "chrome" });
try {
  const p = await b.newPage({ viewport: { width: 390, height: 844 } });
  p.setDefaultTimeout(9000);
  const btn = (name) => p.getByRole("button", { name }).first();
  const search = () => btn("Find places").click();
  const hotel = (name, total) => ({
    id: "rate-" + name,
    token: "token1",
    name,
    rate: { total, inclusive: true },
    map: "https://example.com",
    source: "https://example.com",
    group: 0,
    area: "Goa",
    kind: "Hotel",
  });
  await p.route("**/api/travel?*", (r) =>
    r.fulfill({
      json: {
        matches: [{ name: "Goa", country: "India", lat: 15, lon: 74 }],
        index: 0,
        places: [],
      },
    }),
  );
  let count = 0;
  await p.route("**/api/hotels", (r) => {
    const q = r.request().postDataJSON();
    count++;
    assert.equal(q.guests, 2);
    assert.equal(q.destination, "Goa, India");
    const out = q.token
      ? {
          rooms: [
            {
              name: "Double room",
              provider: "Example",
              rate: { total: 12000, inclusive: true },
              link: "https://example.com/offer",
            },
          ],
        }
      : { hotels: [hotel("Alpha", 12000), hotel("Beta", 13000)] };
    return r.fulfill({ json: { checked: Date.now(), ...out } });
  });
  await p.goto("http://localhost:3010/");
  await p.route("**/api/options", (r) => r.fulfill({ json: { places: [] } }));
  await search();
  await p.getByText("Alpha", { exact: true }).waitFor();
  await btn(/Stays/).click();
  assert.equal(await p.locator("article").count(), 1);
  await btn("Check rooms").click();
  await p.getByText("Double room").waitFor();
  assert.equal(
    await p.getByText("View deal", { exact: false }).getAttribute("href"),
    "https://example.com/offer",
  );
  assert(await p.evaluate(() => document.body.scrollWidth <= innerWidth));
  await btn("All prices").click();
  assert.equal(await p.locator("article").count(), 2);
  await p.getByLabel("Stay limit").fill("9000");
  await p.getByText(/No prices fit/).waitFor();
  await p.getByLabel("Stay limit").fill("12000");
  await btn("Save Alpha").click();
  await btn(/Saved \(1/).click();
  assert.equal(await p.getByLabel("Total quote").inputValue(), "12000");
  assert.equal(count, 2);
  console.log("Fixture-backed browser checks passed");
} finally {
  await b.close();
}

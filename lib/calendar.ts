import { chromium } from "playwright-core";
import { walks } from "./experiences.ts";
let running = false;
// Read public departure times in an isolated, temporary browser. No checkout.
export async function departures(slug: string, date: string) {
  if (!walks.includes(slug) || running) throw Error("Calendar unavailable");
  running = true;
  try {
    const browser = await chromium.launch({
      channel: "chrome",
      headless: true,
    });
    const timer = setTimeout(() => void browser.close(), 55000);
    try {
      const p = await browser.newPage({
        timezoneId: "Asia/Kolkata",
        locale: "en-IN",
        acceptDownloads: false,
        serviceWorkers: "block",
      });
      p.setDefaultTimeout(8000);
      await p.route("**/*", (r) => {
        const url = new URL(r.request().url());
        return url.origin === "https://makeithappen.co.in" &&
          !["media", "font", "image"].includes(r.request().resourceType())
          ? r.continue()
          : r.abort();
      });
      await p.goto("https://makeithappen.co.in/product/" + slug + "/", {
        waitUntil: "domcontentloaded",
        timeout: 32000,
      });
      await p.locator("#tour-book-now:visible").first().click();
      await p
        .getByText(/Standard \(Join/)
        .filter({ visible: true })
        .first()
        .click();
      const input = p.locator("input.element_from:visible").first();
      await input.click();
      const month = p.locator(".ph-month:visible").first();
      const [y, m, d] = date.split("-");
      const goal = new Date(date + "T12:00:00Z").toLocaleDateString("en-US", {
        month: "long",
        year: "numeric",
        timeZone: "UTC",
      });
      for (let i = 0; i < 4; i++) {
        const label = (await month.innerText()).trim();
        if (label === goal) break;
        if (i === 3) throw Error("Month out of range");
        await p
          .getByText("❯", { exact: true })
          .filter({ visible: true })
          .first()
          .click();
        await p
          .locator(".ph-month:visible")
          .filter({ hasText: label })
          .waitFor({ state: "hidden" });
        await p.waitForTimeout(2800);
      }
      const cell = p
        .locator(
          ".ph-calendar-date:visible:not(.booking-disabled):not(.de-active)",
        )
        .filter({ hasText: d })
        .first();
      await cell.waitFor({ timeout: 12000 });
      await cell.click();
      await p.waitForTimeout(1800);
      if ((await input.inputValue()) !== [d, m, y].join("/"))
        throw Error("Date mismatch");
      const select = p.locator("select.phive_book_timings:visible").first();
      await select.waitFor();
      await select
        .locator("option:enabled")
        .filter({ hasText: /\d+:\d+|\d+\s*(am|pm)/i })
        .first()
        .waitFor({ state: "attached", timeout: 8000 });
      const labels = await select.locator("option:enabled").allTextContents();
      const slots = labels
        .filter(
          (x) =>
            /\d+:\d+|\d+\s*(am|pm)/i.test(x) &&
            !/sold out|unavailable|fully booked/i.test(x),
        )
        .map((x) => ({ time: x.trim(), providers: "" }));
      if (!slots.length) throw Error("No times confirmed");
      return { slots };
    } finally {
      clearTimeout(timer);
      await browser.close();
    }
  } finally {
    running = false;
  }
}

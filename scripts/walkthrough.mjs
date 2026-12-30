import { chromium } from "playwright-core";
import { spawn } from "node:child_process";
import { once } from "node:events";
import { setTimeout as wait } from "node:timers/promises";
const browser = await chromium.launch({ channel: "chrome" });
const page = await browser.newPage({ viewport: { width: 1440, height: 1190 } });
const button = (name) => page.getByRole("button", { name });
const see = (text) =>
  page.getByText(text, { exact: true }).first().waitFor({ timeout: 55000 });
const film = spawn(
  "ffmpeg",
  [
    "-loglevel",
    "error",
    "-y",
    "-f",
    "image2pipe",
    "-framerate",
    "10",
    "-i",
    "pipe:0",
    "-vf",
    "fps=30",
    "-c:v",
    "libx264",
    "-pix_fmt",
    "yuv420p",
    "-preset",
    "veryfast",
    "-crf",
    "17",
    "-movflags",
    "+faststart",
    "demo/AgentTimeMachine.mp4",
  ],
  { stdio: ["pipe", "ignore", "inherit"] },
);
const done = once(film, "close");
async function capture(n = 1) {
  const frame = await page.screenshot({ type: "jpeg", quality: 93 });
  for (let i = 0; i < n; i++)
    if (!film.stdin.write(frame)) await once(film.stdin, "drain");
}
async function caption(step, text) {
  await page.evaluate(
    ([step, text]) => {
      const el = document.getElementById("caption");
      el.querySelector("b").textContent = step;
      el.querySelector("span").textContent = text;
    },
    [step, text],
  );
}
async function scene(step, text, n = 46) {
  await caption(step, text);
  await wait(320);
  await capture(n);
}
async function motion(end) {
  const start = Date.now();
  do {
    const tick = Date.now();
    await capture();
    await wait(Math.max(0, 100 - Date.now() + tick));
    if (Date.now() - start > 13000) throw Error("Stopped at " + end);
  } while (!(await page.getByText(end, { exact: true }).first().isVisible()));
}
try {
  await page.goto("http://localhost:3010/studio");
  await see("3/3 CONNECTED");
  await page.evaluate(() => {
    const caption = document.createElement("div");
    caption.id = "caption";
    caption.style.cssText =
      "display:flex;align-items:center;gap:30px;color:white;background:#171820;position:fixed;bottom:0;left:0;right:0;height:108px;padding:0 70px;font:500 23px -apple-system,sans-serif;border-top:2px solid #828fff;z-index:9999";
    caption.innerHTML =
      '<b style="font:600 17px monospace;color:#b3baff;letter-spacing:1px;white-space:nowrap"></b><span></span>';
    document.body.append(caption);
  });
  await scene(
    "AGENT TIME MACHINE",
    "What if an agent books your room and tour, then the restaurant rejects your order?",
    58,
  );
  await button("Connections").click();
  await scene(
    "01   CONNECT",
    "Three independent local sites supply room, tour and pizza listings. All transactions are simulated.",
  );
  await button("Workflow").click();
  await page
    .getByLabel("Trip request")
    .fill(
      "Plan a night for two in the Garden Room, a Seal Rocks Cruise and a Garden Veggie pizza.",
    );
  await scene(
    "02   PLAN",
    "Gemini selects from the partner catalogs. The app checks each choice before you approve it.",
  );
  await button("Generate").click();
  await capture(12);
  await see("In preview");
  await scene(
    "03   PREVIEW",
    "The room, cruise and dinner come to ₹11,000. No reservations have been made.",
    54,
  );
  const limit = page.getByLabel("Spending limit");
  await limit.fill("9000");
  await scene(
    "04   PROTECT",
    "Lower the limit to ₹9,000 and the app blocks execution. The model cannot override the budget.",
  );
  await limit.fill("12000");
  await button(/Approve & run/).hover();
  await scene(
    "05   APPROVE",
    "Restore the ₹12,000 limit and approve the simulation. We deliberately trigger a dinner failure.",
  );
  await caption(
    "06   EXECUTE",
    "Watch the network. Each partner record is checked before the next step begins.",
  );
  await button(/Approve & run/).click();
  await motion("Interrupted");
  await scene(
    "07   INTERRUPTED",
    "Dinner failed. The room and tour are still confirmed. Keep them or review a recovery plan.",
    54,
  );
  await button("Review recovery").click();
  await page.getByRole("checkbox").first().uncheck();
  await scene(
    "08   CHOOSE",
    "Undo just the cruise for a ₹3,000 refund and keep the room.",
  );
  await page.getByRole("checkbox").first().check();
  await scene(
    "09   REVIEW",
    "Or cancel both. The preview shows a simulated ₹500 fee and ₹9,500 expected back.",
  );
  await caption(
    "10   REVERSE",
    "The tour is cancelled first, then the room. Both partners verify the original booking codes.",
  );
  await button("Approve cancellations").click();
  await motion("Recovered");
  await scene(
    "11   RECONCILE",
    "₹3,000 refunded. ₹6,500 still pending. Only ₹500 in fees once the pending refund clears.",
    65,
  );
  await button("View receipts").click();
  await page.getByLabel("Inspect checkpoint").press("Home");
  await scene(
    "12   REWIND",
    "Move back to the first checkpoint. The guesthouse confirmation is preserved in SQLite.",
  );
  await page.getByLabel("Inspect checkpoint").press("End");
  await scene(
    "13   VERIFY",
    "Five checkpoints show the original bookings, the rejection and both verified cancellations.",
    48,
  );
  await button("Workflow").first().click();
  await scene(
    "AGENT TIME MACHINE",
    "Preview the plan. Approve each recovery. Export the receipts for follow-up.",
    52,
  );
} finally {
  film.stdin.end();
  await browser.close();
  console.log("Video encoder exit", await done);
}

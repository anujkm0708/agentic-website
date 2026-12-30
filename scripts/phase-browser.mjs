import { chromium } from "playwright-core";
import assert from "node:assert/strict";
const b = await chromium.launch({ channel: "chrome" });
try {
  const p = await b.newPage();
  p.setDefaultTimeout(12000);
  const btn = (name) => p.getByRole("button", { name, exact: true });
  await p.goto("http://localhost:3010/studio");
  await p.getByText("3/3 CONNECTED").waitFor();
  await btn("Inspect Harbor Tours").click();
  await p.getByText("get_tours_state", { exact: true }).waitFor();
  await btn("Connections").click();
  await p.getByLabel("Website origin").fill("http://127.0.0.1:8080");
  await btn("Connect catalogue").click();
  await btn("Disconnect").click();
  await btn("Workflow").click();
  await btn("Reject plan").click();
  await p.getByText(/Plan rejected and recorded/).waitFor();
  await btn("Reset trip").click();
  await p.getByLabel("Service order").selectOption("tour");
  await btn("Approve & run simulation").click();
  await btn("Pause workflow").click();
  await btn("Resume workflow").waitFor();
  await p.reload();
  await btn("Resume workflow").click();
  await p.getByText("Interrupted", { exact: true }).first().waitFor();
  await p.getByText("Manual review", { exact: true }).waitFor();
  await p.locator("summary").filter({ hasText: "Live requests" }).click();
  const logs = await p.locator(".wirelog").innerText();
  assert(logs.includes('"providerStatus":"rejected"'));
  assert(logs.includes("Harbor Tours"));
  console.log(
    "Connection, graph, rejection, pause, resume, tour-first failure and trace passed",
  );
} finally {
  await b.close();
}

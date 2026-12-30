import type { Run } from "./ledger.ts";
import { nextTask, expires, type Receipt } from "./engine.ts";

const endpoints = [
  "http://127.0.0.1:8080",
  "http://127.0.0.1:8081",
  "http://[::1]:8083",
];
export function departure(tour: string | null) {
  const date = new Date();
  date.setHours(12, 0, 0, 0);
  date.setDate(date.getDate() + 53);
  const day = tour === "Sea Wall History Walk" ? 0 : 5;
  while (date.getDay() !== day) date.setDate(date.getDate() + 1);
  return [
    date.getFullYear(),
    String(date.getMonth() + 1).padStart(2, "0"),
    String(date.getDate()).padStart(2, "0"),
  ].join("-");
}
export async function verifyStep(run: Run) {
  const reverse = run.phase === "Reversing";
  if (!reverse && run.phase !== "Running") throw Error("Invalid phase");
  const i = reverse
    ? run.undo[0]
    : nextTask(run.items, run.events, run.tourFirst);
  if (reverse && run.date && Date.now() >= expires(run.date))
    throw Error("Window closed");
  const prior = run.events.find((e) => e.index === i);
  if (!endpoints[i] || !run.items[i] || (reverse && (!prior || i === 2)))
    throw Error("Invalid action");
  const call = async (op: string) => {
    const res = await fetch(endpoints[i] + "/simulation", {
      method: "POST",
      redirect: "error",
      cache: "no-store",
      signal: AbortSignal.timeout(6000),
      headers: { "Content-Type": "application/json", "X-ATM-Demo": "1" },
      body: JSON.stringify({
        op,
        id: run.id,
        item: run.items[i],
        ref: prior?.ref,
        date: run.date,
        fail: i === 2 && run.fail,
      }),
    });
    if (!res.ok) throw Error("Partner unavailable");
    return res.json();
  };
  const issued = await call(reverse ? "cancel" : "book");
  const verified = await call("lookup");
  const status = reverse
    ? "cancelled"
    : i === 2 && run.fail
      ? "rejected"
      : "confirmed";
  if (
    verified.index !== i ||
    verified.item !== run.items[i] ||
    verified.date !== run.date ||
    verified.status !== status ||
    issued.status !== status ||
    !verified.ref ||
    verified.ref !== issued.ref ||
    (reverse && verified.ref !== prior?.ref)
  )
    throw Error("Unconfirmed result");
  return { index: i, ref: verified.ref, providerStatus: status } as Pick<
    Receipt,
    "index" | "ref" | "providerStatus"
  >;
}

export const prices = [7000, 3000, 1000];
export function total(items: (string | null)[]) {
  return items.reduce((s, item, i) => s + (item ? prices[i] : 0), 0);
}
export type Receipt = {
  index: number;
  ref: string;
  providerStatus?: "confirmed" | "cancelled" | "rejected";
  state: "Confirmed" | "Rejected" | "Cancelled" | "Pending refund";
  time: string;
};
export function validate(items: (string | null)[], budget: number) {
  if (!items.some(Boolean)) return "Choose at least one service.";
  if (!Number.isInteger(budget) || budget < 1 || budget > 1000000)
    return "Enter a whole rupee budget up to 1,000,000.";
  if (total(items) > budget)
    return "Over budget. Remove a service or raise the limit.";
  return "";
}
export function checkpoint(
  events: Receipt[],
  i: number,
  fail: boolean,
): Receipt[] {
  if (events.some((r) => r.index === i || r.state === "Rejected"))
    return events;
  return [
    ...events,
    {
      index: i,
      state: i === 2 && fail ? "Rejected" : "Confirmed",
      ref: "SIM-" + crypto.randomUUID().slice(0, 8).toUpperCase(),
      time: new Date().toISOString(),
    },
  ];
}
export function cancel(events: Receipt[], i: number): Receipt[] {
  const record = events.find((r) => r.index === i);
  if (
    !record ||
    record.state !== "Confirmed" ||
    events.filter((r) => r.index === i).length !== 1 ||
    i === 2
  )
    return events;
  return [
    ...events,
    {
      ...record,
      state: i === 0 ? "Pending refund" : "Cancelled",
      time: new Date().toISOString(),
    },
  ];
}

export function outcome(events: Receipt[]) {
  const latest = new Map(events.map((event) => [event.index, event]));
  const report = { retained: 0, refunded: 0, pending: 0, fees: 0 };
  for (const [i, event] of latest) {
    if (event.state === "Confirmed") report.retained += prices[i];
    if (event.state === "Cancelled") report.refunded += prices[i];
    if (event.state === "Pending refund") {
      report.fees += 500;
      report.pending += prices[i] - 500;
    }
  }
  return report;
}

// Final food orders depend on every selected reversible service.
export function sequence(items: (string | null)[], tourFirst = false) {
  const order = (tourFirst ? [1, 0, 2] : [0, 1, 2]).filter((i) => items[i]);
  return order.map((index, i) => ({ index, requires: order.slice(0, i) }));
}
export function nextTask(
  items: (string | null)[],
  events: Receipt[],
  tourFirst = false,
) {
  return (
    sequence(items, tourFirst).find(
      (s) =>
        !events.some((e) => e.index === s.index) &&
        s.requires.every((j) =>
          events.some((e) => e.index === j && e.state === "Confirmed"),
        ),
    )?.index ?? -1
  );
}
export function expires(date: string) {
  return Date.parse(date + "T00:00:00Z");
}
export function reviewFlags(events: Receipt[], date: string) {
  return events.flatMap((e, i) => {
    if (events.slice(i + 1).some((x) => x.index === e.index)) return [];
    if (e.state === "Pending refund")
      return ["Verify the outstanding guesthouse refund against the receipt."];
    if (e.state === "Rejected")
      return ["Dinner was rejected. Arrange another meal if needed."];
    if (e.state === "Confirmed" && e.index === 2)
      return ["Dinner is final. Contact the restaurant for any changes."];
    if (e.state === "Confirmed" && Date.now() >= expires(date))
      return [
        "Cancellation window closed. Contact the provider for " + e.ref + ".",
      ];
    return [];
  });
}

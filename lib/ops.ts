export const names = [
  "Tidewhistle Guesthouse",
  "Harbor Tours",
  "Little Oven Pizza",
  "Bay Inn · simulator",
  "River Boats · simulator",
  "Garden Kitchen · simulator",
];
export const fields = ["Name", "Email", "Phone"];
export const needs = [[0], [0, 1], [0]];
export const base = [7000, 3000, 1000];
export const faults = [
  "None",
  "Unavailable stay",
  "Lost tour response",
  "Dinner rejected",
  "Dinner price +500",
  "Duplicate request",
  "Cancellation failure",
];
export type Policy = {
  enabled: boolean;
  trusted: boolean;
  until: number;
  limit: number;
  allow: boolean[];
};
export const defaults = (): Policy[] =>
  names.map((_, i) => ({
    enabled: true,
    trusted: false,
    until: 0,
    limit: base[i % 3] + 500,
    allow: fields.map((_, j) => needs[i % 3].includes(j)),
  }));
export type Task = {
  agent: number;
  item: string;
  cost: number;
  state: string;
  ref?: string;
};
export type Entry = {
  time: string;
  agent: number;
  tool: string;
  ms: number;
  request: Record<string, unknown>;
  response: string;
};
export type Job = {
  id: string;
  title: string;
  date: string;
  budget: number;
  phase: string;
  version: number;
  fault: string;
  tasks: Task[];
  log: Entry[];
  created: string;
  started?: number;
  recovering: boolean;
  hadFailure: boolean;
};
export function blocked(
  rule: Policy,
  i: number,
  cost: number,
  now = Date.now(),
) {
  if (!rule?.enabled || !rule.trusted) return "Enable and trust this agent";
  if (rule.until && rule.until <= now) return "Permission expired";
  if (cost > rule.limit) return "Raise the agent limit or replace this service";
  if (needs[i % 3].some((j) => !rule.allow[j]))
    return (
      "Missing permission for " +
      needs[i % 3]
        .filter((j) => !rule.allow[j])
        .map((j) => fields[j])
        .join(", ")
    );
  return "";
}
export function summary(j: Job) {
  const sum = (s: string) =>
    j.tasks.filter((t) => t.state === s).reduce((a, t) => a + t.cost, 0);
  const fee = j.tasks[0].state === "Cancelled" ? 500 : 0;
  return {
    planned: j.tasks.reduce((s, t) => s + t.cost, 0),
    held: sum("Confirmed"),
    fee,
    pending: fee ? j.tasks[0].cost - fee : 0,
    refunded: j.tasks[1].state === "Cancelled" ? j.tasks[1].cost : 0,
  };
}
export function batch(j: Job) {
  const pending = j.tasks.filter(
    (t) =>
      t.state === "Failed" || t.state === "Pending" || t.state === "Unknown",
  );
  return j.recovering
    ? j.tasks
        .filter((t) => t.state === "Confirmed" && t.agent % 3 !== 2)
        .reverse()
    : pending.some((t) => t.agent % 3 !== 2)
      ? pending.filter((t) => t.agent % 3 !== 2)
      : pending;
}

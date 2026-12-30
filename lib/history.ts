import { checkpoint, inspect } from "../sdk/index.js";
import type { Place, Vacation } from "./travel.ts";
import type { Hotel } from "./hotels.ts";
export type Step = {
  label: string;
  time: number;
  places: Place[];
  costs: Record<string, string>;
  parent: number;
  note?: string;
};
export type Plan = {
  ids: string[];
  costs: Record<string, string>;
  data: { places: Place[] };
  history?: Step[];
};
export function snapshot(
  plan: Plan,
  label: string,
  parent: number,
  note?: string,
): Step {
  const places = plan.ids
    .map((id) => plan.data.places.find((p) => p.id === id))
    .filter(Boolean) as Place[];
  return {
    label,
    parent,
    time: Date.now(),
    places,
    note,
    costs: Object.fromEntries(
      places.map((p) => [p.id, plan.costs[p.id] || ""]),
    ),
  };
}
export function totalStep(s: Step) {
  return s.places.reduce((sum, p) => sum + Number(s.costs[p.id] || 0), 0);
}
export function record<T extends Plan>(
  before: T,
  next: T,
  label: string,
  note?: string,
  parent?: number,
): T {
  const history = before.history?.slice() || [];
  if (!history.length) history.push(snapshot(before, "Starting shortlist", -1));
  const last = history.length - 1;
  const edit =
    label.startsWith("Estimate · ") &&
    history[last].label === label &&
    Date.now() - history[last].time < 2000;
  if (edit) history.pop();
  return {
    ...next,
    history: checkpoint(
      history,
      snapshot(next, label, parent ?? history.length - 1, note),
    ),
  };
}
export function restore<T extends Plan>(
  plan: T,
  index: number,
  undo = false,
): T {
  const step: Step = inspect(plan.history || [], index);
  const ids = step.places.map((p) => p.id);
  const places = plan.data.places
    .filter((p) => !ids.includes(p.id) && !/^(rate|eat|tour)-/.test(p.id))
    .concat(step.places);
  return record(
    plan,
    { ...plan, ids, costs: step.costs, data: { ...plan.data, places } },
    (undo ? "Undo to " : "Restore ") + step.label,
    "Historical estimates. Recheck offers before booking.",
    undo ? step.parent : undefined,
  );
}
export function estimate(p: Place, t: Vacation) {
  return (p as Hotel).rate?.total ?? (p.price || 0) * t.guests;
}
export function swap<T extends Plan>(
  plan: T,
  id: string,
  p: Place,
  t: Vacation,
): T {
  const old = plan.data.places.find((x) => x.id === id);
  const value = estimate(p, t);
  const others = plan.ids.filter((x) => x !== id);
  if (
    !old ||
    !plan.ids.includes(id) ||
    old.group !== p.group ||
    plan.ids.includes(p.id) ||
    !Number.isFinite(value) ||
    value <= 0 ||
    others.some((k) => !plan.costs[k]) ||
    others.reduce((s, k) => s + Number(plan.costs[k]), value) > t.budget
  )
    throw Error("Replacement requires known prices within budget");
  const costs = { ...plan.costs, [p.id]: String(value) };
  delete costs[id];
  const places = plan.data.places
    .filter(
      (x) => x.id !== p.id && (x.id !== id || !/^(rate|eat|tour)-/.test(id)),
    )
    .concat(p);
  return record(
    plan,
    {
      ...plan,
      ids: plan.ids.map((x) => (x === id ? p.id : x)),
      costs,
      data: { ...plan.data, places },
    },
    "Replace " + old.name + " → " + p.name,
  );
}

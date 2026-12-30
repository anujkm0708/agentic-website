import type { Vacation, Location, Place } from "../lib/travel";
import type { Step } from "../lib/history";
type Discovery = {
  matches: Location[];
  index: number;
  places: Place[];
  partial: boolean;
  asOf?: string;
};
export type Saved = {
  history?: Step[];
  trip: Vacation;
  data: Discovery;
  ids: string[];
  costs: Record<string, string>;
};
export const key = "atm:holiday:1";
export const archiveKey = (l: Location) => key + ":" + l.lat + "," + l.lon;

export function storePlan(value: Saved) {
  localStorage.setItem(key, JSON.stringify(value));
  const id = archiveKey(value.data.matches[value.data.index]);
  if (value.ids.length || value.history?.length)
    localStorage.setItem(
      id,
      JSON.stringify({
        ...value,
        data: {
          ...value.data,
          places: value.data.places.filter((p) => value.ids.includes(p.id)),
        },
      }),
    );
  else localStorage.removeItem(id);
}
export const offersKey = "atm:operations:offers";
export function fingerprint(s: Saved) {
  return JSON.stringify([s.trip, archiveKey(s.data.matches[s.data.index])]);
}

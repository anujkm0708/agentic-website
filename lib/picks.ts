import type { Place } from "./travel.ts";
import type { Hotel } from "./hotels.ts";
export const amount = (p: Place) => (p as Hotel).rate?.total ?? p.price;
export function rank(places: Place[], limit: number) {
  const score = (p: Place) => {
    const n = Math.max(0, p.reviews || 0);
    const weighted = p.rating ? (p.rating * n + 4 * 40) / (n + 40) : 3.7;
    return (
      weighted +
      Math.min(0.12, Math.log10(n + 1) * 0.03) +
      (p.table ? 0.07 : 0) -
      (0.28 * (amount(p) || 0)) / Math.max(1, limit)
    );
  };
  return places
    .filter((p) => amount(p) > 0 && amount(p) <= limit)
    .sort((a, b) => score(b) - score(a) || amount(a) - amount(b));
}
export function range(text: string) {
  const m = text
    ?.replace(/[,\s]/g, "")
    .match(/^(?:₹|INR)(\d+)(?:[–—-]₹?(\d+))?$/i);
  if (!m || +m[1] <= 0 || +m[2] < +m[1]) return;
  return { low: +m[1], price: +(m[2] || m[1]) };
}
export function safeLink(x?: string) {
  try {
    const u = new URL(x || "");
    if (
      u.protocol === "https:" &&
      !u.username &&
      !u.password &&
      !u.hostname.endsWith("serpapi.com")
    )
      return u.href;
  } catch {}
}
type Local = {
  title: string;
  place_id: string;
  data_cid?: string;
  price?: string;
  rating?: number;
  reviews?: number;
  type?: string;
  address?: string;
  phone?: string;
  links?: { website?: string };
  website?: string;
  reserve_a_table?: string;
  reservation_token?: string;
  open_state?: string;
};
export type Results = {
  error?: string;
  local_results?: Local[];
  organic_results?: {
    title: string;
    link: string;
    rich_snippet?: {
      top?: {
        detected_extensions?: {
          price: number;
          currency: string;
          rating: number;
          reviews: number;
        };
      };
    };
  }[];
};
export function restaurants(list: Local[], maps: Local[], destination: string) {
  const out: Place[] = [];
  for (const x of list) {
    const r = range(x.price || "");
    if (!r || !x.title || !/^\d+$/.test(x.place_id)) continue;
    const m = maps.find((p) => p.data_cid === x.place_id);
    if (/permanently closed|temporarily closed/i.test(m?.open_state || ""))
      continue;
    const map = "https://www.google.com/maps?cid=" + x.place_id;
    const phone = (x.phone || m?.phone || "").replace(/[ ()-]/g, "");
    out.push({
      id: "eat-" + x.place_id,
      name: x.title,
      kind: x.type || "Restaurant",
      group: 1,
      area: x.address || destination,
      map,
      source: map,
      web: safeLink(x.links?.website || m?.website),
      phone: /^\+?\d{7,16}$/.test(phone) ? phone : undefined,
      table: x.reservation_token || m?.reservation_token,
      reserve: safeLink(x.reserve_a_table || m?.reserve_a_table),
      rating: x.rating,
      reviews: x.reviews,
      provider: "Google Local",
      ...r,
    });
  }
  return out;
}
type SlotData = {
  error?: string;
  search_information?: { date: string; party_size: number };
  booking_providers?: { source: string }[];
  reservation_options?: {
    time_slots?: {
      available: boolean;
      time_iso8601: string;
      booking_options?: { booking_provider_index: number }[];
    }[];
  }[];
};
export function tables(data: SlotData, date: string, guests: number) {
  if (
    data.search_information?.date !== date ||
    Number(data.search_information.party_size) !== guests
  )
    throw Error("Mismatched table search");
  const slots = new Map<string, Set<string>>();
  for (const group of data.reservation_options || [])
    for (const s of group.time_slots || []) {
      if (!s.available || !s.time_iso8601?.startsWith(date + "T")) continue;
      const t = s.time_iso8601.slice(11, 16);
      const providers = slots.get(t) || new Set<string>();
      for (const o of s.booking_options || []) {
        const name = data.booking_providers?.[o.booking_provider_index]?.source;
        if (name) providers.add(name);
      }
      slots.set(t, providers);
    }
  return [...slots]
    .sort()
    .map(([time, names]) => ({ time, providers: [...names].join(", ") }));
}

import { z } from "zod";
import type { Place } from "./travel.ts";
export const hotelQuery = z
  .object({
    destination: z.string().trim().min(2).max(180),
    start: z.iso.date(),
    end: z.iso.date(),
    guests: z.number().int().min(1).max(10),
    token: z
      .string()
      .regex(/^[a-zA-Z0-9_=-]{4,512}$/)
      .optional(),
  })
  .strict()
  .refine((q) => q.end > q.start);
export type Query = z.infer<typeof hotelQuery>;
export type Rate = { total: number; inclusive: boolean };
export type Hotel = Place & { rate: Rate; token?: string };
export type Room = {
  name: string;
  provider: string;
  link?: string;
  rate: Rate;
  capacity?: number;
};
type Raw = {
  overall_rating?: number;
  reviews?: number;
  total_rate?: {
    extracted_after_taxes_fees?: number;
    extracted_lowest?: number;
    lowest?: string;
  };
  name?: string;
  link?: string;
  num_guests?: number;
  property_token?: string;
  type?: string;
  gps_coordinates?: { latitude: number; longitude: number };
  source?: string;
  rooms?: Raw[];
  rates?: Raw[];
};
type Feed = {
  properties?: Raw[];
  featured_prices?: Raw[];
  prices?: Raw[];
  search_parameters?: Record<string, unknown>;
  error?: string;
};
function price(p: Raw): Rate | undefined {
  const r = p.total_rate;
  if (!r || (r.lowest && /[$€£¥]/.test(r.lowest))) return;
  const amount = r.extracted_after_taxes_fees ?? r.extracted_lowest;
  if (typeof amount === "number" && Number.isFinite(amount) && amount > 0)
    return {
      total: Math.ceil(amount),
      inclusive: r.extracted_after_taxes_fees != null,
    };
}
function safe(link?: string) {
  try {
    const u = new URL(link || "");
    if (
      u.protocol === "https:" &&
      !u.username &&
      !u.password &&
      u.hostname.includes(".") &&
      !u.hostname.endsWith("serpapi.com")
    )
      return u.href;
  } catch {}
}
export function normalize(feed: Feed, q: Query) {
  const params = feed.search_parameters;
  for (const [field, val] of Object.entries({
    currency: "INR",
    check_in_date: q.start,
    check_out_date: q.end,
    adults: q.guests,
    property_token: q.token,
  })) {
    if (params?.[field] != null && String(params[field]) !== String(val))
      throw Error("Provider search mismatch");
  }
  const hotels: Hotel[] = [],
    rooms: Room[] = [];
  const seen = new Set<string>();
  if (!q.token) {
    for (const p of feed.properties || []) {
      const rate = price(p);
      if (
        !rate ||
        !p.name ||
        (p.type && p.type !== "hotel") ||
        (p.num_guests && p.num_guests < q.guests)
      )
        continue;
      const token = /^[a-zA-Z0-9_=-]{4,512}$/.test(p.property_token || "")
        ? p.property_token
        : undefined;
      const id = "rate-" + (token || p.name);
      if (seen.has(id)) continue;
      seen.add(id);
      const label = encodeURIComponent(p.name + ", " + q.destination);
      const coords = p.gps_coordinates;
      hotels.push({
        id,
        token,
        rate,
        rating: p.overall_rating,
        reviews: p.reviews,
        group: 0,
        kind: /resort/i.test(p.name) ? "Resort" : "Hotel",
        name: p.name,
        area: q.destination,
        web: safe(p.link),
        map:
          "https://www.google.com/maps/search/?api=1&query=" +
          (coords ? coords.latitude + "," + coords.longitude : label),
        source: "https://www.google.com/travel/hotels?q=" + label,
      });
    }
  } else {
    for (const seller of [
      ...(feed.featured_prices || []),
      ...(feed.prices || []),
    ]) {
      for (const room of seller.rooms?.length ? seller.rooms : [seller]) {
        for (const opt of room.rates?.length ? room.rates : [room]) {
          const rate = price(opt),
            capacity = opt.num_guests ?? room.num_guests ?? seller.num_guests;
          if (!rate || (capacity && capacity < q.guests)) continue;
          const link = safe(opt.link) || safe(room.link) || safe(seller.link);
          const name = room.name || "Room type on provider site",
            provider = seller.source || "Hotel partner";
          const id = JSON.stringify([name, provider, rate.total]);
          if (seen.has(id)) continue;
          seen.add(id);
          rooms.push({ name, provider, rate, capacity, link });
        }
      }
    }
  }
  return {
    hotels: hotels.sort((a, b) => a.rate.total - b.rate.total),
    rooms: rooms.sort((a, b) => a.rate.total - b.rate.total),
    checked: Date.now(),
  };
}
export function withinBudget<T extends { rate: Rate }>(
  items: T[],
  limit: number,
) {
  return items.filter((item) => item.rate.total <= limit);
}

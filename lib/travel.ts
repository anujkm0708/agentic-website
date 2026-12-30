export const types = ["Stays", "Restaurants", "Tours"] as const;
export type Place = {
  id: string;
  name: string;
  kind: string;
  area: string;
  web?: string;
  phone?: string;
  map: string;
  source: string;
  group: number;
  price?: number;
  rating?: number;
  reviews?: number;
  low?: number;
  reserve?: string;
  table?: string;
  provider?: string;
  original?: string;
  slug?: string;
};
export type Location = {
  name: string;
  country: string;
  lat: number;
  lon: number;
  region: boolean;
  goa: boolean;
};
export type Vacation = {
  destination: string;
  start: string;
  end: string;
  guests: number;
  budget: number;
};
export function localDate(offset = 0) {
  const date = new Date();
  date.setDate(date.getDate() + offset);
  return [
    date.getFullYear(),
    String(date.getMonth() + 1).padStart(2, "0"),
    String(date.getDate()).padStart(2, "0"),
  ].join("-");
}
export function nights(t: Vacation) {
  return (Date.parse(t.end) - Date.parse(t.start)) / 86400000;
}
export function targets(t: Vacation) {
  const n = nights(t);
  return [
    Math.floor((t.budget * 0.5) / n),
    Math.floor((t.budget * 0.25) / (n + 1) / t.guests),
    Math.floor((t.budget * 0.25) / t.guests),
  ];
}
export const units = [
  "per night · whole group",
  "per day · per person",
  "per person · all tours",
];
export function searchLink(t: Vacation, g: number, name = "") {
  const q = [name, t.destination].filter(Boolean).join(", ");
  if (g === 0)
    return (
      "https://www.booking.com/searchresults.html?" +
      new URLSearchParams({
        ss: q,
        checkin: t.start,
        checkout: t.end,
        group_adults: String(t.guests),
        group_children: "0",
        no_rooms: String(Math.ceil(t.guests / 2)),
        selected_currency: "INR",
      })
    );
  if (g === 1)
    return (
      "https://www.google.com/maps/search/?api=1&query=" +
      encodeURIComponent((name ? "" : "restaurants in ") + q)
    );
  return (
    "https://www.getyourguide.com/s/?" +
    new URLSearchParams({ q, date_from: t.start, date_to: t.end })
  );
}
export function goaListings(): Place[] {
  return [
    [
      "Taj Fort Aguada Resort & Spa",
      "Beach resort",
      "Sinquerim",
      "https://www.tajhotels.com/en-in/hotels/taj-fort-aguada-goa",
    ],
    [
      "Chia Lounge",
      "Beach restaurant",
      "Mandrem",
      "https://chialounge.com/reserve",
    ],
    [
      "Fontainhas Heritage Walk",
      "Guided walk",
      "Panaji",
      "https://makeithappen.co.in/tour/fontainhas-heritage-walk/",
    ],
    [
      "Evening cruises",
      "River cruise",
      "Panaji",
      "https://goa-tourism.com/booking/evening_cruises/",
    ],
    [
      "North Goa sightseeing",
      "Day tour",
      "North Goa",
      "https://bookings.goa-tourism.com/Appln/UIL/ActivitiesHome?__Mode=AC002",
    ],
  ].map(([name, kind, area, web], i) => ({
    name,
    kind,
    area,
    web,
    id: "goa-" + i,

    group: Math.min(2, i),
    map:
      "https://www.google.com/maps/search/?api=1&query=" +
      encodeURIComponent(name + " " + area + " Goa"),
    source: web,
  }));
}

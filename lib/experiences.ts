import type { Place } from "./travel.ts";
import { safeLink, type Results } from "./picks.ts";
export const walks = [
  "fontainhas-heritage-walk",
  "old-goa-heritage-walk",
  "fort-aguada-port-and-jail-heritage-walk",
  "campal-heritage-walk",
  "saligao-village-saunter",
  "chandor-heritage-trail",
  "latin-quarter-food-trail",
  "margao-city-food-trail",
  "panjim-art-saunter",
  "aguad-night-heritage-walk",
  "feni-and-tapas-food-trail",
  "museum-of-goa-art-tour-with-high-tea",
  "chronicles-and-echoes-of-divar-island-with-lunch",
];
type Product = {
  slug: string;
  name: string;
  type: string;
  is_in_stock: boolean;
  is_purchasable: boolean;
  permalink: string;
  prices: { currency_code: string; price: string; currency_minor_unit: number };
  average_rating: string;
  review_count: number;
};
export function goa(products: Product[]) {
  const out: Place[] = [];
  for (const x of products) {
    if (
      !walks.includes(x.slug) ||
      !x.is_in_stock ||
      !x.is_purchasable ||
      x.type !== "phive_booking" ||
      x.prices?.currency_code !== "INR"
    )
      continue;
    const price = Math.ceil(
      Number(x.prices.price) / 10 ** x.prices.currency_minor_unit,
    );
    if (!(price > 0 && Number.isFinite(price))) continue;
    const web = "https://makeithappen.co.in/product/" + x.slug + "/";
    const name = x.name.replace(/&amp;|&#38;/g, "&").replace(/&#8217;/g, "’");
    out.push({
      id: "tour-" + x.slug,
      slug: x.slug,
      name,
      area: "Goa, India",
      group: 2,
      kind: "Guided experience",
      price,
      web,
      source: web,
      map:
        "https://www.google.com/maps/search/?api=1&query=" +
        encodeURIComponent(name + " Goa"),
      provider: "Make It Happen",
      rating: Number(x.average_rating) || undefined,
      reviews: x.review_count,
    });
  }
  return out;
}
export function activities(
  feed: Results,
  destination: string,
  fx: Record<string, number>,
) {
  const out: Place[] = [];
  const city = destination.split(",")[0];
  for (const x of feed.organic_results || []) {
    const url = safeLink(x.link),
      details = x.rich_snippet?.top?.detected_extensions;
    if (
      !url ||
      !details?.price ||
      !x.title.toLowerCase().includes(city.toLowerCase()) ||
      /\d+[- ]days?\b/i.test(x.title)
    )
      continue;
    const u = new URL(url),
      id = u.pathname.match(/-t(\d+)\/?$/)?.[1];
    if (
      !id ||
      !["www.getyourguide.com", "getyourguide.com"].includes(u.hostname) ||
      out.some((p) => p.id === "tour-" + id)
    )
      continue;
    const unit =
      { $: "USD", "£": "GBP", "€": "EUR", "₹": "INR" }[details.currency] ||
      details.currency;
    const price = Math.ceil(details.price / (unit === "INR" ? 1 : fx[unit]));
    if (!(price > 0 && Number.isFinite(price))) continue;
    const name = x.title.replace(/ - 20\d\d.*$/, "");
    out.push({
      id: "tour-" + id,
      name,
      price,
      group: 2,
      area: destination,
      kind: "Guided experience",
      rating: details.rating,
      reviews: details.reviews,
      web: url,
      source: url,
      provider: "GetYourGuide",
      original: unit + " " + details.price,
      map:
        "https://www.google.com/maps/search/?api=1&query=" +
        encodeURIComponent(name),
    });
  }
  return out;
}

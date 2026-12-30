import { goaListings, type Location, type Place } from "./travel.ts";
const headers = {
  "User-Agent": "AgentTimeMachine/1.0 (local travel research)",
};
async function get(url: string, timeout = 12000) {
  const res = await fetch(url, {
    headers,
    signal: AbortSignal.timeout(timeout),
    cache: "no-store",
  });
  if (!res.ok) throw Error("Directory unavailable");
  return res.json();
}
export async function locate(query: string): Promise<Location[]> {
  const data = await get(
    "https://photon.komoot.io/api/?" +
      new URLSearchParams({ q: query, lang: "en", limit: "7" }),
    8000,
  );
  const result: Location[] = [];
  for (const f of data.features) {
    const p = f.properties,
      [lon, lat] = f.geometry.coordinates;
    if (
      !p.name ||
      !p.country ||
      ![lat, lon].every(Number.isFinite) ||
      result.some((l) => l.name === p.name && l.country === p.country)
    )
      continue;
    result.push({
      name: p.name,
      country: p.country,
      lat,
      lon,
      region:
        ["state", "county", "country", "island"].includes(p.osm_value) ||
        p.type === "state",
      goa: p.countrycode === "IN" && p.name === "Goa",
    });
  }
  return result;
}
function website(value: string) {
  try {
    const u = new URL(value);
    if (
      u.protocol === "https:" &&
      !u.username &&
      !u.password &&
      u.hostname.includes(".") &&
      !/^[\d.]+$/.test(u.hostname)
    )
      return u.href;
  } catch {}
}
function query(loc: Location) {
  const radius = loc.region ? 22000 : 9500;
  const near = loc.goa
    ? "(15.00,73.69,15.73,74.06)"
    : `(around:${radius},${loc.lat},${loc.lon})`;
  const filters = [
    '[tourism~"^(hotel|resort|guest_house|hostel)$"]',
    "[amenity=restaurant]",
    "[tourism=attraction]",
    '[office~"^(guide|tour_operator|travel_agent)$"]',
    "[leisure=scuba_diving]",
    "[shop=travel_agency]",
  ];
  return (
    "[out:json][timeout:14];" +
    filters
      .map(
        (filter, i) =>
          `nwr${near}${filter}[name];out center ${i < 3 ? 220 : 35};`,
      )
      .join("")
  );
}
const aliases = (s: string) => s.toLowerCase().replace(/[^\p{L}\p{N}]/gu, "");
export async function discover(loc: Location) {
  const fixed = loc.goa ? goaListings() : [];
  let raw;
  for (const host of ["overpass-api.de", "overpass.private.coffee"]) {
    try {
      raw = await get(
        "https://" +
          host +
          "/api/interpreter?data=" +
          encodeURIComponent(query(loc)),
        16500,
      );
      if (raw.elements?.length || !raw.remark) break;
    } catch {}
  }
  if (!raw?.elements?.length && raw?.remark) raw = null;
  if (!raw?.elements && !fixed.length)
    throw Error(
      "Map search is temporarily unavailable. Please try again shortly.",
    );
  const rows: Place[] = [];
  const names = new Set(fixed.map((p) => aliases(p.name)));
  for (const e of raw?.elements || []) {
    const t = e.tags || {},
      name = t["name:en"] || t.name,
      point = e.center || e;
    if (
      !name ||
      names.has(aliases(name)) ||
      !Number.isFinite(point.lat) ||
      !Number.isFinite(point.lon) ||
      t.disused === "yes" ||
      t.access === "private"
    )
      continue;
    const group =
      t.amenity === "restaurant"
        ? 1
        : ["hotel", "guest_house", "resort", "hostel"].includes(t.tourism)
          ? 0
          : 2;
    const web = website(t.website || t["contact:website"]);
    const phone = String(t.phone || t["contact:phone"] || "").split(";")[0];
    const kind =
      group === 0
        ? /resort/i.test(name)
          ? "Resort"
          : t.tourism.replace("_", " ")
        : group === 1
          ? (t.cuisine || "Restaurant")
              .replaceAll(";", " · ")
              .replaceAll("_", " ")
          : t.leisure === "scuba_diving"
            ? "Dive center"
            : t.office || t.shop
              ? "Tour operator / agency"
              : /tour|cruise|safari|walks|excursion/i.test(name)
                ? "Tour or experience"
                : "Attraction";
    const source = "https://www.openstreetmap.org/" + e.type + "/" + e.id;
    const area =
      t["addr:suburb"] || t["addr:city"] || t["addr:street"] || loc.name;
    const map =
      "https://www.google.com/maps/search/?api=1&query=" +
      encodeURIComponent(point.lat + "," + point.lon);
    const distance =
      Math.hypot(
        point.lat - loc.lat,
        (point.lon - loc.lon) * Math.cos((loc.lat * Math.PI) / 180),
      ) * 111;
    if (!loc.goa && distance > radiusFor(loc)) continue;
    names.add(aliases(name));
    rows.push({
      group,
      kind,
      name,
      source,
      web,
      phone: /^\+?[0-9 ()-]{7,22}$/.test(phone) ? phone : undefined,
      id: e.type + e.id,
      area,
      map,
    });
  }
  const score = (p: Place) =>
    Number(!!p.web) * 4 +
    Number(!!p.phone) +
    Number(/resort/i.test(p.kind)) * 3 +
    Number(p.group === 2 && p.kind !== "Attraction") * 6 +
    Number(p.area !== loc.name);
  rows.sort((a, b) => score(b) - score(a));
  return {
    places: fixed.concat(
      ...[0, 1, 2].map((g) => rows.filter((r) => r.group === g).slice(0, 24)),
    ),
    partial: !raw || !!raw.remark,
    asOf: raw?.osm3s?.timestamp_osm_base,
  };
}
function radiusFor(loc: Location) {
  return loc.region ? 22.2 : 9.6;
}

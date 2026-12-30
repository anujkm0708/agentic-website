import { z } from "zod";
import { serp } from "../../../lib/serp";
import { tables, restaurants, type Results } from "../../../lib/picks";
import { activities, goa } from "../../../lib/experiences";
const search = z.discriminatedUnion("kind", [
  z.object({
    kind: z.literal("calendar"),
    slug: z.string().regex(/^[a-z0-9-]{3,110}$/),
    date: z.iso.date(),
  }),
  z.object({
    kind: z.enum(["food", "tour"]),
    destination: z.string().trim().min(2).max(180),
  }),
  z.object({
    kind: z.literal("table"),
    token: z.string().regex(/^[\w=-]{4,256}$/),
    guests: z.number().int().min(1).max(10),
    date: z.iso.date(),
    time: z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/),
  }),
]);
async function read(url: string) {
  const r = await fetch(url, {
    signal: AbortSignal.timeout(18000),
    cache: "no-store",
  });
  if (!r.ok) throw Error("Unavailable");
  return r.json();
}
async function lookup(q: z.infer<typeof search>) {
  const key = process.env.SERPAPI_KEY?.trim();
  const params = (engine: string, v: Record<string, string>) =>
    new URLSearchParams({ engine, gl: "in", hl: "en", api_key: key, ...v });
  if (q.kind === "calendar") {
    const { departures } = await import("../../../lib/calendar");
    return departures(q.slug, q.date);
  }
  if (q.kind === "table") {
    if (!key) throw 401;
    const d = await serp<Parameters<typeof tables>[0]>(
      params("google_maps_table_reservation", {
        reservation_token: q.token,
        party_size: String(q.guests),
        date: q.date,
        time: q.time,
        no_cache: "true",
      }),
    );
    return { slots: tables(d, q.date, q.guests) };
  }
  const destination = q.destination;
  if (q.kind === "food") {
    if (!key) throw 401;
    const [local, maps] = await Promise.all([
      serp<Results>(
        params("google_local", {
          q: "affordable restaurants in " + destination,
          google_domain: "google.co.in",
          location: "India",
        }),
      ),
      serp<Results>(
        params("google_maps", {
          q: "affordable restaurants in " + destination.replace(", ", " "),
        }),
      ).catch(() => ({ local_results: [] })),
    ]);
    return {
      places: restaurants(
        local.local_results || [],
        maps.local_results || [],
        destination,
      ),
    };
  }
  if (/^goa, india$/i.test(destination)) {
    const places = await read(
      "https://makeithappen.co.in/wp-json/wc/store/v1/products?per_page=100",
    )
      .then(goa)
      .catch(() => []);
    if (places.length) return { places };
  }
  if (!key) throw 401;
  const [data, fx] = await Promise.all([
    serp<Results>(
      params("google", {
        google_domain: "google.co.in",
        location: "India",
        q:
          'site:getyourguide.com "' +
          destination.split(",")[0] +
          '" "check availability" "per person" walking tour or sightseeing -inurl:tc -inurl:destinations',
      }),
    ),
    read(
      "https://api.frankfurter.dev/v1/latest?base=INR&symbols=USD,GBP,EUR",
    ).catch(() => ({ rates: {} })),
  ]);
  return { places: activities(data, destination, fx.rates) };
}
const memo = new Map<
  string,
  { expires: number; result: Promise<Awaited<ReturnType<typeof lookup>>> }
>();
export async function POST(req: Request) {
  const json = (data: unknown, status = 200) =>
    Response.json(data, { status, headers: { "Cache-Control": "no-store" } });
  if (
    req.headers.get("content-type")?.split(";")[0] !== "application/json" ||
    req.headers.get("sec-fetch-site") === "cross-site"
  )
    return json({ error: "Invalid request" }, 400);
  const input = search.safeParse(await req.json().catch(() => null));
  if (!input.success) return json({ error: "Check the search details." }, 400);
  const id = JSON.stringify(input.data);
  try {
    let hit = memo.get(id);
    if (
      !hit ||
      hit.expires < Date.now() ||
      req.headers.get("x-recheck") === "1"
    ) {
      if (memo.size >= 120) memo.delete(memo.keys().next().value!);
      hit = {
        expires:
          Date.now() +
          (["table", "calendar"].includes(input.data.kind) ? 120000 : 900000),
        result: lookup(input.data),
      };
      memo.set(id, hit);
    }
    return json({ ...(await hit.result), expires: hit.expires });
  } catch (e) {
    memo.delete(id);
    return json(
      {
        error:
          e === 429
            ? "Search quota reached."
            : e === 401
              ? "Check the SerpApi key."
              : "Could not verify current options. Check with the provider.",
      },
      503,
    );
  }
}

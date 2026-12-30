import { serp } from "../../../lib/serp";
import { hotelQuery, normalize, type Query } from "../../../lib/hotels";
import { localDate } from "../../../lib/travel";
const cache = new Map<
  string,
  { expires: number; result: Promise<ReturnType<typeof normalize>> }
>();
const json = (body: unknown, status = 200) =>
  Response.json(body, {
    status,
    headers: { "Cache-Control": "private, no-store" },
  });
async function lookup(q: Query, key: string) {
  const params = new URLSearchParams({
    engine: "google_hotels",
    q: "Hotels in " + q.destination,
    check_in_date: q.start,
    check_out_date: q.end,
    adults: String(q.guests),
    currency: "INR",
    gl: "in",
    hl: "en",
    no_cache: "true",
    api_key: key,
    ...(q.token ? { property_token: q.token } : { sort_by: "3" }),
  });
  const feed = await serp<Parameters<typeof normalize>[0]>(params);
  return normalize(feed, q);
}
export async function POST(req: Request) {
  if (
    req.headers.get("content-type")?.split(";")[0] !== "application/json" ||
    req.headers.get("sec-fetch-site") === "cross-site"
  )
    return json({ error: "Invalid request." }, 400);
  const parsed = hotelQuery.safeParse(await req.json().catch(() => null));
  if (!parsed.success || parsed.data.start < localDate(-1))
    return json({ error: "Choose valid dates, guests and destination." }, 400);
  const key = process.env.SERPAPI_KEY?.trim();
  if (!key) return json({ setup: true }, 200);
  const id = JSON.stringify(parsed.data);
  try {
    let item = cache.get(id);
    if (
      !item ||
      item.expires < Date.now() ||
      req.headers.get("x-recheck") === "1"
    ) {
      if (cache.size >= 100) cache.delete(cache.keys().next().value!);
      item = { expires: Date.now() + 300000, result: lookup(parsed.data, key) };
      cache.set(id, item);
    }
    return json(await item.result);
  } catch (e) {
    cache.delete(id);
    return json(
      {
        error:
          e === 429
            ? "Hotel search limit reached. Try again later."
            : e === 401 || e === 403
              ? "Check your SerpApi key and account access."
              : "Hotel rates are temporarily unavailable. Try again shortly.",
      },
      503,
    );
  }
}

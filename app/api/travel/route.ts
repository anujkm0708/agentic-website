import { locate, discover } from "../../../lib/discovery";
const memo = new Map<string, { expiry: number; result: Promise<unknown> }>();
async function cached<T>(key: string, fn: () => Promise<T>): Promise<T> {
  const prior = memo.get(key);
  if (prior && prior.expiry > Date.now()) return prior.result as Promise<T>;
  if (memo.size >= 100) memo.delete(memo.keys().next().value!);
  const result = fn();
  memo.set(key, { expiry: Date.now() + 900000, result });
  try {
    return await result;
  } catch (e) {
    memo.delete(key);
    throw e;
  }
}
export async function GET(req: Request) {
  const params = new URL(req.url).searchParams;
  const q = params.get("q")?.trim() || "",
    index = Number(params.get("index") || 0);
  if (
    q.length < 2 ||
    q.length > 90 ||
    !Number.isInteger(index) ||
    index < 0 ||
    index > 6
  )
    return Response.json(
      { error: "Enter a city or region and optionally its country." },
      { status: 400 },
    );
  try {
    const matches = await cached("loc:" + q.toLowerCase(), () => locate(q));
    const loc = matches[index];
    if (!loc)
      return Response.json(
        { error: "No match. Try a nearby city and include the country." },
        { status: 404 },
      );
    const result = await cached("places:" + loc.lat + "," + loc.lon, () =>
      discover(loc),
    ).catch(() => ({ places: [], partial: true }));
    return Response.json({ matches, index, ...result });
  } catch {
    return Response.json(
      {
        error:
          "The map service is busy. Try again in a moment or search a nearby town.",
      },
      { status: 503 },
    );
  }
}

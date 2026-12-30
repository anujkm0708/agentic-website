import { departure, verifyStep } from "../../../lib/provider";
import { command, database, transact } from "../../../lib/ledger";
export const runtime = "nodejs";
export async function POST(req: Request) {
  if (
    req.headers.get("origin") !== "http://localhost:3010" ||
    !req.headers.get("content-type")?.startsWith("application/json")
  )
    return new Response(null, { status: 403 });
  const parsed = command.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return new Response(null, { status: 400 });
  const db = database("trips.sqlite");
  try {
    const c = parsed.data;
    if (["start", "reject"].includes(c.action) && c.plan)
      c.plan.date = departure(c.plan.items[1]);
    if (c.action === "advance") {
      const current = transact(db, { ...c, action: "read" });
      if (current.version !== c.version) return Response.json(current);
      if (!current.date) throw Error("Legacy simulation");
      const proof = await verifyStep(current);
      return Response.json(transact(db, c, proof));
    }
    return Response.json(transact(db, c));
  } catch {
    return Response.json(
      {
        error:
          "Cannot verify this step. Reload the saved trip before retrying.",
      },
      { status: 409 },
    );
  } finally {
    db.close();
  }
}

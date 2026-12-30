import { open } from "../../../lib/operations";
import { input, providers, propose } from "../../../lib/planner";
export const dynamic = "force-dynamic";
export function GET() {
  return Response.json(
    Object.fromEntries(
      Object.entries(providers).map(([name, c]) => [
        name,
        !!process.env[c.key],
      ]),
    ),
  );
}
export async function POST(req: Request) {
  if (
    req.headers.get("origin") !== "http://localhost:3010" ||
    !req.headers.get("content-type")?.startsWith("application/json")
  )
    return new Response(null, { status: 403 });
  const parsed = input.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return new Response(null, { status: 400 });
  return Response.json(
    await Promise.all(
      [...new Set(parsed.data.models)].map(async (model) => {
        const key = process.env[providers[model].key];
        if (!key)
          return {
            model,
            error:
              "Add " + providers[model].key + " to .env.local and restart.",
          };
        try {
          const result = await propose(model, parsed.data, key);
          const db = open();
          try {
            db.prepare("INSERT INTO usage VALUES(?,?,?)").run(
              model,
              result.tokens ?? null,
              result.ms,
            );
          } finally {
            db.close();
          }
          return result;
        } catch (e) {
          return {
            model,
            error:
              e instanceof Error &&
              e.message.startsWith("Provider returned HTTP")
                ? e.message
                : "No valid plan received. Check model access or retry.",
          };
        }
      }),
    ),
  );
}

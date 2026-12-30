import { open, state, input, execute } from "../../../lib/operations";
import { summary, names } from "../../../lib/ops";
export async function POST(req: Request) {
  if (
    req.headers.get("origin") !==
      (process.env.ATM_TEST_DB
        ? "http://localhost:3021"
        : "http://localhost:3010") ||
    !req.headers.get("content-type")?.startsWith("application/json")
  )
    return new Response(null, { status: 403 });
  const db = open();
  try {
    const body = await req.json();
    if (body.action === "pdf") {
      const j = state(db).jobs.find((j) => j.id === body.id);
      if (!j) throw Error("Unknown trip");
      const { chromium } = await import("playwright-core");
      const b = await chromium.launch({ channel: "chrome" });
      try {
        const p = await b.newPage();
        const s = summary(j);
        const lines = [
          j.title,
          j.phase + " · " + j.date,
          "INR budget " + j.budget + " · planned " + s.planned,
          "Retained " +
            s.held +
            " · fees " +
            s.fee +
            " · pending " +
            s.pending +
            " · refunded " +
            s.refunded,
          ...j.tasks.map(
            (t) =>
              names[t.agent] +
              " · " +
              t.item +
              " · " +
              t.state +
              " · INR " +
              t.cost +
              " · " +
              (t.ref || ""),
          ),
          "Activity",
          ...j.log.map((l) =>
            [l.time, names[l.agent], l.tool, l.response, l.ms + " ms"].join(
              " · ",
            ),
          ),
        ];
        await p.setContent(
          "<style>body{font:14px Arial;color:#143c39}h1{border-bottom:3px solid teal;padding-bottom:20px}p{padding:9px;background:#eff7f5;break-inside:avoid;overflow-wrap:anywhere}</style><h1>AgentTimeMachine · Simulation report</h1>" +
            lines
              .map(
                (l) =>
                  "<p>" +
                  l.replaceAll("&", "&amp;").replaceAll("<", "&lt;") +
                  "</p>",
              )
              .join(""),
        );
        return new Response(
          new Uint8Array(
            await p.pdf({
              format: "A4",
              printBackground: true,
              margin: {
                top: "18mm",
                left: "16mm",
                right: "16mm",
                bottom: "18mm",
              },
            }),
          ),
          { headers: { "Content-Type": "application/pdf" } },
        );
      } finally {
        await b.close();
      }
    }
    if (body.action !== "list") await execute(db, input.parse(body));
    return Response.json(state(db));
  } catch (e) {
    return Response.json(
      {
        error:
          e instanceof Error && e.message.length < 100
            ? e.message
            : "Check inputs and retry.",
      },
      { status: 400 },
    );
  } finally {
    db.close();
  }
}

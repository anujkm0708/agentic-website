import { get } from "node:https";
export async function serp<T extends { error?: string }>(
  params: URLSearchParams,
): Promise<T> {
  // Avoid framework URL logging for providers that require query-string credentials.
  const feed = await new Promise<T>((resolve, reject) => {
    const req = get(
      "https://serpapi.com/search.json?" + params,
      { signal: AbortSignal.timeout(25000) },
      (res) => {
        if (res.statusCode !== 200) {
          res.resume();
          reject(res.statusCode);
          return;
        }
        let body = "";
        res.setEncoding("utf8");
        res.on("data", (s) => {
          body += s;
          if (body.length > 12000000) req.destroy(Error("Response too large"));
        });
        res.on("error", reject);
        res.on("end", () => {
          try {
            resolve(JSON.parse(body));
          } catch {
            reject(502);
          }
        });
      },
    );
    req.on("error", reject);
  });
  if (feed.error) throw 502;
  return feed;
}

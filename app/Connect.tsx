"use client";
import { useState, useEffect } from "react";
import { partners, discover } from "../lib/partners";
type Entry = { origin: string; index: number };
const key = "atm:connections";
export default function Connect() {
  const [peers, suggest] = useState<string[]>([]);
  const [sites, set] = useState<Entry[]>([]),
    [origin, url] = useState(""),
    [index, choose] = useState(0),
    [error, warn] = useState(""),
    [results, show] = useState<Record<string, string[]>>({}),
    [busy, wait] = useState(false);
  useEffect(() => {
    try {
      set(JSON.parse(localStorage.getItem(key) || "[]"));
    } catch {}
  }, []);
  function save(rows: Entry[]) {
    localStorage.setItem(key, JSON.stringify(rows));
    set(rows);
  }
  async function read(input: string, i: number) {
    wait(true);
    warn("");
    try {
      const u = new URL(input);
      if (
        u.username ||
        u.password ||
        u.origin === location.origin ||
        !(
          u.protocol === "https:" ||
          (u.protocol === "http:" &&
            ["127.0.0.1", "localhost", "[::1]"].includes(u.hostname))
        )
      )
        throw Error();
      const manifest = await (
        await fetch(u.origin + "/agent-manifest.json", {
          credentials: "omit",
          redirect: "error",
          signal: AbortSignal.timeout(5000),
        })
      ).json();
      const match = partners.findIndex((p) =>
        manifest.actions?.agentTools?.includes(p.action),
      );
      if (match < 0) throw Error();
      if (!manifest.actions.agentTools.includes(partners[i].action)) i = match;
      const data = await discover({ ...partners[i], origin: u.origin });
      suggest(
        (Array.isArray(manifest.allowed_peers) ? manifest.allowed_peers : [])
          .filter(
            (v: unknown) =>
              typeof v === "string" && /^https?:\/\//.test(v) && v !== u.origin,
          )
          .slice(0, 12),
      );
      show({ ...results, [u.origin]: data });
      save([
        ...sites.filter((s) => s.origin !== u.origin),
        { origin: u.origin, index: i },
      ]);
      url("");
    } catch {
      warn(
        "Could not verify that catalogue. Check the site origin, manifest, bridge permissions and selected capability.",
      );
    } finally {
      wait(false);
    }
  }
  return (
    <div className="inset">
      <h2>Connect a website</h2>
      <p>
        Read a compatible catalogue using its action bridge. Only the original
        three partners can run simulations.
      </p>
      <form
        onSubmit={(e) => {
          e.preventDefault();
          void read(origin, index);
        }}
      >
        <input
          type="url"
          required
          aria-label="Website origin"
          placeholder="https://example.org"
          value={origin}
          onChange={(e) => url(e.target.value)}
        />
        <select
          aria-label="Catalogue capability"
          value={index}
          onChange={(e) => choose(+e.target.value)}
        >
          {partners.map((p, i) => (
            <option key={i} value={i}>
              {p.action}
            </option>
          ))}
        </select>
        <button disabled={busy}>
          {busy ? "Checking…" : "Connect catalogue"}
        </button>
      </form>
      {peers.length > 0 && (
        <p>
          Discovered peer sites · approve a catalogue check before connecting.
        </p>
      )}
      {peers.map((u) => (
        <button key={u} disabled={busy} onClick={() => read(u, index)}>
          Check and connect {u}
        </button>
      ))}
      {error && <p role="alert">{error}</p>}
      {sites.map((s) => (
        <div key={s.origin}>
          <b>{s.origin}</b>
          <p>
            {partners[s.index].action} ·{" "}
            {results[s.origin]?.join(" · ") || "Refresh to read listings"}
          </p>
          <button disabled={busy} onClick={() => read(s.origin, s.index)}>
            Refresh catalogue
          </button>
          <button
            disabled={busy}
            onClick={() => save(sites.filter((v) => v !== s))}
          >
            Disconnect
          </button>
        </div>
      ))}
    </div>
  );
}

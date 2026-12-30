"use client";
import { useState, useEffect, useRef } from "react";
import { partners, discover } from "../lib/partners";
import { readStep } from "../sdk/index.js";
import Timeline from "./Timeline";
const storage = "atm:network:1";
const harbor = partners[1];
const route = [harbor, partners[0], partners[2]];
type Event = {
  key: string;
  label: string;
  time: number;
  status: string;
  ms: number;
  value?: string[];
};
function viaHarbor(origin: string) {
  return new Promise<string[]>((resolve, reject) => {
    const frame = document.createElement("iframe"),
      channel = new MessageChannel();
    const timer = setTimeout(() => finish(), 14500);
    function finish(names?: string[]) {
      clearTimeout(timer);
      window.removeEventListener("message", ready);
      channel.port1.close();
      frame.remove();
      if (names?.length) resolve(names);
      else reject(Error("Harbor unreachable"));
    }
    function ready(e: MessageEvent) {
      if (
        e.source !== frame.contentWindow ||
        e.origin !== harbor.origin ||
        e.data?.type !== "atm-ready"
      )
        return;
      window.removeEventListener("message", ready);
      channel.port1.onmessage = ({ data }) =>
        finish(
          data?.origin === origin &&
            Array.isArray(data.names) &&
            data.names.every((v: unknown) => typeof v === "string")
            ? data.names
            : undefined,
        );
      frame.contentWindow!.postMessage(
        { type: "atm-read", origin },
        harbor.origin,
        [channel.port2],
      );
    }
    window.addEventListener("message", ready);
    frame.hidden = true;
    frame.src = harbor.origin + "/atm-relay";
    document.body.append(frame);
  });
}
export default function Network() {
  const [events, update] = useState<Event[]>([]),
    [index, choose] = useState(-1),
    [busy, set] = useState("");
  const active = useRef(true);
  useEffect(() => {
    active.current = true;
    try {
      const saved = JSON.parse(sessionStorage.getItem(storage) || "[]");
      if (
        Array.isArray(saved) &&
        saved.every(
          (e) =>
            route.some((p) => p.name === e.key) &&
            (!e.value || Array.isArray(e.value)),
        )
      )
        update(saved.slice(-40));
    } catch {}
    return () => {
      active.current = false;
    };
  }, []);
  async function run(targets = route) {
    let rows = events;
    for (const site of targets) {
      if (!active.current) return;
      set(site.name);
      rows = await readStep(rows, site.name, () =>
        site === harbor ? discover(site) : viaHarbor(site.origin),
      );
      if (!active.current) return;
      try {
        sessionStorage.setItem(storage, JSON.stringify(rows));
      } catch {}
      update(rows);
      choose(-1);
    }
    set("");
  }
  const selected = events[index] || events.at(-1);
  return (
    <section className="network">
      <h2>Ask Harbor Tours</h2>
      <p>
        Approve three read-only calls. This browser reads tours, then Harbor
        Tours asks Tidewhistle for rooms and Little Oven for pizza. Local demo
        sites only. No trip details or keys are sent.
      </p>
      <button disabled={!!busy} onClick={() => run()}>
        {busy ? "Reading " + busy + "…" : "Allow and read catalogues"}
      </button>
      <div className="peers">
        {route.map((p, i) => {
          const last = events.findLast((e) => e.key === p.name);
          return (
            <article key={p.name}>
              <small>{i ? "Harbor Tours" : "This browser"} →</small>
              <h3>{p.name}</h3>
              <a href={p.origin} target="_blank" rel="noreferrer">
                {p.origin}
              </a>
              <p>{p.action}</p>
              {last && (
                <>
                  <p role="status">
                    {last.value?.join(" · ") ||
                      "No reply. Check the partner server and permissions."}
                  </p>
                  <button disabled={!!busy} onClick={() => run([p])}>
                    {last.status === "ok" ? "Refresh" : "Retry"} {p.name}
                  </button>
                </>
              )}
            </article>
          );
        })}
      </div>
      {selected && (
        <>
          <Timeline
            rows={events.map((e) => ({
              label: e.key + " · " + e.status,
              time: e.time,
            }))}
            index={index}
            select={choose}
          />
          <p>
            Session history · {new Date(selected.time).toLocaleString()} ·{" "}
            {selected.key} · {selected.ms} ms ·{" "}
            {selected.value?.join(" · ") || "Read failed"}
          </p>
          <button
            disabled={!!busy}
            onClick={() => {
              try {
                sessionStorage.removeItem(storage);
              } catch {}
              update([]);
              choose(-1);
            }}
          >
            Clear session history
          </button>
        </>
      )}
    </section>
  );
}

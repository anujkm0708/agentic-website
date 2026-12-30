import { catalogue } from "/atm-browser.js";
const parentOrigin = "http://localhost:3010";
const peers = [
  {
    origin: "http://127.0.0.1:8080",
    action: "get_guesthouse_state",
    field: "rooms",
  },
  {
    origin: "http://localhost:8083",
    action: "get_restaurant_state",
    field: "menu",
  },
];
window.addEventListener("message", async (e) => {
  if (
    e.source !== parent ||
    e.origin !== parentOrigin ||
    e.data?.type !== "atm-read" ||
    !e.ports[0]
  )
    return;
  const port = e.ports[0];
  try {
    const peer = peers.find((p) => p.origin === e.data.origin);
    if (!peer) throw Error();
    const manifest = await (
      await fetch("/agent-manifest.json", {
        credentials: "omit",
        redirect: "error",
      })
    ).json();
    if (!manifest.allowed_peers?.includes(peer.origin)) throw Error();
    const names = await catalogue(peer, peers);
    port.postMessage({ origin: peer.origin, names });
  } catch {
    port.postMessage({ error: true });
  } finally {
    port.close();
  }
});
parent.postMessage({ type: "atm-ready" }, parentOrigin);

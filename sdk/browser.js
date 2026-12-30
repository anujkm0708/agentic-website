/** @returns {Promise<string[]>} */
export async function catalogue(p, approved) {
  const u = new URL(p.origin);
  if (
    u.origin !== p.origin ||
    u.origin === globalThis.location?.origin ||
    !(
      u.protocol === "https:" ||
      (u.protocol === "http:" &&
        ["localhost", "127.0.0.1", "[::1]"].includes(u.hostname))
    ) ||
    !approved.some(
      (x) =>
        x.origin === p.origin && x.action === p.action && x.field === p.field,
    )
  )
    throw Error("Unapproved catalogue");
  const response = await fetch(p.origin + "/agent-manifest.json", {
    signal: AbortSignal.timeout(4000),
    credentials: "omit",
    redirect: "error",
  });
  const manifest = await response.json();
  if (!response.ok || !manifest.actions?.agentTools?.includes(p.action))
    throw Error("Missing capability");
  return new Promise((resolve, reject) => {
    const frame = document.createElement("iframe"),
      channel = new MessageChannel(),
      protocol = "nsdeploy-actions-v1";
    frame.hidden = true;
    frame.sandbox.add("allow-scripts", "allow-same-origin");
    const timeout = setTimeout(() => finish(), 6000);
    function finish(items) {
      clearTimeout(timeout);
      window.removeEventListener("message", connect);
      channel.port1.close();
      frame.remove();
      if (items?.length) resolve(items);
      else reject(Error("Unavailable"));
    }
    function connect(event) {
      if (
        event.source !== frame.contentWindow ||
        event.origin !== p.origin ||
        event.data?.protocol !== protocol ||
        event.data.type !== "ready"
      )
        return;
      window.removeEventListener("message", connect);
      frame.contentWindow.postMessage({ protocol, type: "connect" }, p.origin, [
        channel.port2,
      ]);
      channel.port1.onmessage = ({ data }) => {
        if (data?.id !== 1) return;
        const rows = data.value?.[p.field];
        finish(
          data.ok && Array.isArray(rows)
            ? rows
                .slice(0, 100)
                .map((r) => r?.name)
                .filter((n) => typeof n === "string" && n.length <= 300)
            : undefined,
        );
      };
      channel.port1.postMessage({
        id: 1,
        type: "execute",
        name: p.action,
        args: {},
        slyData: {},
        requestId: crypto.randomUUID(),
      });
    }
    window.addEventListener("message", connect);
    frame.src = p.origin + "/bridge/action-bridge.html";
    document.body.append(frame);
  });
}

# AgentTimeMachine SDK

Dependency-free ES modules for modern browsers and Node 22+. Install from a checkout with `npm install /absolute/path/to/agent-time-machine/sdk`. The browser entry requires DOM APIs.

```js
import { checkpoint, inspect, restore, rewind, readStep } from "agent-time-machine-sdk";

let log = checkpoint([], { label: "Draft", value: { seats: 2 } });
log = checkpoint(log, { label: "Edit", value: { seats: 3 } });
log = rewind(log);                 // append an undo, preserving the audit trail
log = restore(log, 1);             // recover the edit
console.log(inspect(log).value);   // { seats: 3 }
```

Use structured-cloneable data. Keep prior entries immutable. History defaults to 40 entries. Pass a custom limit as the last argument to checkpoint, restore or rewind. An invalid index or unavailable undo throws RangeError. Store each returned array in your application. Persistence and authorization belong to the host. Undo changes local snapshots only.

For public catalogues on compatible agentic sites, run this in a browser after visitor approval. Keep the allowlist in trusted application code. Only allow read actions verified for your integration.

```js
import { catalogue } from "agent-time-machine-sdk/browser";
import { readStep } from "agent-time-machine-sdk";
const roomSite = {
  origin: "http://127.0.0.1:8080",
  action: "get_guesthouse_state",
  field: "rooms"
};
const approved = [roomSite];
const read = () => catalogue(roomSite, approved);
let calls = await readStep([], "rooms", read);
if (calls.at(-1).status === "failed") {
  calls = await readStep(calls, "rooms", read);
}
```

The remote site must allow your origin, expose agent-manifest.json and serve the nsdeploy-actions-v1 bridge at /bridge/action-bridge.html. The adapter sends empty arguments and expects an array of named objects under the configured field. It returns up to 100 names. The SDK stores successful values verbatim and omits thrown error details. Pass only non-sensitive results. Never use readStep to retry writes.

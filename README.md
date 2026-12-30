# AgentTimeMachine

Save a real travel shortlist, inspect changes and recover earlier choices. Watch three local sites exchange catalogue requests through browser action bridges. Test booking failures separately with fictional reservations. Built for the [Open Agentic Web Challenge](https://cognizant-agenticweb.devpost.com/).

**Local build · 30 December 2026.** The travel planner and the recovery demo both run on the Mac. Public deployment is on hold by choice.

| Open locally | What you can do | Where actions happen |
| --- | --- | --- |
| [Travel planner](http://localhost:3010/) | Enter your destination, dates, adults and total INR budget. Compare the top stay, restaurant and tour. | Follow a provider link to confirm availability and book. |
| [Operations](http://localhost:3010/operations) | Manage permissions, test failures, recover runs and download reports. | Saved real trips in this browser, plus separate simulated workflows. |
| [Agent network](http://localhost:3010/network) | Ask Harbor Tours for tours, rooms and pizza. Inspect each reply and retry a failed call. | Browser calls between three local sites, with sample inventory. |
| [Recovery studio](http://localhost:3010/studio) | Preview an agent plan, simulate a failed dinner order and choose what to undo. | Three local partners record fictional reservations, cancellations and refunds. |

**The planner never pays, reserves or cancels on your behalf.** A saved shortlist does not create a studio workflow. The studio cannot undo a reservation made on a provider’s website.

[Phase progress](#development-phases) · [Travel checklist](#travel-planner-checklist) · [Setup](#run-locally) · [Stack](#technology-stack) · [Tests](#verification) · [15 priorities](#hackathon-priorities) · [125 features](#feature-catalog)

## Development phases

The original plan assigns 48 features to Phase 1 and 77 to Phase 2. Some Phase 2 features shipped early. The travel checklist below tracks additions to the plan separately. Counts refer to [catalog IDs](#feature-catalog), not effort or release readiness.

| Original scope | Done | Partial | Open | Total |
| --- | ---: | ---: | ---: | ---: |
| Phase 1 · Hackathon demo | 48 | 0 | 0 | 48 |
| Phase 2 · Reusable platform | 77 | 0 | 0 | 77 |
| Both phases | 125 | 0 | 0 | 125 |

### Phase 3 — Shared recovery tools

The four local milestones below extend the original 125-item catalog. They are tracked separately.

- [x] **Reusable SDK.** [SDK guide](sdk/README.md) covers checkpoints, inspection, undo, restore, retrying reads and the browser catalogue adapter. The planner uses the SDK to record and inspect snapshots. The network uses it for read history and bridge calls.
- [x] **Cross-site communication.** [Harbor relay](scripts/harbor-relay.js) asks two other origins for public catalogues. The calls are deterministic and require no API key. Each read returns live bridge data from a demo site. There is no fallback to hardcoded replies.
- [x] **Unified navigation.** Planner, Operations, Agent network and Studio share a workspace bar. The planner and Real trip share a shortlist. Simulation records remain separate.
- [x] **Interactive timeline.** Select an event card or use the slider with arrow keys. The planner previews the cost difference before restore. Studio lets you review eligible cancellations. Operations logs and network replies are inspectable records.

#### Try the network

1. Follow [Run locally](#run-locally) and open [Agent network](http://localhost:3010/network) using localhost on port 3010. Restart older partner servers to load the relay.
2. Select **Allow and read catalogues**. The app reads Harbor Tours through its action bridge. A frame hosted by Harbor Tours then opens the room and pizza bridges. Each response comes back over a dedicated message channel.
3. Select a timeline event to inspect its names, duration and time. Refresh one site or retry an unavailable site without rerunning the others. Up to 40 entries are kept in this tab's session storage. **Clear session history** removes them.
4. To try a reversible edit, use [Real trip](http://localhost:3010/operations#travel), replace a saved choice and preview an earlier event. Choose **Restore checkpoint** to apply it.

The relay accepts messages only from its parent at `http://localhost:3010` and checks Harbor's declared peers. It sends empty arguments for two fixed catalogue actions. This opt-in is separate from simulated booking permissions. The local partner inventory is unrelated to Goa providers. No provider write, payment or cancellation is triggered by network reads.

#### Reuse the SDK

From the project root, run `npm pack ./sdk` to make a local package. Install the tarball in another project with `npm install /path/to/agent-time-machine-sdk-0.1.0.tgz`. The package is unpublished and has no runtime dependencies.

```js
import { checkpoint, rewind, inspect } from "agent-time-machine-sdk";

let history = checkpoint([], { label: "Original", value: { guests: 2 } });
history = checkpoint(history, { label: "Edited", value: { guests: 3 } });
history = rewind(history);
console.log(inspect(history).value.guests); // 2
```

### Phase 1 — Hackathon demo

**All 48 local demo features are implemented.** Public submission remains on hold.

- [x] Days 1–3 · Connect the guesthouse, Harbor Tours and Little Oven Pizza. Add Gemini as the default and Nemotron 3 Ultra as an alternative with a comparison view.
- [x] Days 4–6 · Generate or edit a plan, show costs and data requirements, block overspending and require approval.
- [x] Days 7–9 · Show partner progress, verify simulated actions and persist receipts and checkpoints in SQLite.
- [x] Days 10–11 · Simulate dinner rejection. Let the user keep, selectively cancel or reverse confirmed reservations and review fees and pending refunds.
- [x] Days 12–13 · Run local checks and record the [recovery walkthrough](demo/AgentTimeMachine.mp4).
- [x] Derive prerequisites from selected services and the chosen stay-first or tour-first order. The final dinner waits for all selected reservations. Recovery reverses the actual confirmation order.
- [x] Show and enforce the demo cancellation cutoff at 00:00 UTC on the trip date. Dinner becomes final when confirmed. These are simulation rules.
- [x] Record **Reject plan** in SQLite without sending reservation requests.
- [x] Inspect a partner node and expand **Live requests and responses** to see recent catalogue and workflow messages. The log omits keys and prompts.
- [x] Flag unverified steps, rejected dinner, final orders, expired windows and outstanding refunds for manual attention.
- [x] In **Connections**, enter a compatible site origin and choose its guesthouse, tour or restaurant catalogue action. The site must expose a readable manifest and allow the browser bridge. Saved connections are read-only. Only the original three sites can receive simulation writes.
- [x] Choose a target checkpoint. Restore saved planner estimates locally or review simulated cancellations after that point in the studio.
- [ ] **On hold** · Publish only when requested. Before submission, test the public HTTPS site, rerun conformance and update the walkthrough to include the travel planner.

**48 catalog features** — 11–12, 17, 21–27, 29–35, 41, 49–57, 61–72, 76, 79, 96–100, 109, 114.

### Phase 2 — Reusable platform

All 77 catalog items are implemented for local use. This round finished 17 partial items and added 29 previously open items.

- [x] Discover partner capabilities, check compatibility and review proposed connections. Additional websites support read-only discovery.
- [x] Control trust, temporary access, shared fields and spending per agent. Revocation blocks future requests. These settings apply to Operations only.
- [x] Preview costs and estimated duration. Run independent reversible steps together, stop pending work and require separate approval for irreversible dinner orders and price increases.
- [x] Inspect redacted requests, responses, timings and shared field names. Search runs and filter outcomes. The dashboard refreshes every eight seconds while open.
- [x] Check uncertain outcomes before retrying. Replace a confirmed failure with a trusted simulated backup while retaining successful steps. Replay creates a fresh preview.
- [x] Compare partner performance, view reported model token usage and export PDF reports with Chrome. Older plans without usage data have no token history.
- [x] Use Studio for pause and resume across restarts, refund accounting and JSON reports.

#### Recover a real trip

1. In the [planner](http://localhost:3010/), search Goa with dates, guests and a budget. Select **Add top picks to Time Machine** and **Open saved trip in Operations**.
2. In [Real trip](http://localhost:3010/operations#travel), check an offer or recheck its listed price. **Retry** repeats the provider lookup and records a checkpoint. Search calls can consume quota. A returned rate, dining estimate or tour departure does not guarantee inventory.
3. Use **Replace with…** to swap one choice within the remaining total budget. **Refresh alternatives** requests new priced options. Enter missing estimates in the planner before replacing other picks.
4. Use **Undo** for the previous checkpoint or **Timeline** to restore an earlier selection. Both views share the current shortlist in the same browser and origin. Provider checks leave saved estimates unchanged. These controls cannot create or reverse external bookings.

#### Try a lost response

1. Start the app and local partners using [Run locally](#run-locally). Open [Operations](http://localhost:3010/operations) and select **Permissions**. Trust the three primary partners and grant each 15 minutes of access.
2. In **New simulation**, enter a fictional name and a budget of at least ₹11,000. Select **Lost tour response**, create the preview and approve partner requests.
3. Choose **Verify and retry**. Compare the tour reference in the trace before and after verification. The original record should be reused. Confirm dinner separately to finish.
4. Download the PDF or replay the scenario. Also try an unavailable stay, rejected dinner, ₹500 increase, duplicate request and failed cancellation. Grant access to a backup before replacement.

New simulation uses a sample trip for two. Simulation metrics exclude real shortlists. Success measures completed runs across all runs including previews. Recovery measures completed or recovered runs among those that encountered a failure.

- [ ] Before enabling real transactions, connect authorized provider operations and verify outcomes against provider records.

**77 catalog features** — 1–10, 13–16, 18–20, 28, 36–40, 42–48, 58–60, 73–75, 77–78, 80–95, 101–108, 110–113, 115–125.

## Planner recovery

1. Choose **Add top picks to Time Machine** or save individual places and open **Saved**. Adding picks keeps existing choices. Review the total before continuing.
2. **Check offer** queries rooms, supported dining slots or Goa departures. **Retry** requests a fresh check. Each attempt may use provider quota. Prices in your shortlist only change when you edit or replace them.
3. **Replace with…** swaps one item for another priced option in that category. Other items need known estimates and the new total must fit the trip budget. Run the search again to reload missing offers.
4. **Undo** steps back one local change. **Timeline** previews a checkpoint before **Restore checkpoint** brings back the places and estimates. Up to 40 snapshots stay in this browser per destination. Changing dates or party size resets that history. Recheck historical prices before booking.

The studio has a separate simulation timeline. After dinner rejection, select an earlier checkpoint and review later confirmed reservations. Only **Approve cancellations** changes the simulated provider records.

Run `node scripts/recovery-browser.mjs` with Chrome and the local server for the controlled retry and restoration test.

## Travel planner checklist

- [x] Search by destination, arrival and departure dates, adult count and total INR budget. Choose between matching locations.
- [x] Show one **Top pick** per category with priced matches. **Options within budget** expands the shortlist. Keep unpriced map results separate.
- [x] Compare full-stay hotel offers, inspect available room types and follow provider links. Adjust the stay limit locally.
- [x] Compare published restaurant price ranges, check participating restaurants for date-specific tables and open reservation, map or phone links.
- [x] Read Goa tour starting prices and booking status. Check scheduled departures for supported standard tours and link to the operator.
- [x] Save picks per destination, edit group estimates, flag budget overruns and download a text itinerary. Changing dates or group size clears saved quotes.
- [x] Test the local Goa flow in Chrome at desktop and mobile widths.
- [ ] Extend restaurant price filtering beyond explicit INR ranges and broaden date-specific tour coverage outside Goa.
- [ ] Verify exact tour capacity and checkout totals where providers support it. Scheduled departures alone cannot confirm seats.

### Example verified in Goa

For two adults travelling **13–16 January 2027** on **₹25,000**, the planner allowed ₹12,500 for three nights, ₹781 per person per day for meals and ₹3,125 per person for tours. Travel to the destination is extra.

| Category | Example result from local testing | What the result means |
| --- | --- | --- |
| Stay | The Hosteller Candolim | A ranked hotel offer for the selected dates. Confirm the room and fees before paying. |
| Restaurant | Dwarka Pure Veg Restaurant Goa · ₹200–₹400 per person | ₹800 at the high end for one visit for two. Other meals share the daily allowance. |
| Tour | Fort Aguada Port and Jail Heritage Walk · from ₹800 per adult | Five departure times appeared for 13 January. The operator confirms seats. |

These are test observations. Prices, rankings and availability can change. The separate table check at Just Lobo’s returned times through Swiggy and EazyDiner.

## Run locally

Use Node.js 24. From the `agent-time-machine` directory, install dependencies once and start the local app.

```sh
npm ci
npm run dev -- --webpack
```

Open [the planner](http://localhost:3010/). For the agent network, Operations simulations and the [studio](http://localhost:3010/studio), keep the modified sibling `../agentic-web` checkout and start `npm run partners` in another terminal. The partner ports are 8080, 8081 and 8083. Stop older demo servers occupying those ports first. Chrome is required for the Goa calendar reader and browser tests.

### Configuration

Create `.env.local` from [.env.example](.env.example) only if it is missing. Keep keys private and restart Next.js after edits.

| Variable | Use |
| --- | --- |
| `SERPAPI_KEY` | Hotel offers, restaurant ranges, table checks and additional tour search. Set up through [SerpApi](https://serpapi.com/manage-api-key). |
| `GEMINI_API_KEY` | Default studio model for generating a plan. |
| `NVIDIA_API_KEY` | Optional Nemotron comparison. |
| `GEMINI_MODEL`, `NVIDIA_MODEL` | Optional model overrides. |

Map discovery and the editable studio sample work without keys. Gemini and Nemotron receive the request, budget and listing names when you generate a plan. Provider calls may consume quota or incur charges. The recommendation ranking runs in TypeScript. The read-only browser guide uses a visitor-supplied key separately. Neither app requires Ollama.

## Technology stack

| Layer | Implemented with |
| --- | --- |
| Web app | Next.js 16, React 19, TypeScript, CSS and Lucide React |
| Search | Photon and Overpass for OpenStreetMap, SerpApi, Make It Happen’s WooCommerce catalogue, Frankfurter exchange rates |
| Recommendations | [Budget targets](lib/travel.ts), [ranking](lib/picks.ts), [hotel offers](lib/hotels.ts) and [tour data](lib/experiences.ts) |
| AI and communication | [Gemini and Nemotron adapters](lib/planner.ts), Cognizant Agentic Web runtime, HOCON, manifests and action bridges |
| Workflow | Node.js, Zod, [recovery rules](lib/engine.ts) and [versioned checkpoints](lib/ledger.ts) |
| Storage | Browser local storage for shortlists and current simulation, SQLite for studio checkpoints and partner receipts |
| Verification | Node test runner, Playwright Core and Chrome |

## How the parts work together

```mermaid
flowchart TD
    User[Traveller] --> Planner[Travel planner]
    Planner --> Search[Map and offer searches]
    Search --> Rank[Filter by allowance and rank]
    Rank --> Picks[Top picks and alternatives]
    Picks --> Save[Save or download shortlist]
    Picks --> Provider[Continue on provider website]
    Save <--> Operations[Operations · Real trip]
    Operations --> Snapshots[SDK checkpoint history]
    User --> Network[Agent network]
    Network --> Harbor[Harbor Tours · 8081]
    Harbor --> Guesthouse[Tidewhistle · 8080]
    Harbor --> Pizza[Little Oven · 8083]
    User --> Studio[Recovery studio]
    Studio --> Preview[Sample or AI plan]
    Preview --> Approval[Budget check and user approval]
    Approval --> Demo[Three simulated partner sites]
    Demo --> Verify[Verify receipts and save checkpoints]
    Verify --> Review[Keep or approve cancellations]
    Review --> Report[Timeline and recovery report]
```

## Data sources and limits

Photon receives the destination search and Overpass receives the search area. Map results are cached for 15 minutes. External booking searches can share dates and group details with the site you open. Shortlists stay in the current browser. The optional guide can send trip details to your chosen model.


### Top picks, dining and activities

The Top picks view ranks only priced options inside each allowance. Ratings are weighted toward 4 stars with a prior of 40 reviews. Review volume and online table support add small bonuses and higher costs lower the score. Picks are relative to available results. The booking sites have the final say on fees, availability and prices.

- The food budget is 25% of the total divided by calendar days and adults. Each recommendation compares the high end of one reported meal range to that daily limit. Other meals must come from the remaining food budget. Google Local and Google Maps are matched by business ID. Participating providers expose table slots for a specific date, local time and party size.
- The tour budget is 25% divided by adults. The Goa search uses Make It Happen’s public WooCommerce catalogue. **Check departures** opens the operator’s date picker in temporary headless Chrome on this Mac, for standard tours within the current or next three calendar months. Only selectable times are shown. Remaining seats require operator confirmation. The calendar reader depends on the operator’s layout and installed Chrome.
- Elsewhere the planner looks for individual GetYourGuide listings via Google search and converts supported currencies with Frankfurter. These starting estimates assume one ticket per adult. Verify the price basis and dates with the operator. If pricing is unavailable the map listings remain accessible. The current restaurant filter only uses explicit INR ranges.

Dining uses up to two SerpApi searches per location, plus one per table check. A tour search can use one additional search outside the Goa catalogue. Listings cache for 15 minutes and slots for two minutes. No payment or reservation is submitted. Run `node scripts/picks-browser.mjs` for the live Goa check with Chrome and the local server running. This uses search quota.

### Hotel prices and availability

Without a key the planner still provides map listings and dated booking searches.

Each new destination and date search sends the resolved place name, dates and adult count to [Google Hotels via SerpApi](https://serpapi.com/google-hotels-api). Each **Check rooms** request sends the same data and a property token for [room offers](https://serpapi.com/google-hotels-property-details). Both use your search quota. Identical requests share a five-minute server cache. Editing the stay limit locally consumes no searches.

The planner filters returned whole-stay INR rates at half your trip budget by default, preferring totals inclusive of fees. **All prices** shows higher offers. **Unpriced map listings** shows separate discovery results. Room offers indicate advertised availability only. Verify guests, rooms, fees and availability on the booking site. Saved quotes are snapshots and do not refresh automatically.

## First recovery milestone

1. Open [Workflow](http://localhost:3010/studio) and check that all three partners are connected. Use the editable sample or generate a plan.
2. Set a ₹12,000 limit. The sample room costs ₹7,000, the tour ₹3,000 and dinner ₹1,000. Review the data shared and the cancellation terms.
3. Enable **Simulate dinner rejection** and click **Approve & run simulation**. Expect two confirmations and a rejected dinner with no charge.
4. Choose to keep the reservations or review recovery and approve one or both cancellations. Cancelling both should show ₹3,000 refunded, ₹6,500 pending and a ₹500 fee.
5. Open **Timeline** to compare the checkpoints with partner receipts. Download the JSON report from Workflow. Reset starts a new preview and retains prior database history.

### What the local demo verifies

The guesthouse and harbor tour servers use the official ReservationBook and TripBook implementations. The pizza server uses the sample menu and checkout logic. Each run has isolated fictional inventory. The servers persist their demo records separately from the main workflow, in guesthouse.sqlite, harbor_tours.sqlite and marrow_point_pizza.sqlite. These reservations are separate from the example pages’ in-memory baskets.

On each action the studio reads the original provider record back before committing a checkpoint. Retrying a request for the same trip reuses its provider reference. The studio uses a future departure for two fictional guests. The ₹500 fee and INR refund amounts are illustrative studio rules independent of the examples’ USD pricing. No financial transaction occurs.

## Verification

**31 automated tests passed** and the production build succeeded on 30 December 2026. The model adapter unit tests use simulated HTTP. The live Goa checks exercise the configured search and calendar providers.

| Command | Coverage |
| --- | --- |
| `node scripts/network-browser.mjs` | Verify Harbor owns the two partner frames, interrupt a relay request, retry and inspect the mobile timeline |
| `node scripts/recovery-browser.mjs --operations` | Isolated failed lookup, retry, replacement, undo and round trip to planner |
| `node scripts/real-trip.mjs` | Live Goa walkthrough in Chrome. Uses search quota and requires priced results in all three categories. |
| `npm test` | Workflow rules, recovery, hotel rates, ranking, slots and budget calculations |
| `node --experimental-strip-types scripts/ops-live.mjs` | Seven scenarios against running local partners |
| `node scripts/operations-browser.mjs` | Chrome recovery, permissions, PDF, replay, stop and mobile checks. Run a separate build with `ATM_TEST_DB="$(mktemp -d)/ops.sqlite" node node_modules/next/dist/bin/next start --hostname localhost --port 3021` on localhost for this test. |
| `npm run build` | Production compilation and TypeScript checks |
| `npm run test:travel` | Live map search, provider links, shortlists and downloads with priced endpoints stubbed |
| `node scripts/hotel-browser.mjs` | Mobile hotel flow with sample responses |
| `node scripts/picks-browser.mjs` | Live Goa picks, restaurant slots, tour times and saved estimates. Uses quota and depends on current listings. |
| `node scripts/phase-browser.mjs` | Connection, graph, rejection, dependency order, pause across reload and manual review with local partners |
| `npm run test:browser` | Studio execution and recovery with the local partner servers |

Run browser checks with Chrome installed and the local app running. For `npm run test:browser`, start the partner servers too. The studio check tests budget blocking, reload, selective cancellation, keeping bookings, a successful order, full reversal and a narrow mobile viewport. The [captioned demo](demo/AgentTimeMachine.mp4) can be regenerated with `npm run walkthrough` using Chrome, ffmpeg and a working Gemini key.

### Open Agentic Web check

The read-only trip guide uses the Cognizant browser runtime under `public/runtime` and a visitor-supplied model key, independently of the server planner. Its two tools read the current trip and estimate recovery. The app never embeds the server key in the guide. An earlier local Stage 1 check passed with a real Gemini exchange. Rerun it after changes to the guide. The local HTTP exception does not cover public hosting. Retest the deployed HTTPS URL before submission.

Run the following from this directory with the app and sibling repository available. The scripted check skips the live model call.

```sh
npm test
npm run build
node ../agentic-web/skills/agentify-website/scripts/build_network.mjs network/time_machine.hocon --manifest public/agent-manifest.json --runtime public/runtime --out public/time_machine.network.json --check
node ../agentic-web/conformance/check_site.mjs http://localhost:3010/ --local-site --scripted-only
```

## Hackathon priorities

These priorities refer to the three local partners. A partial priority has at least one unfinished catalog item.

| Priority | Capability | What a judge should see | IDs | Status |
| ---: | --- | --- | --- | --- |
| 1 | Natural language input | Enter a trip request with a budget. | 11 | Done |
| 2 | AI planning | Review the proposed steps and their dependencies. | 12, 17 | Done |
| 3 | Multi-site integration | Fetch room, tour and menu data from the three examples. | 96–100 | Done |
| 4 | Preview | Inspect prices, data sharing and cancellation terms. | 21–27 | Done |
| 5 | Budget validation | Pause a plan that exceeds the spending limit. | 76, 79 | Done |
| 6 | User approval | Edit or approve the plan before any reservation. | 29–30 | Done |
| 7 | Live graph | Follow each request to its destination. | 31–35 | Done |
| 8 | Execution | Run approved actions and verify confirmations. | 41, 49–50 | Done |
| 9 | Checkpoints | Save progress after each action. | 52 | Done |
| 10 | Interactive timeline | Select an earlier checkpoint to inspect it. | 51–57 | Done |
| 11 | Failure detection | Identify the failed step and pause dependent actions. | 61 | Done |
| 12 | Recovery planning | Review available cancellations and fees. | 62–65 | Done |
| 13 | Undo | Approve supported cancellations and verify results. | 66–69 | Done |
| 14 | Failure simulation | Trigger a restaurant rejection without spending money. | 109, 114 | Done |
| 15 | Recovery report | Distinguish cancellations, pending refunds and unresolved steps. | 70–72 | Done |

## Recovery workflow

Operations handles retry, replacement and uncertain outcomes. The local studio currently handles a controlled rejection, keeping reservations and approved cancellations.

```mermaid
flowchart TD
    Input[Enter a task] --> Plan[Generate plan]
    Plan --> Preview[Preview costs and permissions]
    Preview --> Check{Within budget and policy?}
    Check -->|No| Plan
    Check -->|Yes| Consent{Approve plan?}
    Consent -->|Edit| Plan
    Consent -->|Decline| Stop[Stop without booking]
    Consent -->|Approve| Run[Run next approved action]
    Run --> Save[Save checkpoint and provider response]
    Save --> State{Outcome?}
    State -->|Confirmed| More{More steps?}
    More -->|Yes| Run
    More -->|No| Done[Completion report]
    State -->|Unknown| Verify[Check original request with provider]
    Verify -->|Resolved| State
    Verify -->|Unresolved| Manual[Pause for manual review]
    State -->|Failed| Options{Choose recovery}
    Options -->|Retry or replace| Plan
    Options -->|Keep completed steps| Report[Recovery report]
    Options -->|Undo| Fees[Review cancellation terms and fees]
    Fees --> Confirm{Approve recovery?}
    Confirm -->|No| Options
    Confirm -->|Yes| Cancel[Cancel supported actions and verify each result]
    Cancel --> Report
```

Operations retains confirmed steps during recovery.

## Planned application pages

These 12 areas are grouped across four routes. Cross-site reads are visible at `/network`. Operations combines monitoring, permissions, simulations and reports at `/operations`. Today the planner runs at `/` and the studio combines Workflow, Timeline and Connections at `/studio`.

| Page | What the user can do |
| --- | --- |
| Dashboard | See active trips, approvals and spending at a glance. |
| Create Task | Describe the goal, constraints and budget. |
| Execution Preview | Edit steps and inspect what each provider will receive. |
| Live Network | Follow requests between agents and inspect responses. |
| Time Machine | Select a checkpoint and compare the plan with actual events. |
| Recovery Center | Retry, replace or cancel supported steps. |
| Agent Manager | Connect sites and check their capabilities. |
| Budget Manager | Set spending limits and track refunds. |
| Permissions | Control access to websites and personal information. |
| Simulation Lab | Reproduce failures without making real purchases. |
| Reports | Review receipts, outcomes and performance. |
| Settings | Choose a model and configure application preferences. |

## Feature catalog

Checked items work in the local build within the scope described above. The 125 original IDs stay fixed so they can be traced to the two phase lists. Features involving execution, receipts and refunds refer to simulation only.

### 1. Dashboard

- [x] **1.** Count connected agents.
- [x] **2.** Show workflows currently running.
- [x] **3.** Count completed workflows.
- [x] **4.** Count failed workflows.
- [x] **5.** Show total spending.
- [x] **6.** Show confirmed refunds.
- [x] **7.** List pending approvals.
- [x] **8.** Show recent activity.
- [x] **9.** Display agent connection status.
- [x] **10.** Notify users when a workflow needs attention.

### 2. AI task planner

- [x] **11.** Accept a natural language request.
- [x] **12.** Break a request into individual tasks.
- [x] **13.** Identify which agents each task requires.
- [x] **14.** Discover compatible websites.
- [x] **15.** Estimate completion time.
- [x] **16.** Estimate total cost.
- [x] **17.** Identify dependencies between tasks.
- [x] **18.** Generate alternative plans.
- [x] **19.** Prioritize reversible actions when dependencies allow.
- [x] **20.** Ask for missing details before execution.

### 3. Execution preview

- [x] **21.** Display the proposed actions in order.
- [x] **22.** List websites the plan will contact.
- [x] **23.** Estimate the cost of each action.
- [x] **24.** Show personal data requested by each provider.
- [x] **25.** Identify reversible actions.
- [x] **26.** Flag irreversible actions.
- [x] **27.** Display cancellation policies and deadlines.
- [x] **28.** Detect potential budget overruns.
- [x] **29.** Let users edit individual steps.
- [x] **30.** Approve or reject the entire plan.

### 4. Live agent communication

- [x] **31.** Display an interactive agent network graph.
- [x] **32.** Animate requests between agents.
- [x] **33.** Show requests and responses as they arrive.
- [x] **34.** Distinguish connected and disconnected agents.
- [x] **35.** Identify the agent handling each task.
- [x] **36.** Measure response times.
- [x] **37.** Display tool calls.
- [x] **38.** Inspect redacted JSON requests and responses.
- [x] **39.** Detect communication failures.
- [x] **40.** Display each agent’s execution status.

### 5. Workflow execution

- [x] **41.** Execute approved tasks automatically.
- [x] **42.** Run dependent tasks in sequence.
- [x] **43.** Run independent tasks in parallel.
- [x] **44.** Pause a running workflow.
- [x] **45.** Resume a paused workflow.
- [x] **46.** Stop pending actions.
- [x] **47.** Retry failed actions after checking their status.
- [x] **48.** Prevent duplicate transactions where supported.
- [x] **49.** Verify completed actions with the provider.
- [x] **50.** Save confirmation and reservation references.

### 6. Time Machine timeline

- [x] **51.** Browse events in chronological order.
- [x] **52.** Save a checkpoint after every action.
- [x] **53.** View earlier workflow states.
- [x] **54.** Inspect individual execution steps.
- [x] **55.** Compare planned and actual results.
- [x] **56.** Animate recovery as providers confirm each reversal.
- [x] **57.** Select a target checkpoint for recovery.
- [x] **58.** Show the timestamp of each action.
- [x] **59.** Restore a saved planner shortlist and estimates without changing provider records.
- [x] **60.** Replay a workflow in simulation mode.

### 7. Undo and recovery

- [x] **61.** Detect workflow failures automatically.
- [x] **62.** Identify which earlier actions succeeded.
- [x] **63.** Check whether each completed action can be reversed.
- [x] **64.** Generate a recovery plan.
- [x] **65.** Estimate cancellation charges.
- [x] **66.** Request approval before cancelling anything.
- [x] **67.** Reverse supported actions in dependency-aware order.
- [x] **68.** Cancel a single supported action.
- [x] **69.** Verify cancellation confirmations.
- [x] **70.** Generate a final recovery report.
- [x] **71.** Track pending refunds separately from completed refunds.
- [x] **72.** Flag actions requiring manual intervention.
- [x] **73.** Suggest alternative service providers.
- [x] **74.** Continue from a failed step after resolving it.
- [x] **75.** Recover interrupted workflows after a browser restart.

### 8. Budget management

- [x] **76.** Set a maximum workflow budget.
- [x] **77.** Set spending limits per agent.
- [x] **78.** Track estimated and actual spending.
- [x] **79.** Block unauthorized overspending.
- [x] **80.** Notify users of price changes.
- [x] **81.** Calculate the remaining budget.
- [x] **82.** Track refundable amounts.
- [x] **83.** Track non-refundable amounts.
- [x] **84.** Estimate potential financial losses.
- [x] **85.** Request approval for additional expenses.

### 9. Privacy and permissions

- [x] **86.** Approve communication between websites.
- [x] **87.** Choose which agents may receive each personal detail.
- [x] **88.** Set temporary permissions.
- [x] **89.** Revoke future access.
- [x] **90.** Maintain a list of trusted agents.
- [x] **91.** Block unauthorized agents.
- [x] **92.** Require confirmation before irreversible actions.
- [x] **93.** Mask sensitive information in logs.
- [x] **94.** Display data-sharing history.
- [x] **95.** Enforce user-defined permission rules.

### 10. Agent management

- [x] **96.** Connect new compatible agentic websites for read-only catalogue access.
- [x] **97.** Import agent manifests.
- [x] **98.** View published agent capabilities.
- [x] **99.** Check agent availability.
- [x] **100.** Test connectivity to each agent.
- [x] **101.** Enable or disable agents.
- [x] **102.** View historical agent performance.
- [x] **103.** Validate compatibility with the workflow.
- [x] **104.** Configure preferred AI models.
- [x] **105.** Switch between Gemini and Nemotron using the same workflow interface.

### 11. Failure simulation and testing

- [x] **106.** Simulate an unavailable agent.
- [x] **107.** Simulate a network interruption.
- [x] **108.** Test an insufficient budget.
- [x] **109.** Simulate a booking or order rejection.
- [x] **110.** Simulate a price increase after approval.
- [x] **111.** Simulate duplicate requests.
- [x] **112.** Simulate cancellation failures.
- [x] **113.** Test recovery workflows.
- [x] **114.** Run demonstrations without real payments.
- [x] **115.** Generate simulation reports.

### 12. Reports and history

- [x] **116.** Search previous workflows.
- [x] **117.** Filter by success, failure or recovery.
- [x] **118.** Export redacted execution history as JSON.
- [x] **119.** Download a PDF recovery report.
- [x] **120.** View individual transaction receipts.
- [x] **121.** Compare agent performance.
- [x] **122.** Calculate workflow success rates.
- [x] **123.** Calculate recovery success rates.
- [x] **124.** Track model token usage.
- [x] **125.** Maintain an auditable history of events.

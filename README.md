# AgentTimeMachine

**Preview, approve and recover AI actions across independent websites.**

AgentTimeMachine is a project for the [Open Agentic Web Challenge](https://cognizant-agenticweb.devpost.com/). It helps users answer three questions before they let an AI agent act on their behalf.

- What will the agent do, what will it cost and what information will it share?
- Which actions actually succeeded?
- If something fails halfway through, what can I still undo?

**Project status** — The local demo connects Harbor Tours to two partner sites and reads their public data. The approval dashboard, persistent history and recovery engine are planned. This directory currently contains the project documentation. The working demo lives in the adjacent [agentic-web checkout](../agentic-web/).

## How it would work

Imagine planning a weekend trip. The guesthouse confirms your room and Harbor Tours reserves your tickets. Then the pizza restaurant rejects your dinner order. You may want to keep the trip and find another restaurant, or cancel both reservations. AgentTimeMachine gives you that choice.

```mermaid
flowchart TD
    A[Request a weekend trip] --> B[Preview costs, data sharing and cancellation terms]
    B --> C{Approve plan?}
    C -->|Edit| B
    C -->|Approve| D[Reserve room and save confirmation]
    D --> E[Reserve tour and save confirmation]
    E --> F[Dinner order fails]
    F --> G{Choose a recovery plan}
    G -->|Keep reservations| H[Retry dinner or find another restaurant]
    G -->|Cancel trip| I[Review fees and approve cancellations]
    I --> J[Cancel tour, then room]
    J --> K[Verify outcomes and report remaining charges]
```

### Preview

The planner turns the request into individual actions. Each action shows the destination website, estimated price, required personal data and cancellation terms. If a price or permission changes beyond what the user approved, execution pauses for review.

### Execute

The browser runs approved actions through the participating websites. After each step, the workflow engine saves a checkpoint with the provider, request ID, outcome and any confirmation reference. If a request times out, the engine checks the provider's records before retrying to avoid duplicate reservations.

### Recover

The recovery engine uses the **Saga pattern**. Each reversible step has a corresponding action that can compensate for it. For example, cancelling a tour requires the reservation reference returned when the tour was booked.

Undo depends on what each provider supports. A cancellation may incur a fee, a refund may still be pending, and shared information cannot be recalled. The recovery report distinguishes confirmed cancellations, unresolved requests and steps that need manual attention.

## Walk through a failed trip

Suppose you ask, “Plan a night away for two people. Include a boat trip and dinner. Keep the total under ₹12,000. Ask before booking anything.”

The numbers below are fictional and illustrate the proposed dashboard. The local demo uses its own sample data.

### 1. Review the plan

| Step | Estimated cost | Information requested | What happens if you cancel? |
| --- | ---: | --- | --- |
| Reserve a room | ₹7,000 | Name, dates, guest count | ₹500 fee after the cancellation deadline |
| Reserve two tour seats | ₹3,000 | Name, email, phone | Free until the day before departure |
| Order dinner for pickup | ₹1,000 | Name, order details | Cannot cancel once preparation begins |
| **Total** | **₹11,000** | | **₹1,000 left in the budget** |

The planner checks that all three services are available before requesting approval. It puts dinner last because the kitchen may start preparing the order immediately. Availability can still change between checking and booking.

Suppose dinner jumps to ₹2,500. The new total would be ₹12,500. The app pauses before ordering and offers to search for a cheaper meal or ask you to change your budget.

### 2. Follow the timeline

In this example the price stays the same, but the restaurant closes early. The timeline records what each website actually confirmed.

| Time | Website response | What the app saves |
| --- | --- | --- |
| 10:00 | Guesthouse confirms the room | Reference ROOM-42 and the cancellation terms |
| 10:01 | Harbor Tours confirms two seats | Reference TOUR-18 and the cancellation deadline |
| 10:02 | Restaurant rejects the order before payment | No order created and no dinner charge |
| 10:03 | Workflow pauses | The two confirmed bookings and your recovery options |

A **checkpoint** is a saved record of progress. If you close the browser at 10:03, the app can reopen the trip, verify both references and continue from dinner without booking a second room.

### 3. Choose what to keep

- **Keep the trip.** Leave the room and tour untouched. You have ₹2,000 available for another dinner within the original budget.
- **Cancel the trip.** Review the current cancellation terms first. If the hotel deadline has passed and the tour is still freely cancellable, the expected fee is ₹500. You decide whether to proceed.
- **Decide later.** Save the current state and show the next cancellation deadline. Waiting could increase the fee.

Assume you prepaid both bookings and approved cancellation. If the tour returns ₹3,000 immediately and the hotel promises ₹6,500 within five days, the dashboard should show **₹3,000 refunded, ₹6,500 pending and ₹500 in fees**. A cancellation confirmation and a completed refund are separate events.

### 4. Handle an uncertain result

A clear rejection and a lost connection require different responses. Imagine the restaurant accepted your order but the browser lost its connection before receiving the confirmation.

1. Mark the order as **unknown** and pause the workflow.
2. Ask the restaurant to look up the original request.
3. If it exists, save its confirmation. If the restaurant confirms no order exists, offer a retry.
4. If the restaurant cannot check, ask the user to verify the order before trying again.

An **idempotency key** is a unique label for one intended action. When a provider supports it, sending the same label again lets the provider recognize a retry and avoid creating another order. A local history entry alone cannot guarantee that protection.

## How the parts work together

This diagram shows the proposed application. The existing demo covers the browser runtime, the partner connections and local inference.

```mermaid
flowchart TD
    User[You] -->|Request and approval| UI[Dashboard in your browser]
    UI --> Planner[AI planner]
    Planner -->|Proposed steps| Rules[Budget and permission checks]
    Rules -->|Approved steps| Runtime[Browser agent runtime]
    Runtime <-->|Room actions| Hotel[Guesthouse]
    Runtime <-->|Tour actions| Tours[Harbor Tours]
    Runtime <-->|Menu and order actions| Pizza[Little Oven Pizza]
    Runtime -->|Provider responses| Log[(Workflow history)]
    Log --> UI
    Log --> Recovery[Recovery engine]
    Recovery -->|Options and fees| UI
    UI -->|Approved recovery steps| Rules
```

| Component | In plain English | Example |
| --- | --- | --- |
| AI planner | Turns a request into proposed steps | Understands that “a night away for two” requires a room for two guests |
| Policy checks | Compare each proposed action with your approval | Pause when the total would exceed ₹12,000 |
| Agent manifest | Describes a site's agent and where to find it | Harbor Tours identifies the guesthouse as an allowed partner |
| Action bridge | Lets the browser request a specific operation from another site | Ask the guesthouse for its room list |
| Workflow history | Records requests and provider responses | Save ROOM-42 so a later lookup can identify the reservation |
| Recovery engine | Finds supported ways to address a failure | Offer to cancel TOUR-18 after checking the current fee |

The AI can suggest that a room was booked. Only a confirmation from the guesthouse should move that step to **confirmed**. Likewise, the recovery engine should only offer automatic cancellation if the provider exposes that operation and the user has authorized it.

## Try the working demo

The [Harbor Tours partner demo](../agentic-web/examples/harbor_tours_agentified/partner-demo.html) runs on your Mac. It uses the [Cognizant Agentic Web](https://github.com/cognizant-ai-labs/agentic-web) examples with local changes for Ollama and partner routing. A fresh upstream clone does not include this custom page.

1. Start Ollama with the `llama3.2:1b` model installed. Run `ollama list` to check.
2. If the sites are already running, skip to step 3. Otherwise, open three terminals in the sibling `agentic-web` directory and run one command in each using Node.js 22 or newer.

   ```sh
   node skills/agentify-website/scripts/serve_site.mjs examples/guesthouse_agentified --port 8080
   node skills/agentify-website/scripts/serve_site.mjs examples/harbor_tours_agentified --port 8081 --open-as localhost
   node skills/agentify-website/scripts/serve_site.mjs examples/marrow_point_pizza_agentified --host ::1 --port 8083
   ```

3. Open [Ask our neighbors](http://localhost:8081/partner-demo.html) and select **Ask both partners**.
4. Expand **Partner data** on each card. Compare the source records with the agent's reply.

Harbor Tours loads each partner's agent definition into the browser. It reads the guesthouse room list and pizza menu through the partners' action bridges, then asks the local model to summarize the results. The two routes are preselected. No rooms are booked or orders placed.

In our test, each site returned four records. The small local model sometimes returned a tool request or argument error instead of a summary. The source records remain visible so you can check the answer. Room listings alone do not confirm availability for specific dates.

### What to look for when you click “Ask both partners”

1. **Harbor Tours starts the requests.** The demo already knows which two partners to contact. This makes the route predictable while testing a small local model.
2. **The partners return records.** The guesthouse supplies room names and capacity. The restaurant supplies pizza names and prices. Expand **Partner data** to see the original records.
3. **Ollama generates a response.** Compare the response with those records. If the menu lists four pizzas but the reply omits one, the information reached the browser and the model made a mistake while summarizing it.

This distinction matters for recovery. If a booking succeeds but the model produces a confusing reply, the app should retrieve the original confirmation before attempting the booking again.

## Technology stack

### Used in the local demo

| Technology | Role |
| --- | --- |
| HTML, CSS and JavaScript modules | Demo interface and partner requests |
| Cognizant Agentic Web browser runtime | Loads agent networks and runs partner sessions |
| JSON manifests, HOCON and action bridges | Describe capabilities, allowed partners and available operations |
| Node.js | Serves the three local websites |
| Ollama with Llama 3.2 1B | Runs inference locally without a paid API key |

### Planned for AgentTimeMachine

| Layer | Technology | Purpose |
| --- | --- | --- |
| Application | Next.js, React, TypeScript | Dashboard and workflow API routes |
| Interface | Tailwind CSS, shadcn/ui, Lucide React | Layout, accessible controls and icons |
| Visualization | React Flow, Motion | Agent graph and recovery timeline |
| State and validation | Zustand, Zod | Track interface state and validate proposed actions |
| Workflow engine | TypeScript, Saga pattern, idempotency keys | Enforce approvals, prevent duplicate actions and coordinate recovery |
| Storage | SQLite, Drizzle ORM | Persist local checkpoints and receipts |
| Tests | Vitest, Playwright | Test recovery rules and browser workflows |
| Deployment | Netlify, hosted database | Publish a demo with persistent workflow history |

The model proposes a plan. Application code enforces permissions, budget limits and recovery rules. A public deployment will need its own inference configuration because visitors cannot access the developer's local Ollama server.

## First recovery milestone

Demonstrate one complete workflow using simulated reservations. Confirm a room and tour, deliberately fail the dinner step, then let the user choose whether to keep or cancel the reservations. Verify each outcome against the provider and show any remaining charges. Repeat the test after a browser refresh to check that no booking is duplicated.

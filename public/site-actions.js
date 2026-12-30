// Only the current trip summary is exposed. No credentials, run IDs or prompts.
export function registerActions(registry) {
  for (const [name, description, field] of [
    [
      "inspect_trip",
      "Read the current trip, available suggestions, budget, quotes or simulated services.",
      "summary",
    ],
    [
      "estimate_recovery",
      "Read refund estimates on outstanding reservations and confirmed fees and refunds for this simulation.",
      "recovery",
    ],
  ])
    registry.register({
      name,
      description,
      effect: "read",
      availability: "local-only",
      inputSchema: {
        type: "object",
        properties: {},
        additionalProperties: false,
      },
      execute() {
        const data = document.querySelector("#trip-summary")?.textContent;
        if (!data) throw Error("Open the trip workspace to view a plan.");
        return JSON.parse(data)[field];
      },
    });
}

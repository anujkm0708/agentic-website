import test from "node:test";
import assert from "node:assert/strict";
import { normalize, withinBudget, hotelQuery } from "../lib/hotels.ts";
const q = {
  destination: "Goa, India",
  start: "2029-01-01",
  end: "2029-01-04",
  guests: 2,
};
test("Hotel totals use taxes and exclude nightly-only data, unsafe links and unknown prices", () => {
  const { hotels } = normalize(
    {
      properties: [
        {
          name: "Test A",
          total_rate: {
            extracted_lowest: 4800,
            extracted_after_taxes_fees: 5200,
          },
          link: "javascript:alert(1)",
        },
        { name: "Test B", total_rate: { extracted_lowest: 5000 } },
        { name: "Test C", rate_per_night: { extracted_lowest: 500 } },
        { name: "Test D", total_rate: { lowest: "$13", extracted_lowest: 13 } },
        { name: "Test E", total_rate: { extracted_lowest: 0 } },
      ],
    },
    q,
  );
  assert.equal(hotels.length, 2);
  assert.equal(hotels[1].web, undefined);
  assert.equal(hotels[1].rate.inclusive, true);
  assert.deepEqual(
    withinBudget(hotels, 5000).map((h) => h.name),
    ["Test B"],
  );
});
test("Only rooms for this group, deduplicated and sorted by total", () => {
  const room = {
    name: "Double",
    num_guests: 2,
    total_rate: { extracted_lowest: 4300 },
    link: "https://example.com/book",
  };
  const { rooms } = normalize(
    {
      featured_prices: [
        {
          source: "Direct",
          rooms: [room, room, { ...room, name: "Single", num_guests: 1 }],
        },
      ],
      prices: [
        { source: "Another", total_rate: { extracted_after_taxes_fees: 3600 } },
      ],
    },
    { ...q, token: "abc123" },
  );
  assert.deepEqual(
    rooms.map((r) => r.rate.total),
    [3600, 4300],
  );
  assert.equal(rooms[1].link, room.link);
});
test("Reject mismatched dates, currency, guest count and invalid input", () => {
  for (const params of [
    { currency: "USD" },
    { adults: 5 },
    { check_in_date: q.end },
  ])
    assert.throws(() => normalize({ search_parameters: params }, q));
  assert(!hotelQuery.safeParse({ ...q, start: q.end }).success);
  assert(!hotelQuery.safeParse({ ...q, guests: 0 }).success);
});

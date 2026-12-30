import test from "node:test";
import assert from "node:assert/strict";
import { nights, targets, searchLink } from "../lib/travel.ts";
const trip = {
  destination: "Goa, India",
  start: "2028-02-28",
  end: "2028-03-02",
  guests: 2,
  budget: 24000,
};
test("Budget includes leap day and meal costs on departure day", () => {
  assert.equal(nights(trip), 3);
  assert.deepEqual(targets(trip), [4000, 750, 3000]);
});
test("Provider links encode names and preserve dates and group", () => {
  const hotel = new URL(searchLink(trip, 0, "Sea & Sand")).searchParams;
  assert.equal(hotel.get("ss"), "Sea & Sand, Goa, India");
  assert.equal(hotel.get("checkin"), trip.start);
  assert.equal(hotel.get("checkout"), trip.end);
  assert.equal(hotel.get("group_adults"), "2");
  const tour = new URL(searchLink(trip, 2)).searchParams;
  assert.equal(tour.get("date_from"), trip.start);
  assert.equal(tour.get("date_to"), trip.end);
  assert.equal(
    new URL(searchLink(trip, 1, "Café")).searchParams.get("query"),
    "Café, Goa, India",
  );
});

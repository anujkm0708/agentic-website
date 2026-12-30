import test from "node:test";
import assert from "node:assert/strict";
import { rank, range, tables, restaurants } from "../lib/picks.ts";
import { goa, activities } from "../lib/experiences.ts";
import { targets } from "../lib/travel.ts";
test("Meal range upper bound and trip length control the recommendation", () => {
  const rows = restaurants(
    [{ title: "Test", price: "₹200–₹600", place_id: "33" }],
    [{ data_cid: "33", reservation_token: "table1" }],
    "Goa",
  );
  assert.equal(rows[0].table, "table1");
  const trip = {
    guests: 2,
    budget: 25000,
    start: "2027-01-13",
    end: "2027-01-16",
  };
  assert.equal(rank(rows, targets(trip)[1]).length, 1);
  assert.equal(
    rank(rows, targets({ ...trip, end: "2027-01-19" })[1]).length,
    0,
  );
  assert.deepEqual(range("₹400–1,600"), { low: 400, price: 1600 });
  for (const price of ["₹2,000+", "$$", "₹800–400", "FREE"])
    assert.equal(range(price), undefined);
});
test("Ratings and meaningful review counts can beat a cheaper hotel, never a limit", () => {
  const a = { rating: 3.6, reviews: 200, rate: { total: 1000 } },
    b = { rating: 4.7, reviews: 700, rate: { total: 1800 } };
  assert.deepEqual(
    rank([a, b, {}, { rating: 5, reviews: 900, price: 2001 }], 2000),
    [b, a],
  );
  assert.deepEqual(rank([a, b], 1799), [a]);
});
test("Table offers respect date and party and reject unavailable slots", () => {
  const date = "2027-01-13";
  const d = {
    search_information: { party_size: 2, date },
    reservation_options: [
      {
        time_slots: [
          { available: true, time_iso8601: date + "T18:00:00+05:30" },
          { available: false, time_iso8601: date + "T18:30:00+05:30" },
        ],
      },
    ],
  };
  assert.deepEqual(tables(d, date, 2), [{ time: "18:00", providers: "" }]);
  assert.throws(() => tables(d, date, 3));
});
test("Only bookable operator products, and no conversion guesses", () => {
  const tour = {
    slug: "old-goa-heritage-walk",
    name: "Test",
    type: "phive_booking",
    is_in_stock: true,
    is_purchasable: true,
    prices: { price: "120000", currency_code: "INR", currency_minor_unit: 2 },
  };
  assert.deepEqual(
    goa([
      tour,
      { ...tour, is_in_stock: false },
      { ...tour, slug: "other" },
    ]).map((t) => t.price),
    [1200],
  );
  const feed = {
    organic_results: [
      {
        title: "Goa day trip",
        link: "https://www.getyourguide.com/goa-l825/example-t123/",
        rich_snippet: {
          top: { detected_extensions: { price: 10, currency: "$" } },
        },
      },
    ],
  };
  assert.equal(activities(feed, "Goa, India", {}).length, 0);
  assert.equal(activities(feed, "Goa, India", { USD: 0.01 })[0].price, 1000);
});

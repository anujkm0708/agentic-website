import { readFileSync } from "node:fs";
import { DatabaseSync } from "node:sqlite";
import { SiteServer } from "../../agentic-web/skills/agentify-website/scripts/serve_site.mjs";
import { ReservationBook } from "../../agentic-web/examples/guesthouse_agentified/js/reservation-book.js";
import { Calendar } from "../../agentic-web/examples/guesthouse_agentified/js/calendar.js";
import { GuesthouseData } from "../../agentic-web/examples/guesthouse_agentified/js/guesthouse-data.js";
import { TripBook } from "../../agentic-web/examples/harbor_tours_agentified/js/trip-book.js";
import { TourData } from "../../agentic-web/examples/harbor_tours_agentified/js/tour-data.js";
import { App } from "../../agentic-web/examples/marrow_point_pizza_agentified/script.js";
const guest = {
  firstName: "Demo",
  lastName: "Traveler",
  phone: "555 0100 200",
  arrival: "3 pm to 5 pm",
  email: "traveler@example.com",
};
function booking(index, { item, date, fail }) {
  if (!Calendar.isDate(date)) throw Error("Date unavailable");
  if (index === 0) {
    const room = GuesthouseData.ROOMS.find((r) => r.name === item);
    const result = new ReservationBook().place(
      {
        roomId: room.id,
        checkIn: date,
        checkOut: Calendar.addDays(date, 1),
        guests: 2,
        extras: [],
      },
      guest,
    );
    if (!result.booking) throw Error(JSON.stringify(result.errors));
    return result.booking;
  }
  if (index === 1) {
    const tour = TourData.TOURS.find((t) => t.name === item);
    const result = new TripBook().reserve(
      [
        {
          tourId: tour.id,
          date,
          time: tour.times[0],
          adults: 2,
          children: 0,
          under4s: 0,
        },
      ],
      guest,
    );
    if (!result.reservation) throw Error(JSON.stringify(result.errors));
    return result.reservation;
  }
  const pizza = App.MENU.find((p) => p.name === item);
  if (!pizza) throw Error("Unknown pizza");
  if (fail)
    return {
      code: "REJECT-" + crypto.randomUUID().slice(0, 8),
      status: "rejected",
    };
  const cart = Object.assign(Object.create(App.prototype), {
    cart: new Map([[pizza.id, 1]]),
    version: 1,
  });
  const check = cart.checkOrder({
    expectedVersion: 1,
    customerName: "Demo Traveler",
    fulfillment: "pickup",
    orderTime: "19:00",
  });
  if (!check.ok) throw Error(check.reason);
  const order = App.orderFrom(check);
  return { ...order, code: order.orderId, status: "confirmed" };
}
// A separate demo book for each run keeps simultaneous rehearsals independent.
export function apply(db, index, body) {
  const { id, op, item, date, ref } = body;
  if (!/^[0-9a-f-]{36}$/.test(id) || !["book", "cancel", "lookup"].includes(op))
    throw Error("Invalid request");
  const row = db.prepare("SELECT data FROM demo WHERE id=?").get(id);
  const saved = row ? JSON.parse(row.data) : null;
  if (!saved && op === "lookup") return { index, status: "missing" };
  if (!saved && op !== "book") throw Error("Missing booking");
  if (saved && (saved.item !== item || saved.date !== date))
    throw Error("Conflicting retry");
  let record = saved?.record || booking(index, body);
  if (op === "cancel" && (index === 2 || record.code !== ref))
    throw Error("Unsupported cancellation");
  if (index !== 2) {
    const hotel = index === 0,
      book = hotel ? new ReservationBook() : new TripBook();
    if (hotel) book.bookings = [record];
    else book.reservations = [record];
    const lookup = () => book.lookUp(record.code, guest.lastName);
    if (op === "cancel" && record.status !== "cancelled") {
      const result = book.cancel(
        record.code,
        guest.lastName,
        lookup().cancellation?.fee,
      );
      if (result.errors) throw Error("Provider declined cancellation");
    }
    record = lookup()[hotel ? "booking" : "reservation"];
  }
  if (!record) throw Error("Unverified record");
  if (op !== "lookup")
    db.prepare("INSERT OR REPLACE INTO demo VALUES(?,?)").run(
      id,
      JSON.stringify({ item, date, record }),
    );
  return { index, ref: record.code, status: record.status, date, item };
}
class Partner extends SiteServer {
  async answer(req, res) {
    if (
      this.index === 1 &&
      req.method === "GET" &&
      ["/atm-relay", "/atm-relay.js", "/atm-browser.js"].includes(req.url)
    ) {
      const page = req.url === "/atm-relay";
      res.writeHead(200, {
        "Content-Type": page ? "text/html" : "text/javascript",
        "Cache-Control": "no-store",
        "Content-Security-Policy":
          "default-src 'self'; connect-src 'self' http://127.0.0.1:8080 http://localhost:8083; frame-src http://127.0.0.1:8080 http://localhost:8083; frame-ancestors http://localhost:3010",
      });
      return res.end(
        page
          ? '<body><script type="module" src="/atm-relay.js"></script></body>'
          : readFileSync(
              new URL(
                req.url === "/atm-browser.js"
                  ? "../sdk/browser.js"
                  : "./harbor-relay.js",
                import.meta.url,
              ),
            ),
      );
    }
    if (req.url !== "/simulation") return super.answer(req, res);
    if (
      req.method !== "POST" ||
      req.headers.origin ||
      req.headers["x-atm-demo"] !== "1"
    ) {
      res.writeHead(403);
      return res.end();
    }
    try {
      let text = "";
      for await (const chunk of req) {
        text += chunk;
        if (text.length > 4096) throw Error("Invalid size");
      }
      const result = apply(this.db, this.index, JSON.parse(text));
      res.writeHead(200, { "Content-Type": "application/json" });
      res.end(JSON.stringify(result));
    } catch (error) {
      console.error(error.message);
      res.writeHead(409);
      res.end();
    }
  }
}
if (import.meta.main)
  for (const [i, name] of [
    "guesthouse",
    "harbor_tours",
    "marrow_point_pizza",
  ].entries()) {
    const server = new Partner({
      log: null,
      openAs: null,
      folder: "../agentic-web/examples/" + name + "_agentified",
      port: [8080, 8081, 8083][i],
      host: i === 2 ? "::1" : "127.0.0.1",
    });
    server.index = i;
    server.db = new DatabaseSync(name + ".sqlite");
    server.db.exec(
      "CREATE TABLE IF NOT EXISTS demo(id TEXT PRIMARY KEY,data TEXT NOT NULL)",
    );
    await server.start();
    console.log(name, server.options.port);
  }

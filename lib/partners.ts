import { catalogue } from "../sdk/browser.js";
export const partners = [
  {
    name: "Tidewhistle Guesthouse",
    origin: "http://127.0.0.1:8080",
    field: "rooms",
    action: "get_guesthouse_state",
    sample: [
      "Harbor View Room",
      "Lantern Room",
      "Garden Room",
      "Net Loft Suite",
    ],
  },
  {
    name: "Harbor Tours",
    origin: "http://localhost:8081",
    field: "tours",
    action: "get_tours_state",
    sample: ["Seal Rocks Cruise", "Harbor and Lighthouse Loop"],
  },
  {
    name: "Little Oven Pizza",
    origin: "http://localhost:8083",
    field: "menu",
    action: "get_restaurant_state",
    sample: ["Garden Veggie", "Margherita", "Pepperoni", "Roasted Veg"],
  },
];
export function discover(p: (typeof partners)[number]) {
  return catalogue(p, [p]);
}

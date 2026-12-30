import { boot } from "./runtime/index.js";
const node = document.querySelector("#trip-guide");
if (node && !node.dataset.started) {
  node.dataset.started = "true";
  boot(node).catch(() => {
    node.textContent =
      "Trip guide unavailable. The workflow still operates independently.";
  });
}

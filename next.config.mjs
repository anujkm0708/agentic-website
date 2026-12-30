const files = [
  "agent-manifest.json",
  "links.json",
  "agent-mcp.json",
  "time_machine.network.json",
  ".well-known/:file*",
  "runtime/:file*",
  "site-actions.js",
];
export default {
  devIndicators: false,
  serverExternalPackages: ["playwright-core"],
  async headers() {
    return files.map((file) => ({
      source: "/" + file,
      headers: [{ key: "Access-Control-Allow-Origin", value: "*" }],
    }));
  },
};

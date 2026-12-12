// Minimal MCP (Streamable HTTP, JSON-RPC 2.0) client for the Micro tool platform.
// Micro connects agents to 120+ tools / 4,000+ API endpoints (sales, marketing, data
// enrichment, web scraping, SEO, social). We do NOT hard-code Micro tool names: the client
// calls tools/list on your Micro MCP endpoint and maps each pipeline step to a discovered tool
// (override with MICRO_TOOL_* env vars).
const STEPS = {
  signals: { env: "MICRO_TOOL_SIGNALS", keywords: ["news", "funding", "hiring", "job", "signal"] },
  enrich:  { env: "MICRO_TOOL_ENRICH",  keywords: ["enrich", "company", "firmographic"] },
  contact: { env: "MICRO_TOOL_CONTACT", keywords: ["contact", "person", "people", "email find"] },
  scrape:  { env: "MICRO_TOOL_SCRAPE",  keywords: ["scrape", "crawl", "web page"] },
  crm:     { env: "MICRO_TOOL_CRM",     keywords: ["crm", "deal", "create contact"] }
};

export class MicroClient {
  constructor({ url = process.env.MICRO_MCP_URL, apiKey = process.env.MICRO_API_KEY } = {}) {
    if (!url || !apiKey) throw new Error("Set MICRO_MCP_URL and MICRO_API_KEY (see .env.example) or run with --demo");
    this.url = url; this.apiKey = apiKey; this.id = 0; this.session = null;
  }
  async rpc(method, params = {}) {
    const headers = { "content-type": "application/json", accept: "application/json, text/event-stream", authorization: "Bearer " + this.apiKey };
    if (this.session) headers["mcp-session-id"] = this.session;
    const res = await fetch(this.url, { method: "POST", headers, body: JSON.stringify({ jsonrpc: "2.0", id: ++this.id, method, params }) });
    this.session = res.headers.get("mcp-session-id") || this.session;
    const text = await res.text();
    const json = text.trim().startsWith("{") ? JSON.parse(text) : JSON.parse(text.split("\n").filter(l => l.startsWith("data:")).pop().slice(5));
    if (json.error) throw new Error(method + ": " + json.error.message);
    return json.result;
  }
  async init() {
    await this.rpc("initialize", { protocolVersion: "2025-03-26", capabilities: {}, clientInfo: { name: "micro-gtm-signal-to-pipeline", version: "1.0.0" } });
    const { tools } = await this.rpc("tools/list");
    this.tools = tools;
    this.map = {};
    for (const [step, cfg] of Object.entries(STEPS)) {
      const forced = process.env[cfg.env];
      const hit = forced ? tools.find(t => t.name === forced)
        : tools.find(t => cfg.keywords.some(k => (t.name + " " + (t.description || "")).toLowerCase().includes(k)));
      if (hit) this.map[step] = hit.name;
    }
    return this.map;
  }
  async step(step, args) {
    const name = this.map?.[step];
    if (!name) return null;
    const r = await this.rpc("tools/call", { name, arguments: args });
    const txt = (r.content || []).filter(c => c.type === "text").map(c => c.text).join("\n");
    try { return JSON.parse(txt); } catch { return txt; }
  }
}

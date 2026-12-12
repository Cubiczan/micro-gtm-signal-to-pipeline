// Micro API client (https://www.trymicro.io/docs). Server-side only: never ship MICRO_API_KEY to a browser.
// Flow per step: GET catalog product (contract) -> POST /quotes -> POST /orders (Idempotency-Key,
// max_cost_microusd ceiling) -> poll GET /orders/{id} -> GET /orders/{id}/result.
import { randomUUID } from "node:crypto";

// Real Micro catalog products (verified on the public catalog, Dec 12 2026). Prices in micro-USD per unit.
export const MICRO_PRODUCTS = {
  news:      { id: "prd_0905d9b77a4ea111f0d73349", label: "PredictLeads · A company's classified news events by domain", input: d => ({ path: { company_id_or_domain: d }, query: { limit: 20 } }) },
  funding:   { id: "prd_0be338c894d9e89c74f63543", label: "LeadMagic · A company's funding history by domain or name", input: d => ({ body: { company_domain: d } }) },
  jobs:      { id: "prd_130bf50781e032f43c462365", label: "LeadMagic · Search job postings by company, location or date", input: (d, name) => ({ body: { company_name: name || d, job_title: "Sales", per_page: 10, page: 1 } }) },
  enrich:    { id: "prd_936cb606320135d679a25096", label: "Prospeo · Company lookup and enrichment", input: d => ({ body: { data: { company_website: d } } }) },
  map:       { id: "prd_b23a635bc3af7a5ae6b81702", label: "Firecrawl · Map a website", input: d => ({ body: { url: "https://" + d, limit: 10, search: "pricing careers customers" } }) },
  verify:    { id: "prd_011388db23ff67154cb71e0e", label: "MillionVerifier · Verify email", input: email => ({ query: { email } }) }
};

export class MicroClient {
  constructor({ base = process.env.MICRO_BASE_URL || "https://www.trymicro.io", apiKey = process.env.MICRO_API_KEY, maxCostMicroUsd = process.env.MICRO_MAX_COST_MICROUSD || "200000" } = {}) {
    if (!apiKey) throw new Error("Set MICRO_API_KEY (scopes: orders:write, usage:read) or run with --demo");
    this.base = base.replace(/\/$/, ""); this.key = apiKey; this.max = String(maxCostMicroUsd);
  }
  async req(path, { method = "GET", body, idem } = {}) {
    const headers = { Authorization: "Bearer " + this.key };
    if (body) headers["Content-Type"] = "application/json";
    if (idem) headers["Idempotency-Key"] = idem;
    const r = await fetch(this.base + "/api/live/v1" + path, { method, headers, body: body && JSON.stringify(body), redirect: "error", signal: AbortSignal.timeout(30000) });
    if (!r.ok) throw new Error(method + " " + path + " -> " + r.status + " " + (await r.text()));
    return r.json();
  }
  product(id) { return this.req("/catalog/products/" + id); }
  quote(product_id, input) { return this.req("/quotes", { method: "POST", body: { product_id, input, max_cost_microusd: this.max } }); }
  async order(product_id, input) {
    const o = await this.req("/orders", { method: "POST", idem: randomUUID(), body: { product_id, input, max_cost_microusd: this.max } });
    const id = o.id || o.order_id;
    for (let i = 0; i < 60; i++) {
      const s = await this.req("/orders/" + id);
      if (s.status === "succeeded") return this.req("/orders/" + id + "/result");
      if (["failed", "canceled"].includes(s.status)) throw new Error("order " + id + " " + s.status);
      await new Promise(r => setTimeout(r, 2000));
    }
    throw new Error("order " + id + " still running; reconcile later with the same ID");
  }
  async run(step, ...args) {
    const p = MICRO_PRODUCTS[step];
    try { return await this.order(p.id, p.input(...args)); } catch (e) { console.error("[micro] " + step + ": " + e.message); return null; }
  }
}

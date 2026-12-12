#!/usr/bin/env node
// node cli.mjs --demo                        synthetic data, no key
// node --env-file=.env cli.mjs --quote --domains acme.com     price the run on Micro (no spend)
// node --env-file=.env cli.mjs --domains acme.com,globex.com  live run through Micro orders
import { readFileSync, writeFileSync } from "node:fs";
import { runPipeline } from "./lib/engine.js";

const args = process.argv.slice(2);
const sample = JSON.parse(readFileSync(new URL("./data/sample.json", import.meta.url)));
const icp = sample.icp;
let accounts = sample.accounts;
const domains = args.includes("--domains") ? args[args.indexOf("--domains") + 1].split(",").filter(Boolean) : [];

const pick = (o, ...ks) => { for (const k of ks) { const v = k.split(".").reduce((a, b) => a?.[b], o); if (v != null) return v; } };
const list = x => Array.isArray(x) ? x : (x?.data || x?.items || x?.results || x?.jobs || x?.rounds || []);

if (!args.includes("--demo")) {
  const { MicroClient, MICRO_PRODUCTS } = await import("./micro-client.mjs");
  const micro = new MicroClient();
  if (args.includes("--quote")) {
    let total = 0;
    for (const d of domains) for (const [step, p] of Object.entries(MICRO_PRODUCTS)) {
      if (step === "verify") continue;
      const q = await micro.quote(p.id, p.input(d, d));
      total += Number(q.estimated_micro || 0);
      console.log(d.padEnd(22) + p.label + "  ~$" + (Number(q.estimated_micro || 0) / 1e6).toFixed(4));
    }
    console.log("Estimated total: $" + (total / 1e6).toFixed(4)); process.exit(0);
  }
  accounts = [];
  for (const domain of domains) {
    const [firmo, news, funding, map] = await Promise.all([micro.run("enrich", domain), micro.run("news", domain), micro.run("funding", domain), micro.run("map", domain)]);
    const c = pick(firmo, "company", "data.company", "response") || firmo || {};
    const name = pick(c, "name", "company_name") || domain;
    const jobs = await micro.run("jobs", domain, name);
    const signals = [];
    for (const n of list(news).slice(0, 10)) {
      const a = n.attributes || n; const cat = String(a.category || a.type || "");
      const type = /fund|invest|acqui/i.test(cat) ? "funding" : /hire|hiring|join|appoint|promot|leav/i.test(cat) ? "leadership_change" : /launch|release/i.test(cat) ? "product_launch" : /expan|open|office/i.test(cat) ? "expansion" : /layoff|close|decreas/i.test(cat) ? "negative_news" : "tech_change";
      signals.push({ type, date: a.found_at || a.date || new Date().toISOString(), summary: a.summary || a.title || cat, source: "Micro/PredictLeads" });
    }
    const lastRound = list(funding)[0];
    if (lastRound) signals.push({ type: "funding", date: lastRound.date || lastRound.announced_on || new Date().toISOString(), summary: "Funding round " + (lastRound.round_type || lastRound.type || "") + " " + (lastRound.amount || ""), source: "Micro/LeadMagic" });
    const jl = list(jobs);
    if (jl.length) signals.push({ type: "hiring_gtm", date: new Date().toISOString(), summary: jl.length + " open sales/GTM roles", source: "Micro/LeadMagic" });
    accounts.push({ name, domain, industry: pick(c, "industry") || "", employees: Number(pick(c, "employee_count", "employees", "headcount") || 0),
      region: pick(c, "location.country_code", "country", "hq_country") || "", techStack: pick(c, "technology.technology_names", "technologies") || [],
      signals, contacts: [], pagesMapped: list(map).length || (map?.links || []).length });
  }
}

const results = runPipeline(accounts, icp);
for (const r of results) {
  console.log("[" + r.scored.tier + " " + String(r.scored.score).padStart(3) + "] " + r.account.name + " -> " + (r.contact ? r.contact.name + " (" + r.contact.title + ")" : "no contact yet"));
  console.log("      subject: " + r.outreach.subject);
}
writeFileSync("pipeline-output.json", JSON.stringify(results.map(r => r.crm), null, 2));
console.log("\nWrote pipeline-output.json (" + results.length + " CRM-ready records). Drafts only, nothing is sent.");

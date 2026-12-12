#!/usr/bin/env node
// Usage: node cli.mjs --demo            (synthetic data, no key needed)
//        node cli.mjs --domains a.com,b.com [--push-crm]   (live via Micro MCP)
import { readFileSync, writeFileSync } from "node:fs";
import { runPipeline } from "./lib/engine.js";

const args = process.argv.slice(2);
const sample = JSON.parse(readFileSync(new URL("./data/sample.json", import.meta.url)));
const icp = sample.icp;
let accounts = sample.accounts;

if (!args.includes("--demo")) {
  const { MicroClient } = await import("./micro-client.mjs");
  const micro = new MicroClient();
  const map = await micro.init();
  console.error("Micro tools mapped:", map);
  const domains = (args[args.indexOf("--domains") + 1] || "").split(",").filter(Boolean);
  accounts = [];
  for (const domain of domains) {
    const firmo = (await micro.step("enrich", { domain })) || {};
    const signals = (await micro.step("signals", { query: domain, company: firmo.name || domain })) || [];
    const contacts = (await micro.step("contact", { domain, titles: icp.personas })) || [];
    accounts.push({ name: firmo.name || domain, domain, industry: firmo.industry || "", employees: firmo.employees || 0,
      region: firmo.country || "", techStack: firmo.technologies || [], signals: Array.isArray(signals) ? signals : [], contacts: Array.isArray(contacts) ? contacts : [] });
  }
  var pushCrm = args.includes("--push-crm") ? micro : null;
}

const results = runPipeline(accounts, icp);
for (const r of results) {
  console.log("[" + r.scored.tier + " " + String(r.scored.score).padStart(3) + "] " + r.account.name + " -> " + (r.contact ? r.contact.name + " (" + r.contact.title + ")" : "no contact"));
  console.log("      subject: " + r.outreach.subject);
}
writeFileSync("pipeline-output.json", JSON.stringify(results.map(r => r.crm), null, 2));
console.log("\nWrote pipeline-output.json (" + results.length + " CRM-ready records)");
if (typeof pushCrm !== "undefined" && pushCrm) {
  for (const r of results.filter(x => x.scored.tier === "A" || x.scored.tier === "B")) await pushCrm.step("crm", r.crm);
  console.log("Pushed A/B tier records to CRM via Micro");
}

import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { runPipeline, scoreAccount } from "./lib/engine.js";
const s = JSON.parse(readFileSync(new URL("./data/sample.json", import.meta.url)));
const r = runPipeline(s.accounts, s.icp);
assert.equal(r.length, 5);
assert.equal(r[0].account.name, "Northwind Analytics (example)");
assert.ok(r[0].scored.tier === "A", "funded + hiring account should be tier A, got " + r[0].scored.tier);
const g = r.find(x => x.account.name.startsWith("Granite"));
assert.equal(g.scored.tier, "D");
for (const x of r) { assert.ok(x.outreach.body.includes("reply")); assert.ok(x.crm.deal.name); }
assert.ok(scoreAccount({ signals: [] }, {}).score >= 0);
console.log("All tests passed. Ranking:", r.map(x => x.scored.tier + x.scored.score + " " + x.account.name).join(" | "));

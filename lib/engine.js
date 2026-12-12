// Signal-to-Pipeline engine: pure functions shared by the web app and the CLI.
// No network calls here. Live data arrives through the Micro adapter (micro-client.mjs).

export const SIGNAL_WEIGHTS = {
  funding: 25, hiring_gtm: 20, leadership_change: 15, tech_change: 12,
  product_launch: 10, expansion: 10, competitor_churn: 18, web_traffic_spike: 8, negative_news: -15
};

export function scoreAccount(account, icp) {
  let fit = 0; const reasons = [];
  if (icp.industries?.some(i => account.industry?.toLowerCase().includes(i.toLowerCase()))) { fit += 25; reasons.push("Industry matches ICP"); }
  const emp = account.employees ?? 0;
  if (emp >= (icp.minEmployees ?? 0) && emp <= (icp.maxEmployees ?? Infinity)) { fit += 20; reasons.push(emp + " employees is inside ICP band"); }
  if (icp.regions?.includes(account.region)) { fit += 10; reasons.push("Region " + account.region + " in territory"); }
  const stackHits = (account.techStack || []).filter(t => (icp.complementaryTech || []).includes(t));
  if (stackHits.length) { fit += Math.min(15, stackHits.length * 5); reasons.push("Uses " + stackHits.join(", ")); }
  let intent = 0;
  const now = Date.parse(icp.asOf || "2026-12-12");
  for (const s of account.signals || []) {
    const w = SIGNAL_WEIGHTS[s.type] ?? 5;
    const ageDays = Math.max(0, (now - Date.parse(s.date)) / 86400000);
    const decay = ageDays <= 30 ? 1 : ageDays <= 90 ? 0.6 : 0.25;
    intent += w * decay;
    reasons.push((w >= 0 ? "+" : "") + Math.round(w * decay) + " " + s.type.replace(/_/g, " ") + ": " + s.summary);
  }
  const score = Math.max(0, Math.min(100, Math.round((fit / 70) * 45 + (Math.min(70, intent) / 70) * 55)));
  const tier = score >= 70 ? "A" : score >= 50 ? "B" : score >= 30 ? "C" : "D";
  return { score, tier, fit, intent: Math.round(intent), reasons };
}

export function pickPersona(account, icp) {
  const order = icp.personas || ["VP Sales", "Head of RevOps", "CRO"];
  for (const p of order) {
    const c = (account.contacts || []).find(x => x.title.toLowerCase().includes(p.toLowerCase()));
    if (c) return c;
  }
  return (account.contacts || [])[0] || null;
}

export function topSignal(account) {
  return [...(account.signals || [])].sort((a, b) => (SIGNAL_WEIGHTS[b.type] ?? 5) - (SIGNAL_WEIGHTS[a.type] ?? 5))[0];
}

export function draftOutreach(account, contact, icp) {
  const sig = topSignal(account);
  const first = contact?.name?.split(" ")[0] || "there";
  const hook = sig ? "Saw " + sig.summary.charAt(0).toLowerCase() + sig.summary.slice(1) : "Noticed " + account.name + " is growing";
  const subject = sig ? account.name + " + " + sig.type.replace(/_/g, " ") : "Quick idea for " + account.name;
  const body = [
    "Hi " + first + ",",
    "",
    hook + ". Teams at that stage usually feel it first in " + (icp.painPoint || "pipeline coverage") + ".",
    "",
    icp.valueProp || "We help GTM teams turn buying signals into booked meetings automatically.",
    "",
    "Worth a 15-minute look next week? If not a priority, just reply \"no\" and I won't follow up.",
    "",
    icp.senderName || "[Your name]"
  ].join("\n");
  const followUps = [
    { day: 3, channel: "LinkedIn", text: "Connect note referencing " + (sig ? sig.type.replace(/_/g, " ") : "their growth") },
    { day: 6, channel: "Email", text: "Share one relevant customer proof point for " + account.industry },
    { day: 10, channel: "Email", text: "Breakup email with an opt-out" }
  ];
  return { subject, body, followUps };
}

export function toCrmRecords(account, scored, contact, outreach) {
  return {
    company: { name: account.name, domain: account.domain, industry: account.industry, employees: account.employees, region: account.region },
    contact: contact ? { name: contact.name, title: contact.title, email: contact.email } : null,
    deal: { name: account.name + " - Signal-led opportunity", stage: scored.tier === "A" ? "Qualified" : "Prospecting", score: scored.score, tier: scored.tier },
    note: "Signals: " + (account.signals || []).map(s => s.type).join(", ") + "\nTop reasons:\n- " + scored.reasons.slice(0, 4).join("\n- "),
    task: { title: "Send first touch to " + (contact?.name || account.name), due_in_days: scored.tier === "A" ? 0 : 2 },
    outreach
  };
}

export function runPipeline(accounts, icp) {
  return accounts.map(a => {
    const scored = scoreAccount(a, icp);
    const contact = pickPersona(a, icp);
    const outreach = draftOutreach(a, contact, icp);
    return { account: a, scored, contact, outreach, crm: toCrmRecords(a, scored, contact, outreach) };
  }).sort((x, y) => y.scored.score - x.scored.score);
}

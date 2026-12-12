# ⚡ Signal-to-Pipeline GTM Agent (built for Micro)

**Live demo (no login, no API key):** https://micro-gtm-signal-to-pipeline.vercel.app
**Copy-paste agent prompt:** [PROMPT.md](PROMPT.md)

Turns raw buying signals into a ranked, CRM-ready pipeline:

> signals (funding, GTM hiring, leadership change, tech change, launches, competitor churn, layoffs)
> → firmographic enrichment → fit × intent score (A/B/C/D) → right buyer persona
> → signal-led first-touch email + 3-step sequence → CRM company/contact/deal/note/task records.

Built at the *Build a GTM Automation with Micro* hackathon (Corgi Cafe, NYC, Dec 12 2026).
Micro connects an agent to 120+ tools and 4,000+ API endpoints across sales, marketing, data
enrichment, web scraping, SEO and social media, so one MCP connection covers every step below.

## Architecture

```
            ICP (industries, size band, territories, tech, personas, pain, value prop)
                                   │
 target domains ──► ┌──────────────┴──────────────────────────────┐
                    │  Micro MCP (one connection, tools/list)      │
                    │  • news / jobs / funding / web scraping  ──► signals[]
                    │  • company enrichment                    ──► firmographics
                    │  • contact / people data                 ──► contacts[]
                    └──────────────┬──────────────────────────────┘
                                   ▼
                lib/engine.js (pure, tested, shared by web + CLI)
            scoreAccount → pickPersona → draftOutreach → toCrmRecords
                                   ▼
          ranked table + pipeline-output.json ──► Micro CRM tools (--push-crm, A/B tiers only)
```

## Micro tools used

The client (`micro-client.mjs`) speaks standard MCP (Streamable HTTP, JSON-RPC 2.0):
`initialize` → `tools/list` → `tools/call`. It does not hard-code tool names. It discovers
your Micro workspace's tools and maps each pipeline step by capability. To pin an exact tool,
set the matching env var:

| Step | Micro capability | Env override |
|---|---|---|
| Signals | news, job postings, funding, web search | `MICRO_TOOL_SIGNALS` |
| Enrich | company / firmographic enrichment | `MICRO_TOOL_ENRICH` |
| Persona | contact / people data | `MICRO_TOOL_CONTACT` |
| Scrape | web scraping of company pages | `MICRO_TOOL_SCRAPE` |
| CRM | create company / contact / deal | `MICRO_TOOL_CRM` |

## Run it

```bash
git clone https://github.com/Cubiczan/micro-gtm-signal-to-pipeline && cd micro-gtm-signal-to-pipeline
npm test                     # unit tests on the scoring engine
npm run demo                 # synthetic accounts, no key needed
cp .env.example .env         # add MICRO_MCP_URL + MICRO_API_KEY (never commit .env)
node --env-file=.env cli.mjs --domains acme.com,globex.com            # live via Micro
node --env-file=.env cli.mjs --domains acme.com --push-crm            # also write A/B tiers to CRM
```

The web workbench (`index.html`) is static: open it with any static server, or use the live demo.
Edit the ICP on the left and re-run to watch the ranking change.

## Scoring

* **Fit (0–70):** industry +25, headcount in band +20, territory +10, complementary tech +5 each (max 15)
* **Intent:** funding 25 · GTM hiring 20 · competitor churn 18 · leadership change 15 · tech change 12 · launch 10 · expansion 10 · traffic spike 8 · negative news −15, decayed ×1 (≤30 days), ×0.6 (≤90 days), ×0.25 (older)
* **Score** = 45·fit/70 + 55·min(70,intent)/70 → Tier A ≥70, B ≥50, C ≥30, D below that

## Example workflows

1. *"Here are 50 domains from last quarter's closed-lost list. Re-score them on fresh signals and revive the A tier."*
2. *"Find Series A–B fintechs in the US hiring SDRs this month, draft first touches to the Head of RevOps."*
3. *"Every Monday, re-score my open pipeline and create follow-up tasks for accounts whose intent jumped."*

## Safety

* All demo data is synthetic (`*.example.com` domains, fictional people).
* No API keys, passwords or `.env` files are committed. Secrets are read only from env vars.
* The agent drafts outreach. It never sends email without human approval. Every draft includes an opt-out.

MIT License · Cubiczan

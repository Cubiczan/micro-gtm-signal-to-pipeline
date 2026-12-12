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
                    │  Micro API /api/live/v1 (quote -> order)      │
                    │  • PredictLeads news, LeadMagic funding+jobs ──► signals[]
                    │  • Prospeo enrichment, Firecrawl site map  ──► firmographics
                    │  • MillionVerifier email check            ──► safe-to-send
                    └──────────────┬──────────────────────────────┘
                                   ▼
                lib/engine.js (pure, tested, shared by web + CLI)
            scoreAccount → pickPersona → draftOutreach → toCrmRecords
                                   ▼
          ranked table + pipeline-output.json (CRM-ready company/contact/deal/note/task)
```

## Micro tools and endpoints used

Built on the **Micro API** (https://www.trymicro.io/docs, base URL `https://www.trymicro.io`), one key and one balance for every tool:

| Endpoint | Used for |
|---|---|
| `GET /api/live/v1/catalog/products/{id}` | read each tool's input_schema, price_micro, maximum_micro |
| `POST /api/live/v1/quotes` | --quote mode: price the whole run before spending |
| `POST /api/live/v1/orders` (Idempotency-Key, max_cost_microusd) | run each tool under a spending ceiling |
| `GET /api/live/v1/orders/{id}` and `GET /api/live/v1/orders/{id}/result` | poll status and collect results |

Micro catalog tools (real product IDs from the public catalog):

| Step | Micro tool | Product ID |
|---|---|---|
| Signals: news events | PredictLeads · A company's classified news events by domain | `prd_0905d9b77a4ea111f0d73349` |
| Signals: funding | LeadMagic · A company's funding history by domain or name | `prd_0be338c894d9e89c74f63543` |
| Signals: GTM hiring | LeadMagic · Search job postings by company, location or date | `prd_130bf50781e032f43c462365` |
| Firmographics | Prospeo · Company lookup and enrichment | `prd_936cb606320135d679a25096` |
| Site map (pricing, careers, customers) | Firecrawl · Map a website | `prd_b23a635bc3af7a5ae6b81702` |
| Email check before any send | MillionVerifier · Verify email | `prd_011388db23ff67154cb71e0e` |

**Agent mode:** connect any MCP client to Micro's remote MCP server `https://www.trymicro.io/mcp` (OAuth, or bearer MICRO_API_KEY with usage:read) and paste [PROMPT.md](PROMPT.md). Codex example:

```toml
[mcp_servers.micro]
url = "https://www.trymicro.io/mcp"
bearer_token_env_var = "MICRO_API_KEY"
```

## Run it

```bash
git clone https://github.com/Cubiczan/micro-gtm-signal-to-pipeline && cd micro-gtm-signal-to-pipeline
npm test                     # unit tests on the scoring engine
npm run demo                 # synthetic accounts, no key needed
cp .env.example .env         # add MICRO_API_KEY (orders:write, usage:read) (never commit .env)
node --env-file=.env cli.mjs --quote --domains acme.com,globex.com    # price it on Micro, no spend
node --env-file=.env cli.mjs --domains acme.com,globex.com            # live run through Micro orders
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

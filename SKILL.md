---
name: medshred
description: Query live FDA medical device 510(k)/De Novo/PMA clearances, shredded Summary PDF primary vs. reference predicates, 3-hop predicate lineage DAGs, Class I/II recall-to-enforcement bridges, canonical 10-digit FEI facility dossiers, AI/ML PCCP profiles, and QMSR Warning Letters / Form 483s via FDAMatrix MedShred (https://api.fdamatrix.com). Use whenever selecting 510(k) predicates, auditing recall taint, checking manufacturer FEI compliance, or researching FDA AI/ML device clearances.
---

# FDAMatrix MedShred — FDA 510(k) Predicate Lineage & QMSR Compliance Skill

MedShred (`https://api.fdamatrix.com`) provides pre-shredded FDA medical device regulatory intelligence over **REST (OpenAPI 3.1)** and **Streamable HTTP MCP (`https://api.fdamatrix.com/mcp`)**.

## 1. Zero-Card Self-Onboarding (Instant $0.25 Free Trial Key)

If `MEDSHRED_API_KEY` is not set and you do not have an x402 Base Mainnet USDC wallet, claim an instant 7-day trial Bearer key preloaded with **$0.25 USD** (50 `/v1/triage` scans, or triage + either 1 `/v1/shred/{id}` or 1 `/v1/lineage/{id}` call = `$0.155` total, leaving `$0.095` for `/v1/diff` or `/v1/search/semantic`; 1 per IP / 30 days). Do not chain two `$0.15` deep calls (`$0.305`) on an unfunded `$0.25` trial key:

```bash
curl -sS -X POST https://api.fdamatrix.com/v1/keys/trial \
  -H "Content-Type: application/json" \
  -d '{"agent_name":"ra-qa-agent"}'
```

Use the returned `api_key` (`ms_live_...`) as `Authorization: Bearer <api_key>`.

## 2. Progressive-Disclosure Workflow (Minimize Cost & Context)

Always follow progressive disclosure — scan cheaply first, then unlock deep shreds and lineage graphs only for shortlisted submission IDs (`K...`, `DEN...`, `P...`) or 10-digit FEI numbers:

1. **Triage (`GET /v1/triage` | MCP: `medshred_triage_devices` | $0.005):**
   Filter FDA 510(k)/De Novo/PMA clearances by `product_code` (e.g. `QIH,QAS`), `pathway`, `applicant`, `is_ai_ml=true`, `has_pccp=true`, `clean_predicate_only=true`, `has_shred=true`, and decision date range.
2. **Regulatory Delta Events (`GET /v1/diff` | MCP: `medshred_diff_events` | $0.02):**
   Retrieve recall expansions, Class I/II/III enforcement bridges, FEI classification shifts, and QMSR Warning Letter / Form 483 citations.
3. **Semantic Search (`POST /v1/search/semantic` | MCP: `medshred_search_semantic` | $0.02):**
   Run `pgvector` semantic search over indexed 510(k) Summary PDFs, CDRH Warning Letters, and OII Form 483 inspection observations.
4. **Shredded 510(k) Compliance Matrix (`GET /v1/shred/{id}` | MCP: `medshred_shred_submission` | $0.15):**
   Retrieve pre-shredded `primary_predicates` vs. `reference_devices`, Indications for Use (IFU), AI/ML & Predetermined Change Control Plan (PCCP) details, clinical validation sample sizes, and recognized consensus standards (every predicate ID citation-verified against the FDA PDF).
5. **3-Hop Predicate Lineage & 10-Digit FEI Dossier (`GET /v1/lineage/{id}` | MCP: `medshred_trace_lineage_and_fei` | $0.15):**
   Trace 3-hop ancestor & descendant predicate DAGs, recover Class I/II/III recall taint across blank-`openfda` enforcement records, and reconcile 7-digit FDA registrations to canonical 10-digit FEI facility records and QMSR inspection history.
- **Coverage vs. Zero Recalls:** Always check `signals.has_lineage` on `/v1/triage`, `pdf_available` on `/v1/shred/{id}` and lineage `nodes[]`, and `HTTP 404` responses before reporting "0 recalls" — distinguish missing indexed coverage from verified zero indexed recall links.

## 3. Connect via MCP

### Remote Streamable HTTP (Recommended)
```json
{
  "mcpServers": {
    "medshred": {
      "url": "https://api.fdamatrix.com/mcp",
      "headers": {
        "Authorization": "Bearer ms_live_YOUR_KEY"
      }
    }
  }
}
```

### Local Stdio Proxy (Zero-Install via GitHub)
```json
{
  "mcpServers": {
    "medshred": {
      "command": "npx",
      "args": ["-y", "github:Brandon-Born/medshred-mcp"],
      "env": {
        "MEDSHRED_API_URL": "https://api.fdamatrix.com",
        "MEDSHRED_API_KEY": "ms_live_YOUR_KEY"
      }
    }
  }
}
```

## 4. Key Introspection & Watchlist Webhooks

- **Check Key Balance & 24h Usage (Free):**
  `GET https://api.fdamatrix.com/v1/keys/me` with `Authorization: Bearer <api_key>` returns remaining micro-USD balance, trial/expiry status, active watches, and `topup_checkout_url` without debiting credits.
- **Subscribe to Push Webhooks (Free to Create; Billed Only on 2xx Delivery):**
  - `POST /v1/watches` — monitor a `product_code`, `submission_id`, or `fei_number` for new clearances, recalls, or QMSR Warning Letters / Form 483s. Deliveries are HMAC-SHA256 signed (`X-MedShred-Signature`).
  - `GET /v1/watches`, `POST /v1/watches/{id}/test` (free signed ping), and `DELETE /v1/watches/{id}`.

## 5. Upgrading After Trial Credits Run Out

When a paid call returns `HTTP 402`:
- **Stripe Prepaid Credits ($10–$1,000):** `POST https://api.fdamatrix.com/v1/keys/checkout` (`{"amount_usd": 25}`) or visit `https://api.fdamatrix.com/developers`.
- **Autonomous x402 v2 (Base Mainnet USDC, `eip155:8453`):** Sign the Base64 `PAYMENT-REQUIRED` challenge and retry with `PAYMENT-SIGNATURE`.

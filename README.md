# FDAMatrix MedShred — MCP Server, CLI & Agent Skill

[![Official MCP Registry](https://img.shields.io/badge/MCP%20Registry-com.fdamatrix%2Fmedshred-0c4a6e)](https://registry.modelcontextprotocol.io/v0.1/servers?search=fdamatrix)
[![Is Agentic 100/100](https://img.shields.io/badge/Is%20Agentic-100%2F100-1d6644)](https://is-agentic.com/scan/api.fdamatrix.com)
[![Glama MCP Server Score](https://glama.ai/mcp/servers/Brandon-Born/medshred-mcp/badges/score.svg)](https://glama.ai/mcp/servers/Brandon-Born/medshred-mcp)

Agent-first, pay-per-call **FDA medical device 510(k) predicate lineage, AI/ML PCCP, recall-to-enforcement Class I/II bridge, canonical 10-digit FEI facility compliance, and QMSR Warning Letter / Form 483 intelligence** MCP server, OpenAPI 3.1 REST API, and Agent Skill.

- **Live API & Developer Portal:** https://api.fdamatrix.com
- **Remote Streamable HTTP MCP:** `https://api.fdamatrix.com/mcp`
- **OpenAPI 3.1 Spec:** https://api.fdamatrix.com/openapi.json
- **Agent Instructions (`llms.txt`):** https://api.fdamatrix.com/llms.txt
- **x402 Discovery:** https://api.fdamatrix.com/.well-known/x402.json

---

## 5-Second Quickstart (Free $0.25 Trial Key — No Card Required)

Mint an instant 7-day Bearer key preloaded with **$0.25 USD** — enough for **50 `/v1/triage` scans ($0.005 each)** or **triage + 1 deep `$0.15` call (`$0.155` total, leaving `$0.095` for `/v1/diff`, `/v1/search/semantic`, or more triage)**:

```bash
curl -sS -X POST https://api.fdamatrix.com/v1/keys/trial \
  -H "Content-Type: application/json" \
  -d '{"agent_name":"ra-qa-agent"}'
```

Or run the included zero-dependency FDA 510(k) predicate & recall-taint audit starter script in either `$0.155` free-trial mode:

```bash
# Mode A ($0.155 total): Triage AI/ML clearances ($0.005) + pre-shredded 510(k) PDF matrix ($0.15)
node examples/predicate-audit-agent.mjs --mode=shred QIH,QAS K262765

# Mode B ($0.155 total): Triage AI/ML clearances ($0.005) + 3-hop lineage & Class II recall-bridge audit ($0.15)
node examples/predicate-audit-agent.mjs --mode=lineage QIH,QAS K200621
```

With a funded prepaid `MEDSHRED_API_KEY` (`$10+` or x402 Base Mainnet USDC), pass `--mode=all` to run triage, PDF shred, and multi-target lineage in one run.

---

## Progressive-Disclosure Tools & Pricing

Discovery (`initialize`, `tools/list`, `/health`, `/v1/pricing`, `/openapi.json`, `/.well-known/mcp.json`) is **free**.

| REST Endpoint | MCP Tool | Price (USD) | What It Returns |
| --- | --- | --- | --- |
| `GET /v1/triage` | `medshred_triage_devices` | **$0.005** | Compact FDA 510(k)/De Novo/PMA scan (`product_code`, `is_ai_ml`, `has_pccp`, `clean_predicate_only`, `has_shred`) |
| `GET /v1/diff` | `medshred_diff_events` | **$0.02** | Pre-computed regulatory deltas (recalls, inherited recall taints, FEI mismatches, QMSR Warning Letters & Form 483s) |
| `POST /v1/search/semantic` | `medshred_search_semantic` | **$0.02** | `pgvector` semantic search over shredded 510(k) Summary PDFs, Warning Letters & Form 483s |
| `GET /v1/shred/{id}` | `medshred_shred_submission` | **$0.15** | Pre-shredded 510(k)/De Novo PDF JSON: `primary_predicates` vs. `reference_devices`, IFU, testing & PCCP profile |
| `GET /v1/lineage/{id}` | `medshred_trace_lineage_and_fei` | **$0.15** | 3-hop ancestor & descendant predicate DAG, Class I/II recall-to-enforcement bridge & canonical 10-digit FEI dossier |

### Free Key Introspection & Push Webhooks

- **`GET /v1/keys/me` (Free):** Inspect your Bearer key's remaining balance, expiry, active watches, and 24h usage before running deep queries.
- **`POST /v1/watches`, `GET /v1/watches`, `DELETE /v1/watches/{id}`, `POST /v1/watches/{id}/test`:** Register signed HTTPS webhooks (`X-MedShred-Signature`) for new clearances, recall expansions, or QMSR Warning Letters / Form 483s.

---

## Connect to Your Agent or IDE

### Option A: Remote Streamable HTTP MCP (Recommended)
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

### Option B: Local Stdio Proxy (Zero-Install via `npx`)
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

### Option C: Install as an Agent Skill
```bash
npx skills add Brandon-Born/medshred-mcp
```

---

## Inspect & Test Online on Glama

<a href="https://glama.ai/mcp/servers/Brandon-Born/medshred-mcp">
  <img width="380" height="200" src="https://glama.ai/mcp/servers/Brandon-Born/medshred-mcp/badges/score.svg" alt="FDAMatrix MedShred MCP server" />
</a>

- **Glama MCP Server:** https://glama.ai/mcp/servers/Brandon-Born/medshred-mcp
- **Glama Remote MCP Connector (`com.fdamatrix/medshred`):** https://glama.ai/mcp/connectors/com.fdamatrix/medshred

---

## Payment Rails

- **Free Trial:** `POST https://api.fdamatrix.com/v1/keys/trial` ($0.25 USD, 1 per IP / 30 days)
- **Stripe Prepaid Keys ($10–$1,000):** `POST https://api.fdamatrix.com/v1/keys/checkout` or https://api.fdamatrix.com/developers
- **x402 v2 (Autonomous Base Mainnet USDC, `eip155:8453`):** Call any paid endpoint without auth to receive HTTP `402` + `PAYMENT-REQUIRED` and retry with `PAYMENT-SIGNATURE`.

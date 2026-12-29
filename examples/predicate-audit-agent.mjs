#!/usr/bin/env node
/**
 * Zero-dependency FDA 510(k) Predicate & Recall-Taint Audit Agent
 * Uses FDAMatrix MedShred (https://api.fdamatrix.com).
 *
 * Usage:
 *   node examples/predicate-audit-agent.mjs [PRODUCT_CODES] [SUBMISSION_ID]
 *
 * Example:
 *   node examples/predicate-audit-agent.mjs QIH,QAS K262765
 */

const BASE_URL = (process.env.MEDSHRED_API_URL ?? 'https://api.fdamatrix.com').replace(/\/$/, '');
const PRODUCT_CODES = process.argv[2] ?? 'QIH,QAS';
const TARGET_SUBMISSION = process.argv[3] ?? 'K262765';
const RECALL_DEMO_ID = 'K200621';

async function getApiKey() {
  if (process.env.MEDSHRED_API_KEY?.trim()) {
    return process.env.MEDSHRED_API_KEY.trim();
  }
  console.log('No MEDSHRED_API_KEY set — claiming instant free $0.25 trial key...');
  const res = await fetch(`${BASE_URL}/v1/keys/trial`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ agent_name: 'predicate-audit-agent-example' }),
  });
  if (!res.ok) {
    throw new Error(`Trial key request failed (${res.status}): ${await res.text()}`);
  }
  const data = await res.json();
  console.log(`Claimed trial key ${data.key_prefix}... ($${data.credit_usd} USD, expires ${data.expires_at})\n`);
  return data.api_key;
}

async function apiGet(path, apiKey) {
  const res = await fetch(`${BASE_URL}${path}`, {
    headers: {
      accept: 'application/json',
      authorization: `Bearer ${apiKey}`,
    },
  });
  if (!res.ok) {
    throw new Error(`GET ${path} failed (${res.status}): ${await res.text()}`);
  }
  return {
    body: await res.json(),
    remainingUsd: res.headers.get('x-credits-remaining-usd'),
  };
}

async function main() {
  const apiKey = await getApiKey();

  // 1. Cheap triage scan ($0.005)
  console.log(`=== 1. Triage AI/ML Clearances (${PRODUCT_CODES}) ===`);
  const triage = await apiGet(
    `/v1/triage?product_code=${encodeURIComponent(PRODUCT_CODES)}&is_ai_ml=true&has_shred=true&limit=5`,
    apiKey,
  );
  for (const item of triage.body.data.items) {
    console.log(
      `- ${item.submission_id} | ${item.product_code} | ${item.decision_date} | PCCP=${item.has_pccp} | CleanPredicate=${item.clean_predicate} | ${item.applicant} — ${item.device_name}`,
    );
  }
  console.log(`Credits remaining: $${triage.remainingUsd ?? 'n/a'}\n`);

  // 2. Deep 510(k) PDF Shred ($0.15)
  console.log(`=== 2. Pre-Shredded 510(k) Matrix (${TARGET_SUBMISSION}) ===`);
  const shred = await apiGet(`/v1/shred/${encodeURIComponent(TARGET_SUBMISSION)}`, apiKey);
  const s = shred.body.data;
  console.log(`Device: ${s.device_name} (${s.applicant})`);
  console.log(`Primary Predicates: ${(s.primary_predicates ?? []).join(', ') || 'none'}`);
  console.log(`Reference Devices:  ${(s.reference_devices ?? []).join(', ') || 'none'}`);
  console.log(`Has PCCP:           ${s.has_pccp}`);
  console.log(`Extraction Method:  ${s.extraction_method}`);
  console.log(`Credits remaining:  $${shred.remainingUsd ?? 'n/a'}\n`);

  // 3. 3-Hop Predicate Lineage + 10-Digit FEI + Recall Bridge ($0.15)
  // Note: If running on a fresh $0.25 trial key, step 3 requires $0.15 (total $0.305);
  // skip gracefully on HTTP 402 so trial users still see a clean end-to-end run.
  console.log(`=== 3. 3-Hop Lineage & Recall-Taint Check (${TARGET_SUBMISSION} / ${RECALL_DEMO_ID}) ===`);
  for (const id of [TARGET_SUBMISSION, RECALL_DEMO_ID]) {
    try {
      const lin = await apiGet(`/v1/lineage/${encodeURIComponent(id)}`, apiKey);
      const d = lin.body.data;
      console.log(
        `- ${id}: ancestors=${d.ancestors?.length ?? 0}, descendants=${d.descendants?.length ?? 0}, recalls=${d.recalls?.length ?? 0}, fei=${d.facility?.fei_number ?? 'n/a'}`,
      );
    } catch (err) {
      console.log(`- ${id}: ${err.message.includes('402') ? 'HTTP 402 (top up credits or pay via x402 USDC to run additional $0.15 deep calls)' : err.message}`);
      break;
    }
  }
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});

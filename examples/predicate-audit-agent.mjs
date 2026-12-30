#!/usr/bin/env node
/**
 * Zero-dependency FDA 510(k) Predicate & Recall-Taint Audit Agent
 * Uses FDAMatrix MedShred (https://api.fdamatrix.com).
 *
 * Free $0.25 trial runs ($0.155 total, leaving $0.095 remaining):
 *   # Mode A ($0.155): Triage AI/ML clearances ($0.005) + 510(k) PDF shred ($0.15)
 *   node examples/predicate-audit-agent.mjs --mode=shred QIH,QAS K262765
 *
 *   # Mode B ($0.155): Triage AI/ML clearances ($0.005) + 3-hop lineage & Class II recall bridge ($0.15)
 *   node examples/predicate-audit-agent.mjs --mode=lineage QIH,QAS K200621
 *
 * Funded key ($0.455 total for triage + shred + both lineage targets):
 *   MEDSHRED_API_KEY=ms_live_... node examples/predicate-audit-agent.mjs --mode=all QIH,QAS K262765
 */

import { pathToFileURL } from 'node:url';

export const DEFAULT_PRODUCT_CODES = 'QIH,QAS';
export const DEFAULT_SHRED_SUBMISSION = 'K262765';
export const RECALL_DEMO_ID = 'K200621';

const VALID_MODES = new Set(['shred', 'lineage', 'all']);

export function parseCliArgs(argv = process.argv.slice(2), env = process.env) {
  let mode = (env.MEDSHRED_DEMO_MODE ?? '').trim().toLowerCase() || '';
  const positional = [];

  for (let i = 0; i < argv.length; i += 1) {
    const arg = argv[i];
    if (arg === '--shred') {
      mode = 'shred';
    } else if (arg === '--lineage') {
      mode = 'lineage';
    } else if (arg === '--all') {
      mode = 'all';
    } else if (arg.startsWith('--mode=')) {
      mode = arg.slice('--mode='.length).trim().toLowerCase();
    } else if (arg === '--mode' && argv[i + 1]) {
      mode = argv[i + 1].trim().toLowerCase();
      i += 1;
    } else {
      positional.push(arg);
    }
  }

  if (!mode) {
    mode = 'shred';
  }
  if (!VALID_MODES.has(mode)) {
    throw new Error(`Invalid --mode "${mode}". Expected one of: shred, lineage, all.`);
  }

  const productCodes = positional[0] ?? DEFAULT_PRODUCT_CODES;
  const targetSubmission = (
    positional[1] ?? (mode === 'lineage' ? RECALL_DEMO_ID : DEFAULT_SHRED_SUBMISSION)
  )
    .trim()
    .toUpperCase();

  return { mode, productCodes, targetSubmission };
}

export function describeTriageRecallCoverage(signals) {
  const direct = Number(signals?.direct_recall_count ?? 0);
  const inherited = Boolean(signals?.inherited_recall_flag);
  const hasLineage = Boolean(signals?.has_lineage);

  if (direct > 0 || inherited) {
    return `recall_links_indexed(direct=${direct}, inherited=${inherited})`;
  }
  if (!hasLineage) {
    return 'missing_lineage_coverage(direct_bulk_scan=0, 3hop_lineage=unindexed)';
  }
  return 'no_indexed_recall_links(direct=0, inherited=false, 3hop_lineage=indexed)';
}

export function formatTriageItem(item) {
  const id = item.id ?? 'unknown';
  const pccp = Boolean(item.signals?.has_pccp);
  const recallStatus = describeTriageRecallCoverage(item.signals);
  return `- ${id} | ${item.product_code} | ${item.decision_date ?? 'n/a'} | PCCP=${pccp} | RecallStatus=${recallStatus} | ${item.applicant} — ${item.device_name}`;
}

function formatCitationList(citations) {
  return (citations ?? []).map((c) => {
    const pages = Array.isArray(c.citation_pages) && c.citation_pages.length > 0
      ? ` [p.${c.citation_pages.join(',')}]`
      : '';
    return `${c.submission_number}${pages}`;
  });
}

export function formatShredSummary(shredData) {
  if (!shredData) {
    return [
      'Coverage:           missing_shred_coverage (HTTP 404 — submission not yet shredded in submission_shreds)',
    ];
  }

  const lines = [
    `Submission:         ${shredData.submission_number}`,
    `Device:             ${shredData.device_name ?? 'Unknown'} (${shredData.applicant ?? 'Unknown'})`,
    `Product / Decision: ${shredData.product_code ?? 'n/a'} | ${shredData.decision_date ?? 'n/a'}`,
  ];

  if (!shredData.pdf_available) {
    lines.push(
      'PDF Coverage:       missing_cdrh_summary_pdf (CDRH Summary PDF not yet posted or Statement-only 510(k); predicate extraction unavailable)',
    );
  } else {
    const primary = formatCitationList(shredData.primary_predicates);
    const refs = formatCitationList(shredData.reference_devices);
    lines.push(
      `PDF Coverage:       available (${shredData.page_count ?? 0} pages, OCR pages: ${JSON.stringify(shredData.ocr_pages ?? [])})`,
    );
    lines.push(
      `Primary Predicates: ${primary.length > 0 ? primary.join(', ') : 'none cited in indexed PDF'}`,
    );
    lines.push(
      `Reference Devices:  ${refs.length > 0 ? refs.join(', ') : 'none cited in indexed PDF'}`,
    );
  }

  const ai = shredData.ai_pccp_profile ?? {};
  const modalities = Array.isArray(ai.input_modalities) && ai.input_modalities.length > 0
    ? ` (${ai.input_modalities.join(', ')})`
    : '';
  lines.push(`AI/ML & PCCP:       is_ai_ml=${Boolean(ai.is_ai_ml)}, has_pccp=${Boolean(ai.has_pccp)}${modalities}`);

  const prov = shredData.provenance ?? {};
  const modelSuffix = prov.extraction_model ? ` (${prov.extraction_model})` : '';
  lines.push(`Extraction Mode:    ${prov.extraction_mode ?? 'n/a'}${modelSuffix}`);

  return lines;
}

export function formatLineageSummary(id, lineageData) {
  if (!lineageData) {
    return [
      `- ${id}: missing_lineage_coverage (HTTP 404 — submission lineage graph not yet indexed; recall links not evaluated)`,
    ];
  }

  const nodes = Array.isArray(lineageData.nodes) ? lineageData.nodes : [];
  const edges = Array.isArray(lineageData.edges) ? lineageData.edges : [];
  const descendants = Array.isArray(lineageData.descendant_submissions)
    ? lineageData.descendant_submissions
    : [];
  const facilities = Array.isArray(lineageData.facilities) ? lineageData.facilities : [];
  const inspections = Array.isArray(lineageData.facility_inspections)
    ? lineageData.facility_inspections
    : [];

  const rootNode = nodes.find(
    (n) => n.submission_number === lineageData.root_submission || n.hop === 0,
  );
  const ancestorNodes = nodes.filter((n) => Number(n.hop) > 0);
  const directRecalls = Array.isArray(rootNode?.recalls) ? rootNode.recalls : [];
  const ancestorRecalls = ancestorNodes.flatMap((n) =>
    (Array.isArray(n.recalls) ? n.recalls : []).map((r) => ({
      ...r,
      node_submission: n.submission_number,
      hop: n.hop,
    })),
  );
  const totalRecalls = directRecalls.length + ancestorRecalls.length;
  const uncoveredPdfNodes = nodes
    .filter((n) => n.pdf_available === false)
    .map((n) => n.submission_number);

  let recallStatus;
  if (nodes.length === 0) {
    recallStatus = 'missing_node_coverage (0 indexed nodes in lineage response; recall links not evaluated)';
  } else if (totalRecalls > 0 || lineageData.inherited_recall_flag) {
    recallStatus = `recall_links_indexed (direct=${directRecalls.length}, ancestor=${ancestorRecalls.length}, inherited_flag=${Boolean(lineageData.inherited_recall_flag)})`;
  } else if (uncoveredPdfNodes.length > 0) {
    recallStatus = `no_indexed_recall_links_on_covered_nodes (0 recalls across ${nodes.length} indexed node(s); missing CDRH PDF on [${uncoveredPdfNodes.join(', ')}] limits deeper upstream predicate hops)`;
  } else {
    recallStatus = `no_indexed_recall_links (0 recalls across all ${nodes.length} PDF-verified DAG node(s))`;
  }

  const feiSummary =
    facilities.length === 0
      ? 'missing_registrationlisting_match (no active openFDA registrationlisting K-number link)'
      : facilities
          .map(
            (f) =>
              `${f.fei_number}${f.reg_differs_from_fei && f.registration_number ? `(reg:${f.registration_number})` : ''}`,
          )
          .join(', ');

  const lines = [
    `- ${lineageData.root_submission ?? id}: nodes=${nodes.length}, ancestors=${ancestorNodes.length}, edges=${edges.length}, descendants=${descendants.length}`,
    `  Recall Status:    ${recallStatus}`,
    `  FEI Coverage:     ${feiSummary} | qmsr_inspections=${inspections.length}`,
  ];

  for (const r of directRecalls) {
    const bridgeNote =
      r.openfda_k_populated_on_enforcement === false
        ? 'recovered via recall->enforcement bridge (blank openfda)'
        : 'openfda populated';
    lines.push(
      `  Direct Recall:    ${r.classification} | ${r.product_res_number ?? r.res_event_number ?? 'n/a'} | ${r.recalling_firm ?? 'Unknown'} | ${bridgeNote}`,
    );
  }
  for (const r of ancestorRecalls) {
    const bridgeNote =
      r.openfda_k_populated_on_enforcement === false
        ? 'recovered via recall->enforcement bridge (blank openfda)'
        : 'openfda populated';
    lines.push(
      `  Ancestor Recall:  hop ${r.hop} ${r.node_submission} | ${r.classification} | ${r.product_res_number ?? r.res_event_number ?? 'n/a'} | ${r.recalling_firm ?? 'Unknown'} | ${bridgeNote}`,
    );
  }
  if (Array.isArray(lineageData.recall_taint_paths) && lineageData.recall_taint_paths.length > 0) {
    lines.push(
      `  Taint Paths:      ${lineageData.recall_taint_paths.map((p) => p.join(' -> ')).join(' ; ')}`,
    );
  }

  return lines;
}

async function getApiKey(baseUrl, envKey, log) {
  if (envKey?.trim()) {
    return envKey.trim();
  }
  log('No MEDSHRED_API_KEY set — claiming instant free $0.25 trial key...');
  const res = await fetch(`${baseUrl}/v1/keys/trial`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ agent_name: 'predicate-audit-agent-example' }),
  });
  if (!res.ok) {
    throw new Error(`Trial key request failed (${res.status}): ${await res.text()}`);
  }
  const data = await res.json();
  log(`Claimed trial key ${data.key_prefix}... ($${data.credit_usd} USD, expires ${data.expires_at})\n`);
  return data.api_key;
}

async function apiGet(baseUrl, path, apiKey, { allow404 = false } = {}) {
  const res = await fetch(`${baseUrl}${path}`, {
    headers: {
      accept: 'application/json',
      authorization: `Bearer ${apiKey}`,
    },
  });
  const remainingUsd = res.headers.get('x-credits-remaining-usd');
  if (allow404 && res.status === 404) {
    return { status: 404, ok: false, body: null, remainingUsd };
  }
  if (!res.ok) {
    const err = new Error(`GET ${path} failed (${res.status}): ${await res.text()}`);
    err.status = res.status;
    throw err;
  }
  return {
    status: res.status,
    ok: true,
    body: await res.json(),
    remainingUsd,
  };
}

export async function runDemo({
  baseUrl = (process.env.MEDSHRED_API_URL ?? 'https://api.fdamatrix.com').replace(/\/$/, ''),
  apiKey: providedApiKey = process.env.MEDSHRED_API_KEY,
  mode,
  productCodes,
  targetSubmission,
  log = console.log,
}) {
  const apiKey = await getApiKey(baseUrl, providedApiKey, log);

  if (mode === 'all') {
    const lineageTargets = targetSubmission === RECALL_DEMO_ID
      ? [RECALL_DEMO_ID]
      : [RECALL_DEMO_ID, targetSubmission];
    const estimatedMicros = 5_000 + 150_000 + lineageTargets.length * 150_000;
    try {
      const me = await apiGet(baseUrl, '/v1/keys/me', apiKey);
      const balanceMicros = Number(me.body?.credit_balance_micros ?? 0);
      if (balanceMicros > 0 && balanceMicros < estimatedMicros) {
        log(
          `Note: --mode=all requires $${(estimatedMicros / 1_000_000).toFixed(3)} USD, but this key has $${(balanceMicros / 1_000_000).toFixed(3)} USD remaining. Use --mode=shred or --mode=lineage ($0.155 total) on a $0.25 trial key.\n`,
        );
      }
    } catch {
      // Optional free balance check; continue even if /v1/keys/me is unavailable.
    }
  }

  // 1. Cheap triage scan ($0.005)
  log(`=== 1. Triage AI/ML Clearances (${productCodes}) [$0.005] ===`);
  const triage = await apiGet(
    baseUrl,
    `/v1/triage?product_code=${encodeURIComponent(productCodes)}&is_ai_ml=true&has_shred=true&limit=5`,
    apiKey,
  );
  for (const item of triage.body.data.items ?? []) {
    log(formatTriageItem(item));
  }
  log(`Credits remaining: $${triage.remainingUsd ?? 'n/a'}\n`);

  if (mode === 'shred' || mode === 'all') {
    // 2. Deep 510(k) PDF Shred ($0.15) -> $0.155 total with triage
    log(`=== 2. Pre-Shredded 510(k) Matrix (${targetSubmission}) [$0.15] ===`);
    const shred = await apiGet(
      baseUrl,
      `/v1/shred/${encodeURIComponent(targetSubmission)}`,
      apiKey,
      { allow404: true },
    );
    for (const line of formatShredSummary(shred.status === 404 ? null : shred.body.data)) {
      log(line);
    }
    log(`Credits remaining:  $${shred.remainingUsd ?? 'n/a'}\n`);

    if (mode === 'shred') {
      log(
        `Demo complete ($0.155 total — fits inside the free $0.25 trial key with ~$0.095 left for /v1/diff?submission_id=${RECALL_DEMO_ID} [$0.02] or 19 more /v1/triage calls).`,
      );
      log(
        `To run the $0.155 historical lineage & Class II recall-bridge path instead: node examples/predicate-audit-agent.mjs --mode=lineage ${productCodes} ${RECALL_DEMO_ID}`,
      );
      return;
    }
  }

  // 3. 3-Hop Predicate Lineage + 10-Digit FEI + Recall Bridge ($0.15 each)
  const lineageIds =
    mode === 'lineage'
      ? [targetSubmission]
      : targetSubmission === RECALL_DEMO_ID
        ? [RECALL_DEMO_ID]
        : [RECALL_DEMO_ID, targetSubmission];

  const stepLabel = mode === 'lineage' ? '2' : '3';
  log(
    `=== ${stepLabel}. 3-Hop Lineage & Recall-Taint Check (${lineageIds.join(', ')}) [$0.15/call] ===`,
  );
  for (const id of lineageIds) {
    try {
      const lin = await apiGet(
        baseUrl,
        `/v1/lineage/${encodeURIComponent(id)}`,
        apiKey,
        { allow404: true },
      );
      for (const line of formatLineageSummary(id, lin.status === 404 ? null : lin.body.data)) {
        log(line);
      }
      log(`  Credits remaining: $${lin.remainingUsd ?? 'n/a'}`);
    } catch (err) {
      if (err.status === 402 || String(err.message).includes('(402)')) {
        log(
          `- ${id}: HTTP 402 (insufficient credits — top up at ${baseUrl}/developers or pay per call via x402 Base Mainnet USDC)`,
        );
        break;
      }
      throw err;
    }
  }

  if (mode === 'lineage') {
    log(
      `\nDemo complete ($0.155 total — fits inside the free $0.25 trial key). To run the $0.155 510(k) PDF shred path instead: node examples/predicate-audit-agent.mjs --mode=shred ${productCodes} ${DEFAULT_SHRED_SUBMISSION}`,
    );
  }
}

async function main() {
  const opts = parseCliArgs(process.argv.slice(2), process.env);
  await runDemo(opts);
}

const isDirectExecution =
  typeof process.argv[1] === 'string' &&
  import.meta.url === pathToFileURL(process.argv[1]).href;

if (isDirectExecution) {
  main().catch((err) => {
    console.error(err);
    process.exit(1);
  });
}

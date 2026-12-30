import test from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import {
  formatShredSummary,
  parseCliArgs,
  runDemo,
} from '../examples/predicate-audit-agent.mjs';

const PRICES_MICROS = {
  triage: 5_000,
  shred: 150_000,
  lineage: 150_000,
};

function startMockMedShredServer() {
  const keys = new Map();
  let nextKeyNum = 1;
  const requests = [];

  const triagePayload = {
    meta: {
      schema_version: '2026-12-01',
      regulatory_standard: 'FDA-21CFR807-QMSR-ISO13485',
      endpoint: 'triage',
      price_usd: 0.005,
      payment_rail: 'prepaid_key',
      receipt_id: 'prepaid_triage_1',
      data_freshness_at: '2026-12-29T03:00:00.000Z',
      worker_stale: false,
    },
    data: {
      items: [
        {
          id: 'K262765',
          pathway: '510k',
          device_name: 'a2z-Omni-Triage',
          applicant: 'A2z Radiology Ai, Inc.',
          product_code: 'QAS',
          decision_date: '2026-11-12',
          review_days: 100,
          statement_or_summary: 'Summary',
          summary_one_liner: 'Abdominopelvic CT triage with cleared PCCP.',
          signals: {
            is_ai_ml: true,
            has_pccp: true,
            pdf_available: true,
            has_shred: true,
            has_lineage: true,
            primary_predicate_count: 1,
            reference_device_count: 0,
            direct_recall_count: 0,
            inherited_recall_flag: false,
          },
        },
        {
          id: 'K269999',
          pathway: '510k',
          device_name: 'Unindexed AI Triage',
          applicant: 'Pending Labs, Inc.',
          product_code: 'QIH',
          decision_date: '2026-12-15',
          review_days: 90,
          statement_or_summary: 'Summary',
          summary_one_liner: 'Backfilled AI/ML clearance pending PDF shred and lineage.',
          signals: {
            is_ai_ml: true,
            has_pccp: false,
            pdf_available: false,
            has_shred: false,
            has_lineage: false,
            primary_predicate_count: 0,
            reference_device_count: 0,
            direct_recall_count: 0,
            inherited_recall_flag: false,
          },
        },
      ],
      next_cursor: null,
      total_estimate: 2,
    },
  };

  const shredById = {
    K262765: {
      submission_number: 'K262765',
      device_name: 'a2z-Omni-Triage',
      applicant: 'A2z Radiology Ai, Inc.',
      product_code: 'QAS',
      decision_date: '2026-11-12',
      date_received: '2026-08-04',
      review_days: 100,
      statement_or_summary: 'Summary',
      pdf_url: 'https://www.accessdata.fda.gov/cdrh_docs/pdf26/K262765.pdf',
      pdf_available: true,
      pdf_sha256: '067c1361',
      page_count: 13,
      ocr_pages: [4],
      portfolio_unpacked: false,
      primary_predicates: [
        {
          submission_number: 'K252366',
          device_name: 'Not specified in excerpt',
          manufacturer: 'Not specified in excerpt',
          product_code: 'QAS',
          role: 'primary_predicate',
          citation_pages: [6, 7, 8, 9, 13],
        },
      ],
      reference_devices: [],
      indications_for_use: {
        summary: 'Abdominopelvic CT image triage.',
        patient_population: 'Adults aged 22 and older',
        anatomical_site: 'Abdominopelvic',
        intended_user: 'Medical specialists',
        prescription_use: true,
      },
      testing_matrix: {
        software_doc_level: null,
        clinical_study_included: false,
        clinical_sample_size: null,
        headline_performance: null,
        cybersecurity_documented: false,
        biocompatibility_documented: false,
        electrical_emc_documented: false,
      },
      consensus_standards: ['ISO 13485'],
      ai_pccp_profile: {
        is_ai_ml: true,
        has_pccp: true,
        algorithm_change_protocol_summary: null,
        input_modalities: ['CT'],
      },
      provenance: {
        extraction_mode: 'local_llm',
        extraction_model: 'gemma4:12b-it-qat',
        wall_time_seconds: 89.61,
        summary_authored_by_manufacturer: true,
        computed_at: '2026-12-29T03:01:38.995912+00:00',
      },
    },
  };

  const lineageById = {
    K200621: {
      lookup_mode: 'submission',
      root_submission: 'K200621',
      max_hops: 3,
      nodes: [
        {
          submission_number: 'K200621',
          hop: 0,
          device_name: 'Caption Interpretation Automated Ejection Fraction Software',
          applicant: 'Caption Health',
          product_code: 'QIH',
          decision_date: '2020-05-15',
          pdf_available: true,
          recalls: [
            {
              product_res_number: 'Z-2111-2021',
              res_event_number: '88101',
              classification: 'Class II',
              status: 'Terminated',
              recalling_firm: 'Caption Health',
              firm_fei_number: '3016665037',
              root_cause_description: 'Software design',
              reason_for_recall: 'Unintended video frames included in AutoEF estimates.',
              initiation_date: '2021-05-19',
              openfda_k_populated_on_enforcement: false,
            },
          ],
          facilities: [],
        },
        {
          submission_number: 'DEN190040',
          hop: 1,
          device_name: 'Caption Guidance',
          applicant: 'Caption Health',
          product_code: 'QIH',
          decision_date: '2020-02-07',
          pdf_available: true,
          recalls: [],
          facilities: [],
        },
      ],
      edges: [
        {
          child_submission: 'K200621',
          parent_submission: 'DEN190040',
          role: 'primary_predicate',
        },
      ],
      descendant_submissions: [],
      inherited_recall_flag: true,
      recall_taint_paths: [['K200621']],
      facilities: [],
      facility_inspections: [],
    },
    K262765: {
      lookup_mode: 'submission',
      root_submission: 'K262765',
      max_hops: 3,
      nodes: [
        {
          submission_number: 'K262765',
          hop: 0,
          device_name: 'a2z-Omni-Triage',
          applicant: 'A2z Radiology Ai, Inc.',
          product_code: 'QAS',
          decision_date: '2026-11-12',
          pdf_available: true,
          recalls: [],
          facilities: [],
        },
        {
          submission_number: 'K252366',
          hop: 1,
          device_name: 'a2z-Unified-Triage',
          applicant: 'A2z Radiology Ai, Inc.',
          product_code: 'QAS',
          decision_date: '2025-11-24',
          pdf_available: true,
          recalls: [],
          facilities: [],
        },
        {
          submission_number: 'K223240',
          hop: 2,
          device_name: 'Annalise Enterprise CTB Triage Trauma',
          applicant: 'Annalise-Ai Pty , Ltd.',
          product_code: 'QAS',
          decision_date: '2023-04-03',
          pdf_available: true,
          recalls: [],
          facilities: [],
        },
        {
          submission_number: 'K211179',
          hop: 3,
          device_name: 'InferRead CT Stroke.AI',
          applicant: 'Infervision Medical Technology Co., Ltd.',
          product_code: 'QAS',
          decision_date: '2021-08-12',
          pdf_available: false,
          recalls: [],
          facilities: [],
        },
      ],
      edges: [
        { child_submission: 'K262765', parent_submission: 'K252366', role: 'primary_predicate' },
        { child_submission: 'K252366', parent_submission: 'K223240', role: 'primary_predicate' },
        { child_submission: 'K223240', parent_submission: 'K211179', role: 'primary_predicate' },
      ],
      descendant_submissions: [],
      inherited_recall_flag: false,
      recall_taint_paths: [],
      facilities: [],
      facility_inspections: [],
    },
  };

  function sendJson(res, status, payload, extraHeaders = {}) {
    res.writeHead(status, { 'content-type': 'application/json', ...extraHeaders });
    res.end(JSON.stringify(payload));
  }

  function chargeKey(req, res, endpoint) {
    const auth = req.headers.authorization ?? '';
    const token = auth.replace(/^Bearer\s+/i, '').trim();
    const record = keys.get(token);
    if (!record) {
      sendJson(res, 402, { error: { code: 'payment_required', message: 'Invalid or missing key.' } });
      return null;
    }
    const price = PRICES_MICROS[endpoint];
    if (record.balanceMicros < price) {
      sendJson(res, 402, {
        error: {
          code: 'payment_required',
          message: `Insufficient balance (${record.balanceMicros} < ${price}).`,
        },
      });
      return null;
    }
    record.balanceMicros -= price;
    return (record.balanceMicros / 1_000_000).toFixed(6);
  }

  const server = http.createServer((req, res) => {
    const url = new URL(req.url, 'http://127.0.0.1');
    requests.push({ method: req.method, path: url.pathname });

    if (req.method === 'POST' && url.pathname === '/v1/keys/trial') {
      const apiKey = `ms_live_trial_${nextKeyNum++}`;
      keys.set(apiKey, { balanceMicros: 250_000 });
      sendJson(res, 200, {
        api_key_id: `trial-${nextKeyNum}`,
        api_key: apiKey,
        key_prefix: apiKey.slice(0, 14),
        credit_micros: 250_000,
        credit_usd: '0.25',
        rate_limit_rpm: 30,
        expires_at: '2027-01-06T00:00:00.000Z',
      });
      return;
    }

    if (req.method === 'GET' && url.pathname === '/v1/keys/me') {
      const token = (req.headers.authorization ?? '').replace(/^Bearer\s+/i, '').trim();
      const record = keys.get(token);
      if (!record) {
        sendJson(res, 401, { error: { code: 'unauthorized', message: 'Unknown key' } });
        return;
      }
      sendJson(res, 200, { credit_balance_micros: record.balanceMicros });
      return;
    }

    if (req.method === 'GET' && url.pathname === '/v1/triage') {
      const rem = chargeKey(req, res, 'triage');
      if (rem === null) return;
      sendJson(res, 200, triagePayload, { 'x-credits-remaining-usd': rem });
      return;
    }

    if (req.method === 'GET' && url.pathname.startsWith('/v1/shred/')) {
      const id = decodeURIComponent(url.pathname.slice('/v1/shred/'.length)).toUpperCase();
      const rem = chargeKey(req, res, 'shred');
      if (rem === null) return;
      const data = shredById[id];
      if (!data) {
        sendJson(res, 404, { error: { code: 'not_found', message: `No shred found for ${id}.` } }, { 'x-credits-remaining-usd': rem });
        return;
      }
      sendJson(res, 200, { meta: { endpoint: 'shred' }, data }, { 'x-credits-remaining-usd': rem });
      return;
    }

    if (req.method === 'GET' && url.pathname.startsWith('/v1/lineage/')) {
      const id = decodeURIComponent(url.pathname.slice('/v1/lineage/'.length)).toUpperCase();
      const rem = chargeKey(req, res, 'lineage');
      if (rem === null) return;
      const data = lineageById[id];
      if (!data) {
        sendJson(res, 404, { error: { code: 'not_found', message: `No lineage or FEI found for ${id}.` } }, { 'x-credits-remaining-usd': rem });
        return;
      }
      sendJson(res, 200, { meta: { endpoint: 'lineage' }, data }, { 'x-credits-remaining-usd': rem });
      return;
    }

    sendJson(res, 404, { error: { code: 'not_found', message: 'Route not found' } });
  });

  return new Promise((resolve) => {
    server.listen(0, '127.0.0.1', () => {
      const addr = server.address();
      resolve({
        baseUrl: `http://127.0.0.1:${addr.port}`,
        requests,
        close: () => new Promise((done) => server.close(done)),
      });
    });
  });
}

test('parseCliArgs defaults to $0.155 shred mode and defaults lineage mode to K200621', () => {
  assert.deepEqual(parseCliArgs([], {}), {
    mode: 'shred',
    productCodes: 'QIH,QAS',
    targetSubmission: 'K262765',
  });
  assert.deepEqual(parseCliArgs(['--mode=lineage'], {}), {
    mode: 'lineage',
    productCodes: 'QIH,QAS',
    targetSubmission: 'K200621',
  });
  assert.deepEqual(parseCliArgs(['--lineage', 'QAS', 'k262765'], {}), {
    mode: 'lineage',
    productCodes: 'QAS',
    targetSubmission: 'K262765',
  });
});

test('offline rehearsal: --mode=shred spends $0.155 on $0.25 trial, maps real fields, and distinguishes triage coverage', async () => {
  const srv = await startMockMedShredServer();
  const lines = [];
  try {
    await runDemo({
      baseUrl: srv.baseUrl,
      apiKey: '',
      mode: 'shred',
      productCodes: 'QIH,QAS',
      targetSubmission: 'K262765',
      log: (line) => lines.push(String(line)),
    });
  } finally {
    await srv.close();
  }

  const out = lines.join('\n');
  assert.doesNotMatch(out, /\bundefined\b/);
  assert.doesNotMatch(out, /\[object Object\]/);
  assert.doesNotMatch(out, /HTTP 402/);

  // Triage fields + coverage distinction
  assert.match(out, /- K262765 \| QAS \| 2026-11-12 \| PCCP=true \| RecallStatus=no_indexed_recall_links/);
  assert.match(out, /- K269999 \| QIH \| 2026-12-15 \| PCCP=false \| RecallStatus=missing_lineage_coverage/);

  // Shred fields + $0.155 total spend ($0.095000 remaining from $0.25)
  assert.match(out, /Primary Predicates: K252366 \[p\.6,7,8,9,13\]/);
  assert.match(out, /AI\/ML & PCCP:\s+is_ai_ml=true, has_pccp=true \(CT\)/);
  assert.match(out, /Extraction Mode:\s+local_llm \(gemma4:12b-it-qat\)/);
  assert.match(out, /Credits remaining:\s+\$0\.095000/);

  assert.deepEqual(
    srv.requests.map((r) => `${r.method} ${r.path}`),
    ['POST /v1/keys/trial', 'GET /v1/triage', 'GET /v1/shred/K262765'],
  );
});

test('offline rehearsal: --mode=lineage spends $0.155 on $0.25 trial and surfaces K200621 Class II recall bridge', async () => {
  const srv = await startMockMedShredServer();
  const lines = [];
  try {
    await runDemo({
      baseUrl: srv.baseUrl,
      apiKey: '',
      mode: 'lineage',
      productCodes: 'QIH,QAS',
      targetSubmission: 'K200621',
      log: (line) => lines.push(String(line)),
    });
  } finally {
    await srv.close();
  }

  const out = lines.join('\n');
  assert.doesNotMatch(out, /\bundefined\b/);
  assert.doesNotMatch(out, /HTTP 402/);
  assert.doesNotMatch(out, /recalls=0/);

  assert.match(out, /- K200621: nodes=2, ancestors=1, edges=1, descendants=0/);
  assert.match(out, /Recall Status:\s+recall_links_indexed \(direct=1, ancestor=0, inherited_flag=true\)/);
  assert.match(out, /Direct Recall:\s+Class II \| Z-2111-2021 \| Caption Health \| recovered via recall->enforcement bridge \(blank openfda\)/);
  assert.match(out, /Credits remaining: \$0\.095000/);

  assert.deepEqual(
    srv.requests.map((r) => `${r.method} ${r.path}`),
    ['POST /v1/keys/trial', 'GET /v1/triage', 'GET /v1/lineage/K200621'],
  );
});

test('offline rehearsal: distinguishes partial PDF coverage and HTTP 404 missing coverage from zero recalls', async () => {
  const srv = await startMockMedShredServer();
  const k262765Lines = [];
  const k999999Lines = [];
  try {
    await runDemo({
      baseUrl: srv.baseUrl,
      apiKey: '',
      mode: 'lineage',
      productCodes: 'QIH,QAS',
      targetSubmission: 'K262765',
      log: (line) => k262765Lines.push(String(line)),
    });
    await runDemo({
      baseUrl: srv.baseUrl,
      apiKey: '',
      mode: 'lineage',
      productCodes: 'QIH,QAS',
      targetSubmission: 'K999999',
      log: (line) => k999999Lines.push(String(line)),
    });
  } finally {
    await srv.close();
  }

  const out262765 = k262765Lines.join('\n');
  assert.match(out262765, /- K262765: nodes=4, ancestors=3, edges=3, descendants=0/);
  assert.match(out262765, /no_indexed_recall_links_on_covered_nodes.*K211179/);
  assert.match(out262765, /missing_registrationlisting_match/);

  const out999999 = k999999Lines.join('\n');
  assert.match(out999999, /- K999999: missing_lineage_coverage \(HTTP 404/);
  assert.doesNotMatch(out999999, /0 recalls/);

  // Also verify shred formatting when CDRH Summary PDF is unavailable
  const missingPdfOut = formatShredSummary({
    submission_number: 'K269999',
    device_name: 'Pending Device',
    applicant: 'Pending Corp',
    product_code: 'QAS',
    decision_date: '2026-12-20',
    pdf_available: false,
    page_count: 0,
    ocr_pages: [],
    primary_predicates: [],
    reference_devices: [],
    ai_pccp_profile: { is_ai_ml: true, has_pccp: false, input_modalities: [] },
    provenance: { extraction_mode: 'local_rules', extraction_model: null },
  }).join('\n');
  assert.match(missingPdfOut, /missing_cdrh_summary_pdf/);
});

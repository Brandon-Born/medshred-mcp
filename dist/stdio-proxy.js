#!/usr/bin/env node

// ../medshred/mcp-server/src/stdio-proxy.ts
import { StdioServerTransport } from "@modelcontextprotocol/sdk/server/stdio.js";

// ../medshred/mcp-server/src/tools.ts
import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";

// ../medshred/shared-schema/dist/pricing.js
var ENDPOINT_IDS = ["triage", "diff", "shred", "lineage", "search"];
var PRICING_CATALOG = {
  triage: {
    id: "triage",
    method: "GET",
    path: "/v1/triage",
    mcpToolName: "medshred_triage_devices",
    priceUsd: 5e-3,
    priceUsdString: "$0.005",
    priceMicros: 5e3,
    summary: "Compact FDA 510(k)/De Novo/PMA triage scan filtered by product_code, AI/ML, PCCP, clean_predicate_only, applicant, or decision date."
  },
  diff: {
    id: "diff",
    method: "GET",
    path: "/v1/diff",
    mcpToolName: "medshred_diff_events",
    priceUsd: 0.02,
    priceUsdString: "$0.02",
    priceMicros: 2e4,
    summary: "Pre-computed FDA regulatory delta feed: new AI/ML clearances, PCCP precedents, linked Class I/II recalls, inherited recall taints, and FEI registration mismatches."
  },
  search: {
    id: "search",
    method: "POST",
    path: "/v1/search/semantic",
    mcpToolName: "medshred_search_semantic",
    priceUsd: 0.02,
    priceUsdString: "$0.02",
    priceMicros: 2e4,
    summary: "pgvector halfvec(1024) semantic search across shredded FDA 510(k) Summary PDFs, Form 483s, and Warning Letters with product_code/AI/PCCP pre-filters."
  },
  shred: {
    id: "shred",
    method: "GET",
    path: "/v1/shred/:id",
    mcpToolName: "medshred_shred_submission",
    priceUsd: 0.15,
    priceUsdString: "$0.15",
    priceMicros: 15e4,
    summary: "Pre-parsed FDA 510(k)/De Novo Summary PDF JSON: legal primary_predicates vs reference_devices, structured IFU, clinical/software testing matrix, consensus standards, and AI/PCCP profile."
  },
  lineage: {
    id: "lineage",
    method: "GET",
    path: "/v1/lineage/:id",
    mcpToolName: "medshred_trace_lineage_and_fei",
    priceUsd: 0.15,
    priceUsdString: "$0.15",
    priceMicros: 15e4,
    summary: "3-hop ancestor & descendant predicate DAG, recall-to-enforcement Class I/II taint bridge (recovering blank openfda.k_number records), and canonical 10-digit FEI facility dossier."
  }
};

// ../medshred/shared-schema/dist/contracts/envelope.js
import { z } from "zod";
var PaymentRailSchema = z.enum([
  "x402",
  "stripe_mpp",
  "prepaid_key",
  "bypass_dev"
]);
var ApiMetaSchema = z.object({
  schema_version: z.string(),
  regulatory_standard: z.string(),
  endpoint: z.enum(ENDPOINT_IDS),
  price_usd: z.number(),
  payment_rail: PaymentRailSchema,
  receipt_id: z.string(),
  data_freshness_at: z.string().nullable(),
  worker_stale: z.boolean()
});
var ApiErrorSchema = z.object({
  error: z.object({
    code: z.string(),
    message: z.string(),
    details: z.unknown().optional()
  })
});
function wrapResponseSchema(dataSchema) {
  return z.object({
    meta: ApiMetaSchema,
    data: dataSchema
  });
}

// ../medshred/shared-schema/dist/contracts/triage.js
import { z as z2 } from "zod";
var PathwaySchema = z2.enum(["510k", "denovo", "pma"]);
var TriageQuerySchema = z2.object({
  product_code: z2.union([z2.string(), z2.array(z2.string())]).optional().transform((v) => v === void 0 ? void 0 : (Array.isArray(v) ? v : v.split(",")).map((s) => s.trim().toUpperCase()).filter(Boolean)),
  pathway: PathwaySchema.optional(),
  applicant: z2.string().trim().max(120).optional(),
  is_ai_ml: z2.union([z2.boolean(), z2.enum(["true", "false"])]).optional().transform((v) => v === void 0 ? void 0 : v === true || v === "true"),
  has_pccp: z2.union([z2.boolean(), z2.enum(["true", "false"])]).optional().transform((v) => v === void 0 ? void 0 : v === true || v === "true"),
  clean_predicate_only: z2.union([z2.boolean(), z2.enum(["true", "false"])]).optional().transform((v) => v === void 0 ? void 0 : v === true || v === "true"),
  has_shred: z2.union([z2.boolean(), z2.enum(["true", "false"])]).optional().transform((v) => v === void 0 ? void 0 : v === true || v === "true"),
  decision_after: z2.string().optional(),
  decision_before: z2.string().optional(),
  limit: z2.coerce.number().int().min(1).max(100).default(25),
  cursor: z2.string().optional()
});
var TriageItemSchema = z2.object({
  id: z2.string(),
  pathway: PathwaySchema,
  device_name: z2.string(),
  applicant: z2.string(),
  product_code: z2.string(),
  decision_date: z2.string().nullable(),
  review_days: z2.number().int().nullable(),
  statement_or_summary: z2.string().nullable(),
  summary_one_liner: z2.string(),
  signals: z2.object({
    is_ai_ml: z2.boolean(),
    has_pccp: z2.boolean(),
    pdf_available: z2.boolean(),
    has_shred: z2.boolean(),
    has_lineage: z2.boolean(),
    primary_predicate_count: z2.number().int(),
    reference_device_count: z2.number().int(),
    direct_recall_count: z2.number().int(),
    inherited_recall_flag: z2.boolean()
  })
});
var TriageDataSchema = z2.object({
  items: z2.array(TriageItemSchema),
  next_cursor: z2.string().nullable(),
  total_estimate: z2.number().int()
});
var TriageResponseSchema = wrapResponseSchema(TriageDataSchema);

// ../medshred/shared-schema/dist/contracts/diff.js
import { z as z3 } from "zod";
var DiffEventTypeSchema = z3.enum([
  "new_clearance",
  "pccp_cleared",
  "recall_linked",
  "inherited_recall_detected",
  "fei_registration_mismatch",
  "warning_letter_issued",
  "form_483_posted"
]);
var DiffQuerySchema = z3.object({
  product_code: z3.string().trim().max(10).optional(),
  submission_id: z3.string().trim().max(24).optional(),
  fei_number: z3.string().trim().max(20).optional(),
  event_type: DiffEventTypeSchema.optional(),
  since: z3.string().optional(),
  limit: z3.coerce.number().int().min(1).max(100).default(25)
});
var RegulatoryEventItemSchema = z3.object({
  event_key: z3.string(),
  event_type: z3.string(),
  severity: z3.enum(["info", "medium", "high", "critical"]),
  submission_id: z3.string().nullable(),
  product_code: z3.string().nullable(),
  fei_number: z3.string().nullable(),
  applicant: z3.string().nullable(),
  event_date: z3.string(),
  headline: z3.string(),
  delta_payload: z3.record(z3.string(), z3.unknown())
});
var DiffEventsDataSchema = z3.object({
  events: z3.array(RegulatoryEventItemSchema),
  total_matching: z3.number().int()
});
var DiffEventsResponseSchema = wrapResponseSchema(DiffEventsDataSchema);

// ../medshred/shared-schema/dist/contracts/shred.js
import { z as z4 } from "zod";
var PredicateCitationSchema = z4.object({
  submission_number: z4.string(),
  device_name: z4.string().nullable().optional(),
  manufacturer: z4.string().nullable().optional(),
  product_code: z4.string().nullable().optional(),
  role: z4.enum(["primary_predicate", "reference_device"]),
  citation_pages: z4.array(z4.number().int()).default([])
});
var ShreddedSubmissionDataSchema = z4.object({
  submission_number: z4.string(),
  device_name: z4.string().nullable(),
  applicant: z4.string().nullable(),
  product_code: z4.string().nullable(),
  decision_date: z4.string().nullable(),
  date_received: z4.string().nullable(),
  review_days: z4.number().int().nullable(),
  statement_or_summary: z4.string().nullable(),
  pdf_url: z4.string().nullable(),
  pdf_available: z4.boolean(),
  pdf_sha256: z4.string().nullable(),
  page_count: z4.number().int(),
  ocr_pages: z4.array(z4.number().int()),
  portfolio_unpacked: z4.boolean(),
  primary_predicates: z4.array(PredicateCitationSchema),
  reference_devices: z4.array(PredicateCitationSchema),
  indications_for_use: z4.object({
    summary: z4.string().nullable(),
    patient_population: z4.string().nullable(),
    anatomical_site: z4.string().nullable(),
    intended_user: z4.string().nullable(),
    prescription_use: z4.boolean().nullable()
  }),
  testing_matrix: z4.object({
    software_doc_level: z4.string().nullable(),
    clinical_study_included: z4.boolean(),
    clinical_sample_size: z4.string().nullable(),
    headline_performance: z4.string().nullable(),
    cybersecurity_documented: z4.boolean(),
    biocompatibility_documented: z4.boolean(),
    electrical_emc_documented: z4.boolean()
  }),
  consensus_standards: z4.array(z4.string()),
  ai_pccp_profile: z4.object({
    is_ai_ml: z4.boolean(),
    has_pccp: z4.boolean(),
    algorithm_change_protocol_summary: z4.string().nullable(),
    input_modalities: z4.array(z4.string())
  }),
  provenance: z4.object({
    extraction_mode: z4.enum(["local_llm", "local_rules"]),
    extraction_model: z4.string().nullable(),
    wall_time_seconds: z4.number(),
    summary_authored_by_manufacturer: z4.boolean(),
    computed_at: z4.string()
  })
});
var ShreddedSubmissionResponseSchema = wrapResponseSchema(ShreddedSubmissionDataSchema);

// ../medshred/shared-schema/dist/contracts/lineage.js
import { z as z5 } from "zod";
var RecallEventSchema = z5.object({
  product_res_number: z5.string().nullable(),
  res_event_number: z5.string().nullable(),
  classification: z5.string(),
  status: z5.string().nullable(),
  recalling_firm: z5.string().nullable(),
  firm_fei_number: z5.string().nullable(),
  root_cause_description: z5.string().nullable(),
  reason_for_recall: z5.string().nullable(),
  initiation_date: z5.string().nullable(),
  openfda_k_populated_on_enforcement: z5.boolean()
});
var FacilityRegistrationSchema = z5.object({
  fei_number: z5.string(),
  registration_number: z5.string().nullable(),
  firm_name: z5.string().nullable(),
  city: z5.string().nullable(),
  state_code: z5.string().nullable(),
  iso_country_code: z5.string().nullable(),
  establishment_types: z5.array(z5.string()),
  reg_differs_from_fei: z5.boolean()
});
var LineageNodeSchema = z5.object({
  submission_number: z5.string(),
  hop: z5.number().int(),
  device_name: z5.string().nullable(),
  applicant: z5.string().nullable(),
  product_code: z5.string().nullable(),
  decision_date: z5.string().nullable(),
  pdf_available: z5.boolean(),
  recalls: z5.array(RecallEventSchema),
  facilities: z5.array(FacilityRegistrationSchema)
});
var LineageEdgeSchema = z5.object({
  child_submission: z5.string(),
  parent_submission: z5.string(),
  role: z5.enum(["primary_predicate", "reference_device"])
});
var FacilityInspectionSummarySchema = z5.object({
  id: z5.string(),
  doc_type: z5.enum(["warning_letter", "form_483"]),
  fei_number: z5.string().nullable(),
  company_name: z5.string(),
  issuing_office: z5.string().nullable(),
  record_date: z5.string().nullable(),
  publish_date: z5.string().nullable(),
  source_url: z5.string(),
  is_qmsr_era: z5.boolean(),
  has_closeout: z5.boolean(),
  observation_count: z5.number().int(),
  redaction_count: z5.number().int(),
  cited_clauses: z5.array(z5.string()),
  cited_submissions: z5.array(z5.string()),
  themes: z5.array(z5.string()),
  summary_one_liner: z5.string()
});
var LineageDataSchema = z5.object({
  lookup_mode: z5.enum(["submission", "fei", "inspection"]).default("submission"),
  root_submission: z5.string(),
  max_hops: z5.number().int(),
  nodes: z5.array(LineageNodeSchema),
  edges: z5.array(LineageEdgeSchema),
  descendant_submissions: z5.array(z5.string()).default([]),
  inherited_recall_flag: z5.boolean(),
  recall_taint_paths: z5.array(z5.array(z5.string())),
  facilities: z5.array(FacilityRegistrationSchema),
  facility_inspections: z5.array(FacilityInspectionSummarySchema).default([])
});
var LineageResponseSchema = wrapResponseSchema(LineageDataSchema);

// ../medshred/shared-schema/dist/contracts/search.js
import { z as z6 } from "zod";
var CorpusSchema = z6.enum(["summary", "483", "warning_letter"]);
var SemanticSearchRequestSchema = z6.object({
  query: z6.string().trim().min(2).max(1e3),
  filters: z6.object({
    corpus: CorpusSchema.optional(),
    product_code: z6.array(z6.string()).optional(),
    is_ai_ml: z6.boolean().optional(),
    has_pccp: z6.boolean().optional()
  }).optional(),
  top_k: z6.number().int().min(1).max(25).default(10),
  min_score: z6.number().min(0).max(1).default(0.45)
});
var SemanticSearchHitSchema = z6.object({
  score: z6.number(),
  submission_id: z6.string(),
  device_name: z6.string(),
  applicant: z6.string(),
  product_code: z6.string(),
  decision_date: z6.string().nullable(),
  is_ai_ml: z6.boolean(),
  has_pccp: z6.boolean(),
  corpus: z6.string(),
  page_number: z6.number().int().nullable(),
  excerpt: z6.string()
});
var SemanticSearchDataSchema = z6.object({
  query: z6.string(),
  embedding_model: z6.string(),
  hits: z6.array(SemanticSearchHitSchema)
});
var SemanticSearchResponseSchema = wrapResponseSchema(SemanticSearchDataSchema);

// ../medshred/mcp-server/src/tools.ts
import { z as z7 } from "zod";
function jsonToolResult(payload, endpoint) {
  const pricing = PRICING_CATALOG[endpoint];
  return {
    content: [
      {
        type: "text",
        text: JSON.stringify(payload, null, 2)
      }
    ],
    _meta: {
      pricing: {
        endpoint: pricing.id,
        price_usd: pricing.priceUsd,
        price_micros: pricing.priceMicros
      }
    }
  };
}
function createMedShredMcpServer(backend) {
  const server = new McpServer({
    name: "medshred",
    version: "0.1.0"
  });
  server.registerTool(
    PRICING_CATALOG.triage.mcpToolName,
    {
      title: "Triage FDA Medical Device Clearances ($0.005/call)",
      description: `[Cost: ${PRICING_CATALOG.triage.priceUsdString}/call] Scan FDA 510(k), De Novo, and PMA medical device clearances cheaply before drilling down. Filter by product_code (e.g. QIH, QAS), is_ai_ml, has_pccp, clean_predicate_only, or applicant.`,
      inputSchema: {
        product_code: z7.array(z7.string()).optional().describe('FDA 3-letter product codes, e.g. ["QIH", "QAS"]'),
        pathway: PathwaySchema.optional().describe("Regulatory pathway: 510k, denovo, or pma"),
        applicant: z7.string().optional().describe("Applicant / manufacturer substring filter"),
        is_ai_ml: z7.boolean().optional().describe("Filter to AI/ML-enabled medical devices"),
        has_pccp: z7.boolean().optional().describe("Filter to devices with a cleared PCCP"),
        clean_predicate_only: z7.boolean().optional().describe("Exclude devices with direct or inherited ancestor recalls"),
        has_shred: z7.boolean().optional().describe("Only return devices with pre-shredded PDFs"),
        decision_after: z7.string().optional().describe("ISO date lower bound (YYYY-MM-DD)"),
        decision_before: z7.string().optional().describe("ISO date upper bound (YYYY-MM-DD)"),
        limit: z7.number().int().min(1).max(100).optional(),
        cursor: z7.string().optional()
      }
    },
    async (args) => {
      const data = await backend.triage({
        product_code: args.product_code?.map((c) => c.trim().toUpperCase()),
        pathway: args.pathway,
        applicant: args.applicant,
        is_ai_ml: args.is_ai_ml,
        has_pccp: args.has_pccp,
        clean_predicate_only: args.clean_predicate_only,
        has_shred: args.has_shred,
        decision_after: args.decision_after,
        decision_before: args.decision_before,
        limit: args.limit ?? 25,
        cursor: args.cursor
      });
      return jsonToolResult(data, "triage");
    }
  );
  server.registerTool(
    PRICING_CATALOG.diff.mcpToolName,
    {
      title: "Get FDA Regulatory Delta Events ($0.02/call)",
      description: `[Cost: ${PRICING_CATALOG.diff.priceUsdString}/call] Retrieve pre-computed FDA regulatory delta events: new AI/ML clearances, PCCP precedents, linked Class I/II recalls, inherited recall taints, and 7-digit-to-10-digit FEI mismatches.`,
      inputSchema: {
        product_code: z7.string().optional(),
        submission_id: z7.string().optional(),
        fei_number: z7.string().optional(),
        event_type: DiffEventTypeSchema.optional(),
        since: z7.string().optional().describe("ISO date lower bound (YYYY-MM-DD)"),
        limit: z7.number().int().min(1).max(100).optional()
      }
    },
    async (args) => {
      const data = await backend.diffEvents({
        product_code: args.product_code?.toUpperCase(),
        submission_id: args.submission_id?.toUpperCase(),
        fei_number: args.fei_number,
        event_type: args.event_type,
        since: args.since,
        limit: args.limit ?? 25
      });
      return jsonToolResult(data, "diff");
    }
  );
  server.registerTool(
    PRICING_CATALOG.shred.mcpToolName,
    {
      title: "Get Shredded 510(k) Compliance Matrix ($0.15/call)",
      description: `[Cost: ${PRICING_CATALOG.shred.priceUsdString}/call] Retrieve pre-shredded FDA 510(k)/De Novo Summary PDF JSON: legal primary_predicates separated from reference_devices (with page citations), structured IFU, clinical/software testing matrix, consensus standards, and AI/PCCP profile.`,
      inputSchema: {
        submission_id: z7.string().min(4).describe("FDA submission ID, e.g. K262765")
      }
    },
    async ({ submission_id }) => {
      const data = await backend.getShred(submission_id.trim().toUpperCase());
      if (!data) {
        return {
          isError: true,
          content: [{ type: "text", text: `No shredded compliance data found for ${submission_id}.` }]
        };
      }
      return jsonToolResult(data, "shred");
    }
  );
  server.registerTool(
    PRICING_CATALOG.lineage.mcpToolName,
    {
      title: "Trace 3-Hop Predicate Lineage & 10-Digit FEI ($0.15/call)",
      description: `[Cost: ${PRICING_CATALOG.lineage.priceUsdString}/call] Retrieve the 3-hop ancestor & descendant predicate DAG, recall-to-enforcement Class I/II taint bridge (recovering blank openfda.k_number enforcement records), and canonical 10-digit FEI facility dossier for any K/DEN/P submission or 10-digit FEI.`,
      inputSchema: {
        id: z7.string().min(4).describe("FDA submission ID (e.g. K262765, K200621) or 10-digit FEI (e.g. 3014269683)")
      }
    },
    async ({ id }) => {
      const data = await backend.getLineageOrFei(id.trim().toUpperCase());
      if (!data) {
        return {
          isError: true,
          content: [{ type: "text", text: `No lineage or FEI record found for ${id}.` }]
        };
      }
      return jsonToolResult(data, "lineage");
    }
  );
  server.registerTool(
    PRICING_CATALOG.search.mcpToolName,
    {
      title: "Semantic Search Over FDA Summary PDFs ($0.02/call)",
      description: `[Cost: ${PRICING_CATALOG.search.priceUsdString}/call] pgvector halfvec(1024) semantic search across shredded FDA 510(k) Summary PDFs, Form 483s, and Warning Letters with product_code/AI/PCCP pre-filters.`,
      inputSchema: {
        query: z7.string().min(2).max(1e3).describe("Natural language clinical/regulatory query"),
        corpus: CorpusSchema.optional(),
        product_code: z7.array(z7.string()).optional(),
        is_ai_ml: z7.boolean().optional(),
        has_pccp: z7.boolean().optional(),
        top_k: z7.number().int().min(1).max(25).optional(),
        min_score: z7.number().min(0).max(1).optional()
      }
    },
    async (args) => {
      const data = await backend.semanticSearch({
        query: args.query,
        filters: {
          corpus: args.corpus,
          product_code: args.product_code?.map((c) => c.trim().toUpperCase()),
          is_ai_ml: args.is_ai_ml,
          has_pccp: args.has_pccp
        },
        top_k: args.top_k ?? 10,
        min_score: args.min_score ?? 0.45
      });
      return jsonToolResult(data, "search");
    }
  );
  return server;
}

// ../medshred/mcp-server/src/stdio-proxy.ts
var BASE_URL = (process.env.MEDSHRED_API_URL ?? "https://api.fdamatrix.com").replace(/\/$/, "");
var API_KEY = process.env.MEDSHRED_API_KEY?.trim();
async function requestJson(path, init) {
  const headers = {
    accept: "application/json",
    "user-agent": "medshred-mcp-stdio/0.1.0"
  };
  if (API_KEY) {
    headers.authorization = `Bearer ${API_KEY}`;
  }
  if (init?.body) {
    headers["content-type"] = "application/json";
  }
  const res = await fetch(`${BASE_URL}${path}`, { ...init, headers });
  if (res.status === 404) return null;
  if (!res.ok) {
    const body = await res.text();
    throw new Error(`MedShred API ${path} returned HTTP ${res.status}: ${body}`);
  }
  const envelope = await res.json();
  return envelope.data;
}
var remoteBackend = {
  async triage(query) {
    const p = new URLSearchParams();
    if (query.product_code?.length) p.set("product_code", query.product_code.join(","));
    if (query.pathway) p.set("pathway", query.pathway);
    if (query.applicant) p.set("applicant", query.applicant);
    if (query.is_ai_ml !== void 0) p.set("is_ai_ml", String(query.is_ai_ml));
    if (query.has_pccp !== void 0) p.set("has_pccp", String(query.has_pccp));
    if (query.clean_predicate_only !== void 0) {
      p.set("clean_predicate_only", String(query.clean_predicate_only));
    }
    if (query.has_shred !== void 0) p.set("has_shred", String(query.has_shred));
    if (query.decision_after) p.set("decision_after", query.decision_after);
    if (query.decision_before) p.set("decision_before", query.decision_before);
    p.set("limit", String(query.limit));
    if (query.cursor) p.set("cursor", query.cursor);
    const data = await requestJson(`/v1/triage?${p.toString()}`);
    if (!data) throw new Error("Empty triage response");
    return data;
  },
  async diffEvents(query) {
    const p = new URLSearchParams();
    if (query.product_code) p.set("product_code", query.product_code);
    if (query.submission_id) p.set("submission_id", query.submission_id);
    if (query.fei_number) p.set("fei_number", query.fei_number);
    if (query.event_type) p.set("event_type", query.event_type);
    if (query.since) p.set("since", query.since);
    p.set("limit", String(query.limit));
    const data = await requestJson(`/v1/diff?${p.toString()}`);
    if (!data) throw new Error("Empty diff response");
    return data;
  },
  async getShred(submissionId) {
    return requestJson(
      `/v1/shred/${encodeURIComponent(submissionId)}`
    );
  },
  async getLineageOrFei(idOrFei) {
    return requestJson(
      `/v1/lineage/${encodeURIComponent(idOrFei)}`
    );
  },
  async semanticSearch(req) {
    const data = await requestJson("/v1/search/semantic", {
      method: "POST",
      body: JSON.stringify(req)
    });
    if (!data) throw new Error("Empty semantic search response");
    return data;
  }
};
async function main() {
  const server = createMedShredMcpServer(remoteBackend);
  const transport = new StdioServerTransport();
  await server.connect(transport);
}
main().catch((err) => {
  console.error("medshred-mcp stdio fatal error:", err);
  process.exit(1);
});

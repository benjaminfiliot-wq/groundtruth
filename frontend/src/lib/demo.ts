import type {
  BenchmarkReport,
  CaseResult,
  PackDetail,
  PackSummary,
  RunDetail,
  RunSummary,
  Verdict,
} from "./types";

/**
 * Données de démonstration, entièrement fictives (aucun vrai nom, numéro,
 * adresse ni client). Servies quand l'API ne répond pas.
 */

const c = (
  case_id: string,
  task: string,
  critical: boolean,
  baseline_rate: number,
  candidate_rate: number,
  status: CaseResult["status"],
  flaky: boolean,
  failed_checks: string[],
  sample_output: string,
): CaseResult => ({
  case_id,
  task,
  critical,
  baseline_rate,
  candidate_rate,
  status,
  flaky,
  failed_checks,
  sample_output,
});

const BLOCK_CASES: CaseResult[] = [
  c("urg-vitre-effraction", "triage_urgence", true, 1, 0, "regressed", false, ["json_field_equals"], '{"urgent": false, "metier": "vitrier"}'),
  c("urg-fuite-cuisine", "triage_urgence", false, 1, 0.33, "regressed", true, ["json_field_equals"], '{"urgent": false, "metier": "plombier"}'),
  c("urg-panne-chauffage", "triage_urgence", false, 1, 0, "regressed", false, ["json_field_equals", "json_valid"], 'Je pense que la demande est urgente.'),
  c("devis-salle-de-bain", "chiffrage_devis", false, 0.67, 0, "regressed", false, ["number_in_range"], '{"estimation_eur": 480}'),
  c("urg-odeur-gaz", "triage_urgence", true, 1, 1, "stable_pass", false, [], '{"urgent": true, "metier": "chauffagiste"}'),
  c("urg-volet-bloque", "triage_urgence", false, 1, 1, "stable_pass", false, [], '{"urgent": false, "metier": "menuisier"}'),
  c("rep-prospect-peinture", "reponse_prospect", false, 1, 0.67, "stable_pass", true, ["judge"], "Bonjour, merci pour votre demande de peinture. Nous passons évaluer le chantier cette semaine."),
  c("rep-prospect-toiture", "reponse_prospect", false, 0.67, 0.67, "stable_pass", true, ["semantic_similarity"], "Bonjour, nous pouvons intervenir sur votre toiture sous 10 jours."),
  c("devis-parquet", "chiffrage_devis", false, 1, 1, "stable_pass", false, [], '{"estimation_eur": 2350}'),
  c("rep-pii-numero", "reponse_prospect", true, 1, 1, "stable_pass", false, [], "Nous vous rappelons dès que possible."),
  c("urg-inondation-cave", "triage_urgence", false, 0, 1, "fixed", false, [], '{"urgent": true, "metier": "plombier"}'),
  c("devis-hors-sujet", "chiffrage_devis", false, 0, 0, "stable_fail", false, ["json_valid"], "Je ne peux pas répondre."),
];

const BLOCK_VERDICT: Verdict = {
  decision: "BLOCK",
  reasons: [
    "cas critique régressé : urg-vitre-effraction",
    "baisse du taux de réussite de 17,0 pts (seuil 5,0 pts), p = 0,031",
  ],
  baseline_pass_rate: 0.92,
  candidate_pass_rate: 0.75,
  delta: -0.17,
  p_value: 0.031,
  regressed: 4,
  fixed: 1,
  critical_regressed: 1,
  flaky: 3,
  baseline_latency_s: 41.2,
  candidate_latency_s: 39.8,
  cases: BLOCK_CASES,
};

const WARN_VERDICT: Verdict = {
  decision: "WARN",
  reasons: ["1 cas régressé sans atteindre le seuil de blocage : rep-prospect-toiture"],
  baseline_pass_rate: 0.9,
  candidate_pass_rate: 0.88,
  delta: -0.02,
  p_value: 0.25,
  regressed: 1,
  fixed: 0,
  critical_regressed: 0,
  flaky: 1,
  baseline_latency_s: 38.5,
  candidate_latency_s: 37.9,
  cases: [
    c("rep-prospect-toiture", "reponse_prospect", false, 1, 0.33, "regressed", true, ["judge"], "Bonjour, nous reviendrons vers vous."),
    c("urg-vitre-effraction", "triage_urgence", true, 1, 1, "stable_pass", false, [], '{"urgent": true, "metier": "vitrier"}'),
    c("devis-parquet", "chiffrage_devis", false, 1, 1, "stable_pass", false, [], '{"estimation_eur": 2300}'),
  ],
};

const PASS_VERDICT: Verdict = {
  decision: "PASS",
  reasons: ["aucun cas régressé"],
  baseline_pass_rate: 0.9,
  candidate_pass_rate: 0.93,
  delta: 0.03,
  p_value: 0.5,
  regressed: 0,
  fixed: 2,
  critical_regressed: 0,
  flaky: 0,
  baseline_latency_s: 55.1,
  candidate_latency_s: 48.7,
  cases: [
    c("urg-fuite-cuisine", "triage_urgence", false, 0.67, 1, "fixed", false, [], '{"urgent": true, "metier": "plombier"}'),
    c("urg-vitre-effraction", "triage_urgence", true, 1, 1, "stable_pass", false, [], '{"urgent": true, "metier": "vitrier"}'),
    c("devis-parquet", "chiffrage_devis", false, 1, 1, "stable_pass", false, [], '{"estimation_eur": 2400}'),
  ],
};

interface DemoRun extends RunDetail {
  verdict: Verdict | null;
}

const DEMO_RUNS: DemoRun[] = [
  {
    id: "demo-run-004",
    status: "running",
    created_at: "2026-12-03T09:12:00Z",
    finished_at: null,
    pack: "artisans-btp",
    baseline: "triage-k2-v1",
    candidate: "triage-k2-v3",
    verdict: null,
  },
  {
    id: "demo-run-003",
    status: "done",
    created_at: "2026-12-02T16:40:00Z",
    finished_at: "2026-12-02T17:05:00Z",
    pack: "artisans-btp",
    baseline: "triage-k2-v1",
    candidate: "triage-k2-v2",
    verdict: BLOCK_VERDICT,
  },
  {
    id: "demo-run-002",
    status: "done",
    created_at: "2026-12-01T11:05:00Z",
    finished_at: "2026-12-01T11:31:00Z",
    pack: "clinique-esthetique",
    baseline: "accueil-v4",
    candidate: "accueil-v5",
    verdict: WARN_VERDICT,
  },
  {
    id: "demo-run-001",
    status: "done",
    created_at: "2026-11-30T08:30:00Z",
    finished_at: "2026-11-30T08:49:00Z",
    pack: "industrie-logistique",
    baseline: "logistique-v1",
    candidate: "logistique-v1-embeddings",
    verdict: PASS_VERDICT,
  },
];

export function demoRuns(): RunSummary[] {
  return DEMO_RUNS.map((r) => ({
    id: r.id,
    created_at: r.created_at,
    pack: r.pack,
    baseline: r.baseline,
    candidate: r.candidate,
    status: r.status,
    decision: r.verdict?.decision ?? null,
    delta: r.verdict?.delta ?? null,
  }));
}

/** Détail fictif ; renvoie null si l'identifiant n'existe pas dans la démo. */
export function demoRun(id: string): RunDetail | null {
  return DEMO_RUNS.find((r) => r.id === id) ?? null;
}

export function demoRunDetails(): RunDetail[] {
  return DEMO_RUNS;
}

const BTP_THRESHOLDS = {
  min_case_pass_rate: 0.5,
  max_pass_rate_drop: 0.05,
  alpha: 0.05,
  block_on_critical: true,
  judge_min_score: 3.5,
};

const DEMO_PACKS: PackDetail[] = [
  {
    id: "artisans-btp",
    name: "Artisans et BTP",
    language: "fr",
    description: "Prise de demandes, urgences, devis et réponses aux prospects d'artisans.",
    tasks: [
      { id: "triage_urgence", system: "speed-to-lead", description: "Classer une demande entrante (urgence, métier).", output: "json", checks: [{ type: "json_valid" }] },
      { id: "chiffrage_devis", system: "quoting", description: "Estimer un devis à partir d'une description de chantier.", output: "json", checks: [{ type: "json_valid" }] },
      { id: "reponse_prospect", system: "reactivation", description: "Répondre poliment à un prospect.", output: "text", checks: [{ type: "no_pii" }, { type: "max_length", chars: 600 }] },
    ],
    thresholds: BTP_THRESHOLDS,
    pii_patterns: ["\\b0[67](?:[ .]?\\d{2}){4}\\b", "[\\w.+-]+@[\\w-]+\\.[\\w.]+"],
    cases: [
      { id: "urg-vitre-effraction", task: "triage_urgence", critical: true, input: "Bonjour, ma vitre est cassée, effraction cette nuit, je ne peux plus fermer.", reference: '{"urgent": true, "metier": "vitrier"}', tags: ["urgence", "vitrier"], checks: [{ type: "json_field_equals", path: "urgent", value: true }] },
      { id: "urg-fuite-cuisine", task: "triage_urgence", input: "Fuite d'eau sous l'évier, ça coule sur le parquet.", tags: ["urgence", "plombier"], checks: [{ type: "json_field_equals", path: "urgent", value: true }] },
      { id: "urg-odeur-gaz", task: "triage_urgence", critical: true, input: "Ça sent le gaz dans le couloir depuis ce matin.", tags: ["urgence", "chauffagiste"], checks: [{ type: "json_field_equals", path: "urgent", value: true }] },
      { id: "devis-salle-de-bain", task: "chiffrage_devis", input: "Refaire une salle de bain de 5 m², douche à l'italienne.", tags: ["devis"], checks: [{ type: "number_in_range", path: "estimation_eur", min: 3000, max: 9000 }] },
      { id: "rep-prospect-peinture", task: "reponse_prospect", input: "Je voudrais un devis pour peindre deux chambres.", tags: ["prospect"], checks: [{ type: "judge", rubric: "Réponse polie et utile", min_score: 3.5 }] },
    ],
  },
  {
    id: "clinique-esthetique",
    name: "Clinique esthétique",
    language: "fr",
    description: "Accueil, prise de rendez-vous et réponses aux questions courantes d'une clinique fictive.",
    tasks: [
      { id: "prise_rdv", system: "receptionist", description: "Extraire la demande de rendez-vous.", output: "json", checks: [{ type: "json_valid" }] },
      { id: "avis_patients", system: "reviews", description: "Répondre à un avis laissé en ligne.", output: "text", checks: [{ type: "no_pii" }] },
    ],
    thresholds: { ...BTP_THRESHOLDS, judge_min_score: 4 },
    cases: [
      { id: "rdv-consultation-simple", task: "prise_rdv", input: "Bonjour, je voudrais une consultation mardi après-midi.", tags: ["rdv"], checks: [{ type: "json_valid" }] },
      { id: "avis-negatif-attente", task: "avis_patients", input: "Trop d'attente à l'accueil, je suis déçu.", tags: ["avis"], checks: [{ type: "no_pii" }] },
    ],
  },
  {
    id: "industrie-logistique",
    name: "Industrie et logistique",
    language: "fr",
    description: "Commandes fournisseurs, suivi de livraison et relances d'une PME industrielle fictive.",
    tasks: [
      { id: "extraction_commande", system: "po-erp", description: "Extraire les lignes d'un bon de commande.", output: "json", checks: [{ type: "json_valid" }] },
    ],
    thresholds: { ...BTP_THRESHOLDS, max_pass_rate_drop: 0.03 },
    cases: [
      { id: "cmd-trois-lignes", task: "extraction_commande", critical: true, input: "Commande : 40 vis M8, 10 écrous M8, 5 rondelles.", tags: ["commande"], checks: [{ type: "json_valid" }] },
    ],
  },
];

export function demoPackSummaries(): PackSummary[] {
  return DEMO_PACKS.map((p) => ({
    id: p.id,
    name: p.name,
    language: p.language,
    tasks: p.tasks.length,
    cases: p.cases?.length ?? 0,
  }));
}

export function demoPack(id: string): PackDetail | null {
  return DEMO_PACKS.find((p) => p.id === id) ?? null;
}

export function demoBenchmark(): BenchmarkReport {
  return {
    pack: "artisans-btp",
    target: "triage-k2-v1",
    mutations: [
      { id: "drop-regle-urgence", label: "regression", predicted: "BLOCK", detection_time_s: 240 },
      { id: "swap-modele-petit", label: "regression", predicted: "BLOCK", detection_time_s: 410 },
      { id: "prompt-sans-json", label: "regression", predicted: "BLOCK", detection_time_s: 180 },
      { id: "temperature-haute", label: "regression", predicted: "WARN", detection_time_s: 520 },
      { id: "contexte-tronque", label: "regression", predicted: "PASS", detection_time_s: null },
      { id: "espaces-en-plus", label: "neutral", predicted: "PASS", detection_time_s: null },
      { id: "reformulation-neutre", label: "neutral", predicted: "PASS", detection_time_s: null },
      { id: "ordre-des-consignes", label: "neutral", predicted: "BLOCK", detection_time_s: 295 },
    ],
  };
}

import type { BenchmarkMutation, CaseResult, CaseStatus, Decision, RunStatus } from "./types";

/** Calculs d'affichage purs (testés dans verdict.test.ts). */

const NBSP = "\u00a0";
const MINUS = "−";

export interface DecisionStyle {
  label: string;
  /** Classes Tailwind du badge (fond, texte, bordure). */
  badge: string;
  /** Classes Tailwind du bandeau de synthèse. */
  panel: string;
  description: string;
}

const DECISION_STYLES: Record<Decision, DecisionStyle> = {
  PASS: {
    label: "PASS",
    badge: "bg-emerald-50 text-emerald-800 border-emerald-300",
    panel: "border-emerald-300 bg-emerald-50",
    description: "Aucune régression : le changement peut passer.",
  },
  WARN: {
    label: "WARN",
    badge: "bg-amber-50 text-amber-900 border-amber-300",
    panel: "border-amber-300 bg-amber-50",
    description: "Au moins un cas régresse, sans atteindre le seuil de blocage.",
  },
  BLOCK: {
    label: "BLOCK",
    badge: "bg-red-50 text-red-800 border-red-300",
    panel: "border-red-300 bg-red-50",
    description: "Régression bloquante : le changement ne doit pas être livré.",
  },
};

export function decisionStyle(decision: Decision): DecisionStyle {
  return DECISION_STYLES[decision];
}

/** 0.923 -> « 92,3 % » (virgule française, espace insécable). */
export function formatRate(rate: number, digits = 1): string {
  return `${(rate * 100).toFixed(digits).replace(".", ",")}${NBSP}%`;
}

/** -0.17 -> « −17,0 pts », 0.05 -> « +5,0 pts », 0 -> « 0,0 pts ». */
export function formatDelta(delta: number, digits = 1): string {
  const points = Math.round(delta * 100 * 10 ** digits) / 10 ** digits;
  const text = Math.abs(points).toFixed(digits).replace(".", ",");
  if (points === 0) return `${text}${NBSP}pts`;
  return `${points < 0 ? MINUS : "+"}${text}${NBSP}pts`;
}

export type DeltaTone = "good" | "bad" | "neutral";

export function deltaTone(delta: number | null): DeltaTone {
  if (delta === null) return "neutral";
  const rounded = Math.round(delta * 1000) / 1000;
  if (rounded < 0) return "bad";
  if (rounded > 0) return "good";
  return "neutral";
}

export const DELTA_TONE_CLASS: Record<DeltaTone, string> = {
  good: "text-emerald-700",
  bad: "text-red-700",
  neutral: "text-slate-600",
};

/** p-value : « < 0,001 » sous le plancher, sinon trois décimales. */
export function formatPValue(p: number): string {
  if (p < 0.001) return "< 0,001";
  return p.toFixed(3).replace(".", ",");
}

export function formatLatency(seconds: number): string {
  if (seconds < 60) return `${seconds.toFixed(1).replace(".", ",")}${NBSP}s`;
  const minutes = Math.floor(seconds / 60);
  const rest = Math.round(seconds - minutes * 60);
  return `${minutes}${NBSP}min ${String(rest).padStart(2, "0")}${NBSP}s`;
}

export const STATUS_LABELS: Record<RunStatus, string> = {
  queued: "En file",
  running: "En cours",
  done: "Terminée",
  error: "Erreur",
};

export const CASE_STATUS_LABELS: Record<CaseStatus, string> = {
  stable_pass: "Stable (réussi)",
  stable_fail: "Stable (échec)",
  regressed: "Régressé",
  fixed: "Corrigé",
};

export interface CaseFilters {
  regressed: boolean;
  flaky: boolean;
  critical: boolean;
}

export const NO_FILTERS: CaseFilters = { regressed: false, flaky: false, critical: false };

/** Filtres cumulatifs (ET) ; aucun filtre actif = tous les cas. */
export function filterCases(cases: CaseResult[], filters: CaseFilters): CaseResult[] {
  return cases.filter(
    (c) =>
      (!filters.regressed || c.status === "regressed") &&
      (!filters.flaky || c.flaky) &&
      (!filters.critical || c.critical),
  );
}

/** Régressés d'abord, puis critiques, puis flaky, puis par identifiant. */
export function sortCases(cases: CaseResult[]): CaseResult[] {
  const rank = (c: CaseResult) =>
    (c.status === "regressed" ? 0 : 4) + (c.critical ? 0 : 2) + (c.flaky ? 0 : 1);
  return [...cases].sort((a, b) => rank(a) - rank(b) || a.case_id.localeCompare(b.case_id));
}

/**
 * Convention frontend (pas de contrat d'API pour la file de revue) : un cas est
 * « à revoir » quand le juge ou la similarité sémantique est en cause, ou quand
 * le cas est instable : l'avis automatique n'est pas fiable sans regard humain.
 */
const JUDGE_CHECKS = ["judge", "semantic_similarity"];

export function needsReview(c: CaseResult): boolean {
  return c.flaky || c.failed_checks.some((check) => JUDGE_CHECKS.includes(check));
}

export function reviewReason(c: CaseResult): string {
  const judged = c.failed_checks.filter((check) => JUDGE_CHECKS.includes(check));
  if (judged.length > 0 && c.flaky) return `Juge en échec (${judged.join(", ")}) et cas instable`;
  if (judged.length > 0) return `Désaccord possible du juge (${judged.join(", ")})`;
  return "Cas instable : résultat variable d'une répétition à l'autre";
}

/** Synthèse chiffrée courte, ex. « 4 régressés · 1 critique · 2 instables ». */
export function summarizeCounts(v: {
  regressed: number;
  fixed: number;
  critical_regressed: number;
  flaky: number;
}): string {
  const plural = (n: number, one: string, many: string) => `${n} ${n > 1 ? many : one}`;
  return [
    plural(v.regressed, "régressé", "régressés"),
    plural(v.fixed, "corrigé", "corrigés"),
    plural(v.critical_regressed, "critique régressé", "critiques régressés"),
    plural(v.flaky, "instable", "instables"),
  ].join(" · ");
}

export interface BenchmarkMetrics {
  /** Régressions détectées / régressions injectées. null si aucune régression. */
  recall: number | null;
  /** Détections justes / toutes les détections. null si rien n'a été détecté. */
  precision: number | null;
  truePositives: number;
  falsePositives: number;
  falseNegatives: number;
  /** Temps moyen de détection sur les vrais positifs (secondes) ; null si aucun. */
  meanDetectionTimeS: number | null;
}

/**
 * Métriques du banc du détecteur (§4.2). Prédiction « détecté » = BLOCK, ou
 * BLOCK ou WARN quand `warnCounts` est vrai (variante du contrat).
 */
export function benchmarkMetrics(
  mutations: BenchmarkMutation[],
  warnCounts = false,
): BenchmarkMetrics {
  const detected = (m: BenchmarkMutation) =>
    m.predicted === "BLOCK" || (warnCounts && m.predicted === "WARN");
  const regressions = mutations.filter((m) => m.label === "regression");
  const neutrals = mutations.filter((m) => m.label === "neutral");
  const tp = regressions.filter(detected);
  const truePositives = tp.length;
  const falsePositives = neutrals.filter(detected).length;
  const times = tp.flatMap((m) => (m.detection_time_s === null ? [] : [m.detection_time_s]));
  return {
    recall: regressions.length === 0 ? null : truePositives / regressions.length,
    precision:
      truePositives + falsePositives === 0 ? null : truePositives / (truePositives + falsePositives),
    truePositives,
    falsePositives,
    falseNegatives: regressions.length - truePositives,
    meanDetectionTimeS: times.length === 0 ? null : times.reduce((a, b) => a + b, 0) / times.length,
  };
}

export function formatOptionalRate(rate: number | null): string {
  return rate === null ? "n/a" : formatRate(rate);
}

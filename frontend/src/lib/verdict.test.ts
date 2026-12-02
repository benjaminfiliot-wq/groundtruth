import { describe, expect, it } from "vitest";
import { demoBenchmark, demoRun } from "./demo";
import { buildReviewQueue } from "./reviews";
import type { CaseResult } from "./types";
import {
  benchmarkMetrics,
  decisionStyle,
  deltaTone,
  filterCases,
  formatDelta,
  formatLatency,
  formatPValue,
  formatRate,
  needsReview,
  NO_FILTERS,
  sortCases,
  summarizeCounts,
} from "./verdict";

const NBSP = "\u00a0";

const make = (over: Partial<CaseResult>): CaseResult => ({
  case_id: "x",
  task: "t",
  critical: false,
  baseline_rate: 1,
  candidate_rate: 1,
  status: "stable_pass",
  flaky: false,
  failed_checks: [],
  sample_output: "",
  ...over,
});

describe("formatRate / formatDelta", () => {
  it("formate un taux avec virgule française", () => {
    expect(formatRate(0.923)).toBe(`92,3${NBSP}%`);
    expect(formatRate(1, 0)).toBe(`100${NBSP}%`);
  });

  it("signe et unité du delta (contrat : -0.17 = −17 pts)", () => {
    expect(formatDelta(-0.17)).toBe(`−17,0${NBSP}pts`);
    expect(formatDelta(0.05)).toBe(`+5,0${NBSP}pts`);
    expect(formatDelta(0)).toBe(`0,0${NBSP}pts`);
  });

  it("n'affiche pas « −0,0 » pour une variation négligeable", () => {
    expect(formatDelta(-0.0001)).toBe(`0,0${NBSP}pts`);
  });

  it("p-value et latence", () => {
    expect(formatPValue(0.031)).toBe("0,031");
    expect(formatPValue(0.0002)).toBe("< 0,001");
    expect(formatLatency(41.2)).toBe(`41,2${NBSP}s`);
    expect(formatLatency(158)).toBe(`2${NBSP}min 38${NBSP}s`);
  });
});

describe("décision", () => {
  it("associe une couleur et un libellé distincts à PASS / WARN / BLOCK", () => {
    expect(decisionStyle("PASS").badge).toContain("emerald");
    expect(decisionStyle("WARN").badge).toContain("amber");
    expect(decisionStyle("BLOCK").badge).toContain("red");
    expect(decisionStyle("BLOCK").label).toBe("BLOCK");
  });

  it("tonalité du delta", () => {
    expect(deltaTone(-0.17)).toBe("bad");
    expect(deltaTone(0.03)).toBe("good");
    expect(deltaTone(0)).toBe("neutral");
    expect(deltaTone(null)).toBe("neutral");
  });

  it("résume les compteurs du verdict", () => {
    expect(summarizeCounts({ regressed: 4, fixed: 1, critical_regressed: 1, flaky: 0 })).toBe(
      "4 régressés · 1 corrigé · 1 critique régressé · 0 instable",
    );
  });
});

describe("filtres des cas", () => {
  const cases = demoRun("demo-run-003")!.verdict!.cases;

  it("sans filtre, renvoie tous les cas", () => {
    expect(filterCases(cases, NO_FILTERS)).toHaveLength(cases.length);
  });

  it("filtre régressés, flaky, critiques", () => {
    expect(filterCases(cases, { ...NO_FILTERS, regressed: true }).every((c) => c.status === "regressed")).toBe(true);
    expect(filterCases(cases, { ...NO_FILTERS, flaky: true }).every((c) => c.flaky)).toBe(true);
    expect(filterCases(cases, { ...NO_FILTERS, critical: true }).every((c) => c.critical)).toBe(true);
  });

  it("cumule les filtres (ET)", () => {
    const rows = filterCases(cases, { regressed: true, flaky: false, critical: true });
    expect(rows.map((c) => c.case_id)).toEqual(["urg-vitre-effraction"]);
  });

  it("trie régressés et critiques en premier", () => {
    const sorted = sortCases([
      make({ case_id: "b" }),
      make({ case_id: "a", status: "regressed" }),
      make({ case_id: "c", status: "regressed", critical: true }),
    ]);
    expect(sorted.map((c) => c.case_id)).toEqual(["c", "a", "b"]);
  });
});

describe("revue humaine", () => {
  it("un cas est à revoir s'il est instable ou si le juge/la similarité est en cause", () => {
    expect(needsReview(make({ flaky: true }))).toBe(true);
    expect(needsReview(make({ failed_checks: ["judge"] }))).toBe(true);
    expect(needsReview(make({ failed_checks: ["semantic_similarity"] }))).toBe(true);
    expect(needsReview(make({ failed_checks: ["json_valid"] }))).toBe(false);
    expect(needsReview(make({}))).toBe(false);
  });

  it("construit la file à partir des campagnes terminées seulement", () => {
    const runs = ["demo-run-004", "demo-run-003", "demo-run-002"].map((id) => demoRun(id)!);
    const queue = buildReviewQueue(runs);
    expect(queue.length).toBeGreaterThan(0);
    expect(queue.some((item) => item.run_id === "demo-run-004")).toBe(false);
    expect(queue.every((item) => needsReview(item.case))).toBe(true);
  });
});

describe("banc du détecteur", () => {
  it("calcule précision, rappel, faux positifs et temps moyen", () => {
    const m = benchmarkMetrics([
      { id: "a", label: "regression", predicted: "BLOCK", detection_time_s: 100 },
      { id: "b", label: "regression", predicted: "BLOCK", detection_time_s: 300 },
      { id: "c", label: "regression", predicted: "PASS", detection_time_s: null },
      { id: "d", label: "neutral", predicted: "BLOCK", detection_time_s: 50 },
      { id: "e", label: "neutral", predicted: "PASS", detection_time_s: null },
    ]);
    expect(m.truePositives).toBe(2);
    expect(m.falsePositives).toBe(1);
    expect(m.falseNegatives).toBe(1);
    expect(m.precision).toBeCloseTo(2 / 3);
    expect(m.recall).toBeCloseTo(2 / 3);
    expect(m.meanDetectionTimeS).toBe(200);
  });

  it("la variante WARN augmente le rappel", () => {
    const { mutations } = demoBenchmark();
    const strict = benchmarkMetrics(mutations, false);
    const loose = benchmarkMetrics(mutations, true);
    expect(loose.recall!).toBeGreaterThan(strict.recall!);
  });

  it("renvoie null quand les métriques sont indéfinies", () => {
    const m = benchmarkMetrics([]);
    expect(m.recall).toBeNull();
    expect(m.precision).toBeNull();
    expect(m.meanDetectionTimeS).toBeNull();
  });
});

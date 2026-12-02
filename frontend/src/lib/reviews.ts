import { api } from "./api";
import { needsReview } from "./verdict";
import type { CaseResult, RunDetail } from "./types";

/** Un cas en attente de revue humaine, rattaché à sa campagne. */
export interface ReviewItem {
  key: string;
  run_id: string;
  pack: string;
  case: CaseResult;
}

/**
 * Construit la file de revue à partir des campagnes terminées (le contrat n'a
 * pas d'endpoint dédié). Voir `needsReview` pour la règle. Plus récentes d'abord.
 */
export function buildReviewQueue(runs: RunDetail[]): ReviewItem[] {
  return [...runs]
    .filter((r) => r.status === "done" && r.verdict !== null)
    .sort((a, b) => b.created_at.localeCompare(a.created_at))
    .flatMap((run) =>
      (run.verdict?.cases ?? []).filter(needsReview).map((c) => ({
        key: `${run.id}/${c.case_id}`,
        run_id: run.id,
        pack: run.pack,
        case: c,
      })),
    );
}

/** Charge les campagnes terminées puis leur détail (GET /runs, GET /runs/{id}). */
export async function loadReviewRuns(): Promise<RunDetail[]> {
  const runs = await api.runs();
  return Promise.all(runs.filter((r) => r.status === "done").map((r) => api.run(r.id)));
}

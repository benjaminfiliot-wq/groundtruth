"use client";

import { useMemo, useState } from "react";
import { demoBenchmark } from "@/lib/demo";
import { benchmarkMetrics, formatLatency, formatOptionalRate } from "@/lib/verdict";
import { Card, DecisionBadge, PageHeader, Stat } from "@/components/ui";

export default function BenchmarkPage() {
  // Le contrat (§6) n'expose pas d'endpoint pour le banc : données de démonstration uniquement.
  const report = useMemo(() => demoBenchmark(), []);
  const [warnCounts, setWarnCounts] = useState(false);
  const m = useMemo(() => benchmarkMetrics(report.mutations, warnCounts), [report, warnCounts]);

  return (
    <>
      <PageHeader
        title="Banc du détecteur"
        subtitle="Groundtruth se mesure lui-même : il injecte des régressions connues et des changements neutres, puis compare sa prédiction à la réalité."
      />
      <p role="note" className="mb-6 rounded-md border border-amber-300 bg-amber-50 px-4 py-2 text-sm text-amber-950">
        Données de démonstration : l&apos;API n&apos;expose pas encore les résultats de <code className="font-mono text-xs">groundtruth benchmark</code>.
        Pack <strong>{report.pack}</strong> · cible <span className="font-mono text-xs">{report.target}</span>.
      </p>

      <label className="mb-4 flex cursor-pointer items-center gap-2 text-sm">
        <input
          type="checkbox"
          className="size-4 accent-slate-900"
          checked={warnCounts}
          onChange={(event) => setWarnCounts(event.target.checked)}
        />
        Compter WARN comme une détection (variante)
      </label>

      <dl className="mb-6 grid grid-cols-2 gap-3 md:grid-cols-4">
        <Stat label="Précision" value={formatOptionalRate(m.precision)} hint={`${m.truePositives} vrais positifs, ${m.falsePositives} faux`} />
        <Stat label="Rappel" value={formatOptionalRate(m.recall)} hint={`${m.falseNegatives} régression(s) manquée(s)`} />
        <Stat label="Faux positifs" value={m.falsePositives} hint="changements neutres bloqués à tort" />
        <Stat label="Temps de détection" value={m.meanDetectionTimeS === null ? "n/a" : formatLatency(m.meanDetectionTimeS)} hint="moyenne sur les détections justes" />
      </dl>

      <Card className="overflow-x-auto">
        <table className="w-full min-w-[40rem] text-left text-sm">
          <caption className="sr-only">Résultat par mutation</caption>
          <thead className="border-b border-slate-200 bg-slate-50 text-xs uppercase tracking-wide text-slate-500">
            <tr>
              <th scope="col" className="px-4 py-3 font-medium">Mutation</th>
              <th scope="col" className="px-4 py-3 font-medium">Réalité</th>
              <th scope="col" className="px-4 py-3 font-medium">Décision</th>
              <th scope="col" className="px-4 py-3 font-medium">Issue</th>
              <th scope="col" className="px-4 py-3 text-right font-medium">Détection</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {report.mutations.map((mutation) => {
              const detected = mutation.predicted === "BLOCK" || (warnCounts && mutation.predicted === "WARN");
              const regression = mutation.label === "regression";
              const outcome = regression ? (detected ? "Détectée" : "Manquée") : detected ? "Faux positif" : "Correct";
              const bad = regression !== detected;
              return (
                <tr key={mutation.id}>
                  <td className="px-4 py-3 font-mono text-xs">{mutation.id}</td>
                  <td className="px-4 py-3">{regression ? "Régression" : "Neutre"}</td>
                  <td className="px-4 py-3"><DecisionBadge decision={mutation.predicted} /></td>
                  <td className={`px-4 py-3 font-medium ${bad ? "text-red-700" : "text-emerald-700"}`}>{outcome}</td>
                  <td className="px-4 py-3 text-right tabular-nums">
                    {mutation.detection_time_s === null ? "—" : formatLatency(mutation.detection_time_s)}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </Card>
    </>
  );
}

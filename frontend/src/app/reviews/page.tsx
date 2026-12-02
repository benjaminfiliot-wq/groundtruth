"use client";

import { useState } from "react";
import { api } from "@/lib/api";
import { demoRunDetails } from "@/lib/demo";
import { buildReviewQueue, loadReviewRuns, type ReviewItem } from "@/lib/reviews";
import { useApiData } from "@/lib/use-api-data";
import { Card, EmptyState, Loading, PageHeader } from "@/components/ui";
import { formatRate, reviewReason } from "@/lib/verdict";
import type { ReviewLabel } from "@/lib/types";

export default function ReviewsPage() {
  const { state } = useApiData(loadReviewRuns, demoRunDetails);

  return (
    <>
      <PageHeader
        title="Revue humaine"
        subtitle="Cas où l'avis automatique est fragile (juge LLM, similarité ou résultat instable). Vos notes ok/ko calibrent le juge : elles sont envoyées à l'API (POST /reviews)."
      />
      {state.phase === "loading" ? (
        <Loading />
      ) : (
        <Queue items={buildReviewQueue(state.data)} offline={state.demo} />
      )}
    </>
  );
}

function Queue({ items, offline }: { items: ReviewItem[]; offline: boolean }) {
  const [done, setDone] = useState<Record<string, ReviewLabel>>({});
  const pending = items.filter((item) => !(item.key in done));

  if (items.length === 0) {
    return <EmptyState>Aucun cas à revoir : aucune campagne terminée ne contient de désaccord du juge ni de cas instable.</EmptyState>;
  }
  return (
    <>
      <p className="mb-4 text-sm text-slate-600" aria-live="polite">
        {pending.length} cas à revoir sur {items.length}.
      </p>
      {pending.length === 0 ? (
        <EmptyState>File vide : merci, toutes les revues sont enregistrées.</EmptyState>
      ) : (
        <ul className="space-y-4">
          {pending.map((item) => (
            <li key={item.key}>
              <ReviewCard item={item} offline={offline} onDone={(label) => setDone((d) => ({ ...d, [item.key]: label }))} />
            </li>
          ))}
        </ul>
      )}
    </>
  );
}

function ReviewCard({ item, offline, onDone }: { item: ReviewItem; offline: boolean; onDone: (label: ReviewLabel) => void }) {
  const { case: c } = item;
  const [note, setNote] = useState("");
  const [sending, setSending] = useState<ReviewLabel | null>(null);
  const [error, setError] = useState<string | null>(null);
  const noteId = `note-${item.key}`;

  async function submit(label: ReviewLabel) {
    setError(null);
    if (offline) {
      // Mode démo : rien n'est envoyé, la revue n'est conservée que dans cette page.
      onDone(label);
      return;
    }
    setSending(label);
    try {
      await api.postReview({ run_id: item.run_id, case_id: c.case_id, label, note: note.trim() });
      onDone(label);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Échec de l'envoi");
      setSending(null);
    }
  }

  return (
    <Card className="p-5">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <h2 className="font-mono text-sm font-semibold">{c.case_id}</h2>
        <p className="text-xs text-slate-500">
          campagne {item.run_id} · pack {item.pack} · avant {formatRate(c.baseline_rate, 0)} → après {formatRate(c.candidate_rate, 0)}
        </p>
      </div>
      <p className="mt-2 text-sm text-amber-900">{reviewReason(c)}</p>
      <pre className="mt-3 overflow-x-auto whitespace-pre-wrap break-words rounded border border-slate-200 bg-slate-50 p-3 font-mono text-xs">{c.sample_output}</pre>
      <div className="mt-4">
        <label htmlFor={noteId} className="text-xs font-medium text-slate-600">Note (facultative)</label>
        <textarea
          id={noteId}
          value={note}
          onChange={(event) => setNote(event.target.value)}
          rows={2}
          className="mt-1 w-full rounded-md border border-slate-300 p-2 text-sm"
        />
      </div>
      <div className="mt-3 flex flex-wrap items-center gap-3">
        <button
          type="button"
          disabled={sending !== null}
          onClick={() => submit("ok")}
          className="rounded-md bg-emerald-700 px-4 py-2 text-sm font-medium text-white hover:bg-emerald-800 disabled:opacity-50"
        >
          {sending === "ok" ? "Envoi…" : "OK — sortie acceptable"}
        </button>
        <button
          type="button"
          disabled={sending !== null}
          onClick={() => submit("ko")}
          className="rounded-md bg-red-700 px-4 py-2 text-sm font-medium text-white hover:bg-red-800 disabled:opacity-50"
        >
          {sending === "ko" ? "Envoi…" : "KO — sortie inacceptable"}
        </button>
        {offline ? <span className="text-xs text-slate-500">Mode démo : non envoyé à l&apos;API.</span> : null}
        {error ? <span role="alert" className="text-xs text-red-700">{error}</span> : null}
      </div>
    </Card>
  );
}

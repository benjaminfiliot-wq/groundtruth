# Frontend Groundtruth

Tableau de bord en français (Next.js App Router, TypeScript strict, Tailwind v4). Contrat : `docs/ARCHITECTURE.md` (§4.1, §6, §7).

## Lancer

```bash
cd frontend
npm install
cp .env.example .env.local      # facultatif : NEXT_PUBLIC_GROUNDTRUTH_API (défaut http://127.0.0.1:8100)
npm run dev                     # http://localhost:3000
```

Sans API, le bandeau « mode démo » s'affiche et des données **fictives** sont servies (`src/lib/demo.ts`). Avec l'API (`uv run --project backend ...`), les mêmes pages lisent les vraies données ; CORS est autorisé par l'API pour `http://localhost:3000`.

## Tester

```bash
npm test            # Vitest : client d'API, repli démo, calculs d'affichage du verdict
npm run lint        # ESLint (config Next.js, core-web-vitals + TypeScript)
npm run typecheck   # tsc --noEmit
npm run build       # build de production
```

## Pages

| Route | Contenu | Appels d'API |
|---|---|---|
| `/` | dernières campagnes, décision PASS/WARN/BLOCK colorée, delta du taux de réussite | `GET /runs` |
| `/runs/{id}` | verdict, raisons, métriques, tableau des cas (filtres régressé / flaky / critique), sortie de la candidate | `GET /runs/{id}`, lien vers `/runs/{id}/report.md` |
| `/packs`, `/packs/{id}` | liste des packs, seuils, tâches, cas | `GET /packs`, `GET /packs/{id}` |
| `/reviews` | file des cas à revoir, boutons ok/ko + note | `GET /runs`, `GET /runs/{id}`, `POST /reviews` |
| `/benchmark` | précision, rappel, faux positifs, temps de détection | aucun (voir ci-dessous) |

## Hypothèses là où le contrat est muet

- **Sortie avant/après** : le verdict (§4.1) ne contient qu'un `sample_output` par cas (celui de la candidate) ; « avant » montre donc le taux de réussite de la baseline, « après » la sortie de la candidate. Il suffira d'ajouter un champ côté API pour afficher les deux sorties.
- **Pack complet** (`GET /packs/{id}`) : lu comme `pack.yaml` + `cases` (liste des cas fusionnés). Un champ absent est toléré (la page n'affiche simplement pas la section).
- **File de revue** : aucun endpoint de « désaccords du juge ». La file est déduite des campagnes terminées : cas instables (`flaky`) ou dont `failed_checks` contient `judge` / `semantic_similarity` (`needsReview` dans `src/lib/verdict.ts`). En mode démo, les revues ne sont pas envoyées.
- **Banc du détecteur** : aucun endpoint dans §6, la page n'appelle pas l'API et affiche toujours des données de démonstration (annoncées comme telles). Les métriques sont calculées par `benchmarkMetrics` à partir des mutations (`label`, décision prédite, temps de détection) ; case à cocher pour la variante « WARN compte comme détection ».

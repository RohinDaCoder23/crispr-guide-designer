# CRISPR Guide Designer — Roadmap, Architecture & Design Direction

**Status:** Planning / awaiting approval. No application code written yet.
**Author:** Computational biology + full-stack planning pass.
**Date:** 2026-06-14

---

## 0. Confirmed scope (from your answers)

| Decision | Your choice | Consequence for the build |
|---|---|---|
| Organisms | Human + mouse + zebrafish | 3 Ensembl genome builds + 3 genome FASTA/index sets |
| Cas variants | SpCas9 **and** SaCas9 **and** Cas12a | 3 PAM engines + per-enzyme protospacer geometry + per-enzyme scoring caveats |
| Data strategy | Live Ensembl REST + server-side cache | Live API calls, cached in Redis/Postgres to stay fast & within rate limits |
| Off-target depth | Full-genome alignment search | Heavy: multi-GB indices per organism, async job queue, real server |
| Audience | Mixed, toggleable depth | "Beginner / Expert" toggle controlling inline explanation density |
| Deployment | Self-hosted / university server | Real Linux box w/ disk + RAM; Docker Compose, no free-tier constraints |
| Auth | Optional accounts + saved designs | Postgres user store, JWT/OAuth, saved-design CRUD |

> **Honest scope flag.** You picked the most demanding option on every axis. That is buildable on a self-hosted box, but three items carry real cost and are called out explicitly below: (a) full-genome off-target search for **three** genomes (~8–10 GB of reference data, minutes-long jobs), (b) trustworthy on-target scoring exists mainly for **SpCas9** — SaCas9 and Cas12a get clearly-labelled approximations, and (c) Cas12a has different guide geometry (5′ PAM, staggered cut) that the UI and scorer must treat as a first-class case, not a tweak of SpCas9.

---

## 1. Biology primer (the model the whole app is built on)

A CRISPR-Cas nuclease is an RNA-programmed pair of molecular scissors. Two pieces matter:

- **Protospacer** — the ~20 nt stretch of genomic DNA that the guide RNA (gRNA) base-pairs with. The guide's "spacer" sequence is the RNA copy of this. Cas9 cuts ~3 bp inside it (blunt cut); Cas12a cuts further out and leaves staggered ends.
- **PAM (Protospacer-Adjacent Motif)** — a short fixed DNA motif that must sit immediately next to the protospacer for the enzyme to bind and cut. The PAM is in the genome, *not* in the guide. No PAM → no cut. This is the single most important constraint on where you can target.

| Enzyme | PAM | PAM location | Spacer length | Cut |
|---|---|---|---|---|
| SpCas9 | 5′-NGG-3′ | 3′ (downstream) of protospacer | 20 nt | Blunt, ~3 bp upstream of PAM |
| SaCas9 | 5′-NNGRRT-3′ | 3′ (downstream) | 21–22 nt | Blunt |
| Cas12a (Cpf1) | 5′-TTTV-3′ | 5′ (upstream) of protospacer | ~23 nt | Staggered, distal |

Two scores describe a candidate guide:

1. **On-target efficiency** — how likely *this* guide is to actually cut its intended site. Driven by sequence features (GC content, nucleotides at specific positions, secondary structure). Predicted by trained models.
2. **Off-target risk** — how many *other* sites in the genome the guide could also cut, because Cas tolerates some mismatches between guide and DNA (especially outside the PAM-proximal "seed" region). Estimated by searching the genome for near-matches and scoring each by a mismatch-penalty model.

Everything the app does is in service of: *find legal PAM sites in a gene → extract the adjacent protospacers → score each for on-target efficiency → search the genome for off-targets and score the risk → show it clearly with the biology explained.*

---

## 2. Scientific methods & citations (verified via PubMed)

These are the published methods the scoring will implement or approximate. Each is labelled **faithful implementation** vs **teaching approximation** so nothing is oversold.

### On-target efficiency
- **Doench et al. 2016, "Rule Set 2" / Azimuth.** *Nature Biotechnology* 34(2):184–191. DOI: [10.1038/nbt.3437](https://doi.org/10.1038/nbt.3437). Gradient-boosted model on position-specific sequence features. The standard for **SpCas9 (NGG)** in human/mouse. → We use the published Azimuth model where licensing/port allows; otherwise a documented feature-based reimplementation, clearly labelled.
- **Moreno-Mateos et al. 2015, "CRISPRscan."** *Nature Methods* 12(10):982–988. DOI: [10.1038/nmeth.3543](https://doi.org/10.1038/nmeth.3543). Trained on **zebrafish in-vivo** activity — directly relevant to your zebrafish requirement, where Rule Set 2 (mammalian cell-line data) is a poorer fit. We will prefer CRISPRscan for zebrafish and note the organism-specificity in the UI.
- **SaCas9 / Cas12a:** no model as well-validated as the above. v1 ships a **transparent, clearly-labelled heuristic** (GC window, homopolymer/poly-T penalties, PAM-proximal composition) and explicitly tells the user it is a teaching approximation, not a validated predictor. (DeepCpf1-style models are a documented v1.x upgrade path; citation locked when implemented.)

### Off-target risk
- **CFD (Cutting Frequency Determination) score** — from the same Doench et al. 2016 paper ([10.1038/nbt.3437](https://doi.org/10.1038/nbt.3437)). Per-position, per-mismatch penalty matrix; product of penalties gives a 0–1 cut-likelihood for each candidate off-target. → **Faithful implementation** for SpCas9.
- **MIT specificity score** — Hsu et al. 2013, *Nature Biotechnology* 31(9):827–832. DOI: [10.1038/nbt.2647](https://doi.org/10.1038/nbt.2647). Aggregate 0–100 guide-level specificity from mismatch position/distribution. → **Faithful implementation** for SpCas9.

### Full-genome off-target search
- **Cas-OFFinder** — Bae, Park & Kim 2014, *Bioinformatics* 30(10):1473–1475. DOI: [10.1093/bioinformatics/btu048](https://doi.org/10.1093/bioinformatics/btu048). PAM-aware, mismatch-tolerant, not limited by mismatch count, supports arbitrary PAMs (so it covers all three enzymes). → We run Cas-OFFinder against the per-organism genome to enumerate candidate off-targets, then score each hit with CFD/MIT.

### Data sources
- **Ensembl REST API** — gene models, transcripts, exon coordinates, genomic sequence. https://rest.ensembl.org . Cite: Ensembl REST API (Yates et al.) + current Ensembl release used.
- **MyGene.info** — fast symbol/alias → gene-ID resolution for autocomplete. https://mygene.info . Cite: Xin et al., *Genome Biology* 2016.

> **Honesty guardrail, restated for the UI.** On/off-target scores are *predictions from models trained on specific datasets and enzymes*. They guide experimental choices; they do not guarantee outcomes and are **not clinical**. Cross-enzyme and cross-organism use degrades model validity, and the app will say so at the point of use.

---

## 3. Milestone roadmap

Each milestone is independently demoable and annotated with the biology it implements.

### M0 — Repo & infrastructure scaffolding
Monorepo, Docker Compose (api, worker, web, postgres, redis), CI lint/test, license, README, CONTRIBUTING. *Biology: none — plumbing.*

### M1 — Data layer (gene → transcript → exon → sequence)
Gene search autocomplete (MyGene.info) and gene/transcript/exon retrieval + genomic sequence (Ensembl REST), for all 3 organisms, with Redis caching. *Biology: a gene is transcribed into one or more transcripts; exons are the retained coding/UTR segments. You almost always want to cut in an early, shared, coding exon so a frameshift knocks out the protein — so the app must know exon structure before it can advise where to target.*

### M2 — Guide generation (PAM finding + protospacer extraction)
Per-enzyme PAM engines (SpCas9 NGG, SaCas9 NNGRRT, Cas12a TTTV), scanning **both strands**, extracting the correctly-oriented protospacer and predicted cut site. *Biology: implements the PAM constraint and per-enzyme guide geometry from §1 — the core rule that determines where editing is even possible.*

### M3 — On-target scoring
Azimuth/Rule Set 2 for SpCas9 (human/mouse), CRISPRscan for zebrafish, labelled heuristics for SaCas9/Cas12a. *Biology: not every guide cuts equally well; sequence features predict efficiency. Teaches why guide choice ≠ random PAM choice.*

### M4 — Off-target analysis (the heavy one)
Async job queue → Cas-OFFinder genome search → CFD per-site + MIT guide-level scores → ranked risk table. *Biology: Cas tolerates mismatches, especially outside the PAM-proximal seed; unintended cuts elsewhere are the central safety concern. Teaches the seed concept and why specificity ≠ efficiency.*

### M5 — Genomic visualization
Exon/intron track with guides mapped to position, strand, and score (igv.js evaluated; custom D3/SVG track as the likely primary for full control of the teaching overlays). *Biology: makes "where in the gene does this guide land, and is that a good place?" visible and interactive.*

### M6 — Educational layer
Beginner/Expert toggle; inline explainers on PAM, seed region, exon choice, score meaning; a fuller docs/methods page with the citations above. *Biology: the whole point — every number is explained.*

### M7 — Accounts & saved designs
Optional auth (email + OAuth), saved guide sets, shareable read-only links. *Biology: none — lets users return to designs.*

### M8 — UI polish & deployment
Design-system pass, loading/empty/error states, accessibility, Docker Compose deploy to the self-hosted box, OpenAPI docs published. *Biology: none — production readiness.*

---

## 4. Architecture

See the rendered diagram in chat. Summary:

- **Frontend** — React + TypeScript + Vite, Tailwind-based design system, TanStack Query for server state, D3/igv.js for the genome track.
- **API** — FastAPI (Python), Pydantic models, auto OpenAPI docs. Synchronous endpoints for fast work (search, gene fetch, guide generation, on-target scoring); enqueues slow off-target jobs.
- **Worker** — background worker (arq/Celery) that runs Cas-OFFinder against the genome and scores hits. Keeps multi-minute searches off the request path.
- **Redis** — dual role: cache for Ensembl/MyGene responses + on-target results, and broker/result store for the job queue.
- **PostgreSQL** — users and saved designs (relational, needs auth + integrity → chosen over SQLite, which we'd only use for a throwaway MVP).
- **Reference-data volume** — per-organism genome FASTA + Cas-OFFinder-ready files + enzyme PAM definitions. Mounted read-only into the worker.
- **External** — Ensembl REST + MyGene.info (cached).

### Storage justification
Postgres (not SQLite) because v1 has authenticated users and saved designs that need concurrent writes, referential integrity, and room to grow; SQLite would be the choice only for a stateless MVP, which you ruled out. Redis because both needs — API-response caching and a job broker — are exactly what it's best at, avoiding a second dependency. Genome references live on a disk volume, never in the DB, because they're large static blobs read by the worker.

### Proposed endpoint contracts (v1)

| Method | Path | Purpose | Sync/async |
|---|---|---|---|
| GET | `/api/genes/search?q=&organism=` | Autocomplete (MyGene.info) | sync |
| GET | `/api/genes/{gene_id}?organism=` | Gene info + transcripts | sync |
| GET | `/api/transcripts/{transcript_id}` | Exon structure + sequence | sync |
| POST | `/api/guides/generate` | PAM sites + protospacers + on-target scores | sync |
| POST | `/api/offtargets/jobs` | Start full-genome off-target search | async → `job_id` |
| GET | `/api/offtargets/jobs/{job_id}` | Job status + CFD/MIT results | sync (poll) |
| POST | `/api/auth/register` · `/login` · `/oauth/*` | Auth | sync |
| GET | `/api/me` | Current user | sync |
| GET/POST/DELETE | `/api/designs` · `/api/designs/{id}` | Saved-design CRUD (auth) | sync |
| GET | `/api/share/{token}` | Read-only shared design | sync |

`POST /api/guides/generate` request (draft):
```json
{ "organism": "human", "enzyme": "SpCas9",
  "transcript_id": "ENST00000357654",
  "region": {"type": "exon", "exon_rank": 2},
  "filters": {"min_on_target": 0.5, "max_poly_t": true} }
```
Response: array of guides with `sequence`, `pam`, `strand`, `genomic_start/end`, `cut_site`, `on_target_score`, `on_target_method`, and an `offtarget_job` hint.

---

## 5. Design direction

See the rendered main-screen mockup in chat. Direction in words:

- **Aesthetic:** clean, scientific-but-approachable. Lots of whitespace, one calm accent, data-dense results that stay scannable.
- **Color system:** near-white/neutral canvas; a single teal-leaning primary for actions; a semantic scale for scores (green = favourable, amber = caution, red = risk) used *consistently* for both on- and off-target. No rainbow.
- **Typography:** a humanist sans for UI (e.g. Inter) + a monospace (e.g. JetBrains Mono) for all nucleotide sequences, so A/C/G/T align and PAMs can be highlighted in-line.
- **Layout:** left = gene/region context + exon track; right = ranked guide cards/table. Score chips, strand indicators, and a one-click "explain this" affordance everywhere.
- **States:** deliberate loading skeletons (off-target jobs run for minutes), empty state that teaches, and human error messages (e.g. "No NGG PAMs found in this exon — try a different exon or enzyme").

---

## 6. What I need from you to proceed

1. **Approve or adjust** the milestone order and the architecture.
2. **React to the mockup** — color/type/layout direction.
3. Confirm the **off-target staging**: ship M1–M3 + visualization first with off-target as a clearly-marked async feature, or block on full off-target before any release? (I recommend the former so you have a working teaching tool early.)

Once you approve, I'll start at **M0** and build incrementally with typed, tested, commented, logically-committed code.

# Benchmarking methodology (planned)

> Status: **methodology defined; results not yet generated.** This file is
> honest about what has and hasn't been run. Do not cite numbers here until the
> results tables below are filled by running `scripts/benchmark.py` (planned).

## Goal
Characterize how the scores in this project relate to each other and to public
data — *without overclaiming predictive accuracy*.

## Datasets (public, downloadable, small enough for a laptop)
- **Doench et al. 2016** on-target activity (Rule Set 2 training data),
  doi:10.1038/nbt.3437 — supplementary tables.
- **Moreno-Mateos et al. 2015** CRISPRscan zebrafish activity,
  doi:10.1038/nmeth.3543.
- **Haeussler et al. 2016** guide efficiency comparison (CRISPOR),
  doi:10.1186/s13059-016-1012-2 — useful cross-tool reference.

Each dataset is a CSV of guides with measured activity; a few MB, no genome
download required.

## Metrics
1. **Runtime** — wall-clock per 1,000 guides for each scorer (heuristic, CGQS;
   MIT/CFD on synthetic off-target sets).
2. **Ranking agreement** — Spearman correlation between scorers over the same
   guide set (are they ordering guides similarly?).
3. **Agreement with measured activity** — Spearman/AUC of `heuristic_v1` and the
   on-target component vs measured efficiency (labelled clearly as *correlation*,
   not proof of accuracy).
4. **Sensitivity/specificity** — only where a dataset provides binary
   high/low-activity labels; reported with confidence intervals.
5. **Reproducibility** — fixed random seed; pinned dataset versions; expected
   outputs committed under `docs/benchmark_results/`.

## Procedure (to implement in `scripts/benchmark.py`)
1. Download + cache datasets (checksum-verified).
2. Score every guide with each method.
3. Compute metrics; write tables (`.md`/`.csv`) and plots (matplotlib `.png`).
4. Commit results + the exact command and seed used.

## Honest expectations
- `heuristic_v1` is expected to correlate *modestly* with measured activity —
  worse than the trained Azimuth/CRISPRscan models. That is the point: the
  benchmark should make the gap visible and motivate integrating the real models.
- CGQS is a ranking aggregate; benchmarking will report ranking behaviour, not a
  claim of biological accuracy.

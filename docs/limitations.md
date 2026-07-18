# Limitations & honest scope

Stating limitations plainly is part of the scientific credibility of this
project. None of the scores here are clinical or a substitute for experimental
validation.

## Scoring
- **On-target (`heuristic_v1`)** is a transparent teaching heuristic with
  interpretable — not fitted — weights. It is not the validated Azimuth/Rule
  Set 2 or CRISPRscan model.
- **CGQS (`CGQS_v1`)** is an original educational aggregate. Its weights are
  chosen for pedagogical clarity, its components partially correlate (GC also
  feeds on-target), and it has **not** been benchmarked against measured editing
  outcomes.
- **Off-target CFD** is inert until the Doench 2016 penalty matrix file is
  supplied; until then specificity uses the MIT score only.

## Organisms & enzymes
- Data supports human, mouse, and zebrafish (Ensembl), but on/off-target models
  are best validated for **human/mouse SpCas9**.
- **SaCas9** and **Cas12a** reuse the SpCas9-oriented heuristic and are labelled
  as unvalidated approximations. Cas12a's staggered cut is modelled only
  approximately.

## Off-target search
- The bundled `BruteForceSearcher` only searches sequences you supply, so it
  **under-counts** genome-wide risk by design.
- True genome-wide search needs the Cas-OFFinder binary and multi-GB per-organism
  indices, run in the async worker — not feasible on free hosting tiers.

## Prediction uncertainty & training bias
- All models are trained/derived from specific cell types, delivery methods, and
  assays; predictions transfer imperfectly to new contexts.
- Chromatin state, methylation, and secondary structure are not modelled.

## Product scope
- No authentication or persistent saved designs yet (planned, M7); async jobs are
  stored in memory and lost on restart.
- The frontend is a functional single-screen skeleton pending the M5/M8 UI work.

## Not for clinical use
Outputs guide *learning and experimental prioritization*. They do not guarantee
editing outcomes and must not be used for clinical or diagnostic decisions.

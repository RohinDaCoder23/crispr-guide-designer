# Algorithms & scoring methods

Every method used in CRISPR Guide Designer is documented here with a consistent
transparency block: **Purpose · Citation · Inputs · Outputs · Complexity ·
Assumptions · Limitations · Validation status**. Nothing here is presented as
more validated than it is.

Legend for **Validation status**:
- ✅ *Faithful* — implements a published method as specified.
- 🟡 *Heuristic* — a transparent teaching approximation, not fitted/validated.
- 🔵 *Interface* — implemented and tested, but depends on external data/binaries
  to run at full scope.

---

## 1. PAM finding & protospacer extraction
`backend/app/core/pam.py`

- **Purpose.** Locate every site an enzyme can target on both strands and extract
  the candidate guide.
- **Citation.** PAM/geometry: Jinek 2012 (SpCas9, doi:10.1126/science.1225829);
  Ran 2015 (SaCas9, doi:10.1038/nature14299); Zetsche 2015 (Cas12a,
  doi:10.1016/j.cell.2015.09.038).
- **Inputs.** DNA string; `Enzyme`; optional genomic offset + chromosome.
- **Outputs.** List of `Guide` (protospacer, PAM, strand, start/end, cut site,
  optional genomic coordinates).
- **Complexity.** O(n · p) for sequence length n and PAM length p (linear scan
  each strand).
- **Assumptions.** Input is unambiguous A/C/G/T; canonical spacer length per
  enzyme; blunt cut 3 bp from PAM for Cas9; approximate staggered cut for Cas12a.
- **Limitations.** Does not model chromatin, methylation, or non-canonical PAMs.
- **Validation status.** ✅ Faithful for the geometric definition; unit-tested
  with hand-computed cases (`tests/test_pam.py`).

## 2. On-target efficiency — `heuristic_v1`
`backend/app/core/ontarget.py`

- **Purpose.** Estimate cutting efficiency from sequence features.
- **Citation (determinants).** Doench 2016 Rule Set 2 (doi:10.1038/nbt.3437);
  Moreno-Mateos 2015 CRISPRscan (doi:10.1038/nmeth.3543); Wang 2014
  (doi:10.1126/science.1246981).
- **Inputs.** Protospacer; enzyme.
- **Outputs.** Score in [0, 1]; method label; per-term feature breakdown.
- **Complexity.** O(L) in protospacer length.
- **Assumptions.** GC ~40-60% favourable; poly-T terminates transcription;
  G-rich/A-poor slightly better (in-vivo); homopolymers destabilizing.
- **Limitations.** Interpretable weights are **not** fitted to activity data;
  qualitative only.
- **Validation status.** 🟡 Heuristic. The faithful Azimuth/CRISPRscan models are
  a planned upgrade and will be reported under their own method labels.

## 3. Off-target enumeration
`backend/app/core/search.py`

- **Purpose.** Find genomic sites within a mismatch budget of a guide, adjacent
  to a valid PAM.
- **Citation.** Cas-OFFinder: Bae 2014 (doi:10.1093/bioinformatics/btu048).
- **Inputs.** Guide protospacer; enzyme; max mismatches; reference sequence(s) or
  genome indices.
- **Outputs.** `OffTargetHit` list (locus, strand, sequence, mismatch positions).
- **Complexity.** BruteForce: O(Σ nᵢ) over supplied references. Genome-wide
  (Cas-OFFinder) depends on index + budget.
- **Assumptions.** Same spacer length; PAM required at each candidate.
- **Limitations.** `BruteForceSearcher` only sees supplied sequences;
  genome-wide search needs the Cas-OFFinder binary + multi-GB indices.
- **Validation status.** ✅ Faithful (brute force, unit-tested) · 🔵 Interface
  (`CasOffinderSearcher` needs external binary/data).

## 4. Off-target scoring — CFD & MIT specificity
`backend/app/core/offtarget.py`

- **Purpose.** Score how likely each off-target is cut (CFD) and summarize
  guide-level specificity (MIT).
- **Citation.** CFD: Doench 2016 (doi:10.1038/nbt.3437). MIT: Hsu 2013
  (doi:10.1038/nbt.2647).
- **Inputs.** Mismatch positions per hit; (for CFD) a penalty matrix.
- **Outputs.** Per-hit CFD/MIT scores; aggregate MIT specificity 0-100.
- **Complexity.** O(#hits · L).
- **Assumptions.** Position-dependent mismatch penalties (Hsu weights); CFD
  penalties multiply independently.
- **Limitations.** SpCas9-derived; CFD inert until the penalty matrix file is
  supplied (not bundled). Predictions ≠ measured off-targets.
- **Validation status.** ✅ Faithful for MIT (weights implemented, tested);
  🔵 Interface for CFD (structure implemented; matrix required).

## 5. Composite Guide Quality Score — `CGQS_v1` (original)
`backend/app/core/composite.py`

- **Purpose.** A single, transparent, **educational** 0-1 score that combines the
  axes above with justified weights and emits plain-language reasons, so learners
  compare guides without juggling several scales.
- **Citation.** Novel to this project; components cite the papers above.
- **Formula.**
  `CGQS = 0.45·on-target + 0.25·specificity + 0.20·GC-stability + 0.10·sequence-quality`.
  When no off-target search has run, the 0.25 is redistributed proportionally
  across the other three and `offtarget_included = false` is flagged.
- **Component rationale.**
  - *On-target (0.45)* — a guide that doesn't cut is useless; primary factor.
  - *Specificity (0.25)* — unintended cuts are the main safety concern.
  - *GC stability (0.20)* — duplex stability; peaks ~50% GC.
  - *Sequence quality (0.10)* — poly-T/homopolymer usability once ordered.
- **Inputs.** Protospacer; on-target [0,1]; optional specificity [0,1].
- **Outputs.** Score; grade (High ≥0.70 / Moderate ≥0.50 / Low); components;
  applied weights; reasons; disclaimer.
- **Complexity.** O(L).
- **Assumptions.** Weights are round and interpretable, chosen for pedagogical
  clarity, **not** fitted to outcome data.
- **Limitations.** Components partially correlate (GC also feeds on-target), so
  CGQS is a didactic aggregate, not four independent signals, and **not** a
  validated predictor. This is stated in the API response `disclaimer`.
- **Validation status.** 🟡 Heuristic (original, transparent, documented). A
  benchmark of CGQS ranking vs published scores is planned — see
  [benchmark.md](benchmark.md) (methodology stub).

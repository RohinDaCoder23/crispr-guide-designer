# The biology behind CRISPR Guide Designer

Each concept below follows the same four-part structure: **What is this? · Why
does it matter? · How is it calculated/determined? · What are the limitations?**
This mirrors the in-app explanations (beginner/expert toggle).

---

## DNA, strands, and reverse complement

- **What.** DNA is a sequence over four letters (A, C, G, T). It is
  double-stranded: each A pairs with T, each C with G. The two strands run in
  opposite directions (antiparallel).
- **Why.** A guide can target either strand, so any tool must search both. The
  "reverse complement" is how we read the opposite strand.
- **How.** Reverse complement = complement each base (A↔T, C↔G) then reverse the
  string. `5'-ACG-3'` → `5'-CGT-3'`.
- **Limitations.** Real genomes also contain ambiguity codes (N) and repeats;
  this tool requires clean A/C/G/T input for the sequence being scanned.

## PAM (Protospacer-Adjacent Motif)

- **What.** A short, fixed DNA motif that must sit immediately next to the target
  for the Cas enzyme to bind and cut.
- **Why.** No PAM, no cut. It is the single biggest constraint on *where* you can
  edit. Different enzymes recognize different PAMs.
- **How.** We scan for the enzyme's PAM using IUPAC matching (N = any base,
  R = A/G, V = A/C/G). SpCas9 = `NGG`, SaCas9 = `NNGRRT`, Cas12a = `TTTV`.
- **Limitations.** PAM presence permits but does not guarantee efficient cutting;
  that's what the efficiency score estimates.

## Protospacer and guide RNA

- **What.** The protospacer is the ~20 nt DNA stretch adjacent to the PAM. The
  guide RNA (spacer) is essentially an RNA copy of it, and it's what you order.
- **Why.** Choosing the protospacer is choosing where and how well you edit.
- **How.** For a 3' PAM enzyme (SpCas9/SaCas9) the protospacer is the N bases
  immediately 5' of the PAM; for Cas12a (5' PAM) it's immediately 3' of the PAM.
- **Limitations.** Spacer length and exact geometry differ by enzyme (20 nt for
  SpCas9, ~21 for SaCas9, ~23 for Cas12a).

## Seed region

- **What.** The ~10-12 nt of the protospacer closest to the PAM.
- **Why.** Mismatches in the seed are much less tolerated than distal ones, so
  the seed dominates specificity — a guide that matches an off-target site in the
  seed is more dangerous.
- **How.** Off-target scoring weights mismatches by position (see MIT/CFD in
  [algorithms.md](algorithms.md)); PAM-proximal positions carry higher penalties.
- **Limitations.** The seed is a useful simplification, not a hard boundary;
  tolerance varies with sequence context.

## GC content

- **What.** The fraction of G or C bases in the protospacer.
- **Why.** GC sets how tightly the guide:DNA duplex binds. Too low → unstable;
  too high → can reduce activity and cause secondary structure.
- **How.** `GC = (#G + #C) / length`. The app rewards ~40-60%.
- **Limitations.** GC is a coarse proxy; position and neighbor effects also
  matter and are only partly captured.

## On-target efficiency

- **What.** A prediction of how well a guide cuts its intended site.
- **Why.** A guide that binds a legal PAM but cuts poorly wastes an experiment.
- **How.** Gold-standard models (Doench Rule Set 2/Azimuth; CRISPRscan) are
  trained on measured activity. This build ships a transparent heuristic
  (`heuristic_v1`) capturing published determinants; see
  [algorithms.md](algorithms.md).
- **Limitations.** The heuristic is illustrative, not validated. Real models are
  enzyme- and cell-type-specific.

## Off-targets and specificity

- **What.** Other genomic sites similar enough that the guide might also cut
  them.
- **Why.** Off-target cuts are the central safety and data-interpretation
  concern.
- **How.** Enumerate near-matches (mismatch search / Cas-OFFinder), then score
  each with CFD (Doench 2016) and aggregate to an MIT specificity score
  (Hsu 2013); see [algorithms.md](algorithms.md).
- **Limitations.** Predictions ≠ measured off-targets. True genome-wide search
  needs the whole genome; a limited reference under-counts risk.

## Enzymes: SpCas9, SaCas9, Cas12a

- **What.** Three CRISPR nucleases with different PAMs and cut styles.
- **Why.** PAM availability and cut geometry decide which enzyme can target a
  given site. Cas12a's 5' PAM and staggered cut make it a useful contrast.
- **How.** Encoded as a data table (PAM, side, spacer length, cut offset) in
  `backend/app/core/enzymes.py`.
- **Limitations.** On/off-target models are best validated for SpCas9; SaCas9 and
  Cas12a scores here are labelled teaching approximations.

## Why guide position in a gene matters

- **What.** Where in the gene a guide cuts (which exon) changes the effect.
- **Why.** To knock out a protein you usually cut in an early, shared coding exon
  so a frameshift disrupts the whole product; late exons may spare function.
- **How.** The app fetches exon structure (Ensembl) and maps guides onto it.
- **Limitations.** Isoform choice, functional domains, and NMD rules complicate
  the "earlier is better" heuristic.

// CRISPR nuclease ("Cas") definitions — port of backend/app/core/enzymes.py.
//
// Each enzyme is described by the few parameters that fully determine where it
// can cut and how a candidate guide is laid out relative to its PAM. Keeping
// this as data means adding a new enzyme later is a one-line table entry.
//
// PAM (Protospacer-Adjacent Motif): a short fixed DNA motif that must sit next
// to the ~20 nt protospacer for the enzyme to bind and cut. It is in the genome,
// not the guide RNA. No PAM -> no cut.
//
// pam_side: SpCas9/SaCas9 read a PAM 3' (downstream) of the protospacer;
// Cas12a (Cpf1) reads a PAM 5' (upstream).
//
// cut_offset_from_pam: where the double-strand break falls, as nucleotides into
// the protospacer measured from the PAM-proximal end.
//
// References: Jinek 2012 (SpCas9 NGG); Ran 2015 (SaCas9 NNGRRT); Zetsche 2015
// (Cas12a TTTV, staggered distal cut).

export const ENZYMES = {
  SpCas9: {
    key: "SpCas9",
    displayName: "SpCas9 (S. pyogenes)",
    pam: "NGG",
    pamSide: "3prime",
    spacerLength: 20,
    cutOffsetFromPam: 3, // blunt cut ~3 bp 5' of the PAM
    staggeredCut: false,
    onTargetNote:
      "On-target models (Doench 2016 Rule Set 2; Moreno-Mateos 2015 CRISPRscan) " +
      "are best validated for SpCas9.",
  },
  SaCas9: {
    key: "SaCas9",
    displayName: "SaCas9 (S. aureus)",
    pam: "NNGRRT",
    pamSide: "3prime",
    spacerLength: 21,
    cutOffsetFromPam: 3,
    staggeredCut: false,
    onTargetNote:
      "No on-target model as well validated as SpCas9's exists for SaCas9; " +
      "scores here are a labelled teaching heuristic.",
  },
  Cas12a: {
    key: "Cas12a",
    displayName: "Cas12a / Cpf1 (e.g. AsCas12a)",
    pam: "TTTV",
    pamSide: "5prime",
    spacerLength: 23,
    cutOffsetFromPam: 18, // staggered cut PAM-distal; approximate top-strand pos
    staggeredCut: true,
    onTargetNote:
      "Cas12a uses a 5' T-rich PAM and a staggered cut. On-target scores here " +
      "are a labelled teaching heuristic, not a validated Cas12a model.",
  },
};

/** PAM length for an enzyme record. */
export function pamLength(enzyme) {
  return enzyme.pam.length;
}

/** Look up an enzyme by key, throwing a clear error for unknown values. */
export function getEnzyme(key) {
  const e = ENZYMES[key];
  if (!e) {
    throw new Error(`Unknown enzyme ${JSON.stringify(key)}. Available: ${Object.keys(ENZYMES).join(", ")}`);
  }
  return e;
}

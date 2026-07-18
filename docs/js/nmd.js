// Nonsense-Mediated Decay (NMD) prediction engine — the unique layer of NMDesign.
// ---------------------------------------------------------------------------
// The problem it solves
// ---------------------
// A CRISPR "knockout" guide usually works by cutting an exon; error-prone repair
// (NHEJ) then leaves a small insertion/deletion (indel). If that indel is not a
// multiple of 3 it shifts the reading frame, and the shifted frame soon hits a
// premature termination codon (PTC). The intended consequence is that the cell's
// mRNA-surveillance pathway, Nonsense-Mediated Decay, recognises the PTC and
// degrades the transcript — so no protein is made. That is a *clean* knockout.
//
// But NMD does not fire on every PTC. The dominant (EJC-dependent) rule is the
// "50-55 nt rule": a stop codon triggers NMD only if it lies MORE THAN ~50 nt
// UPSTREAM of the last exon-exon junction. A PTC in the last exon, or within
// ~50 nt of the final junction, ESCAPES NMD — the transcript survives and can be
// translated into a truncated, potentially still-functional or dominant-negative
// protein. That is a well-documented reason CRISPR knockouts silently fail.
//
// Mainstream guide designers (CHOPCHOP, CRISPOR, Benchling) score cutting
// efficiency and off-target risk but do NOT model this downstream outcome. This
// engine does: for each guide it models the frameshift, finds the resulting PTC,
// and applies the 50-nt rule to classify the guide as NMD-triggering (clean KO)
// vs NMD-escape (KO may fail).
//
// References
// ----------
// - Nagy & Maquat 1998, TIBS 23:198 — the 50-55 nt boundary rule.
// - Lykke-Andersen & Jensen 2015, Nat Rev Mol Cell Biol 16:665 — NMD mechanism.
// - Popp & Maquat 2016, Cell 165:1319 — PTC recognition, last-exon escape.
// - Lindeboom et al. 2016, Nat Genet 48:1112 — rules governing NMD efficacy of
//   PTCs (last-exon and ~50 nt / start-proximal escape) genome-wide.
//
// All coordinates are 0-based indices into the mature mRNA the user supplies.
// Exon lengths describe that mRNA (UTRs included), so junction positions,
// cut sites, the CDS, and predicted PTCs all live in one coordinate system.

const STOP_CODONS = new Set(["TAA", "TAG", "TGA"]);

// Distance (nt) upstream of the last exon-exon junction inside which a PTC
// escapes NMD. The literature range is ~50-55 nt; 50 is the common design cutoff.
export const NMD_BOUNDARY_NT = 50;

// A PTC within this many nt of the start codon may be rescued by translation
// reinitiation and can escape NMD (start-proximal escape).
export const AUG_PROXIMAL_NT = 150;

/** Cumulative exon-exon junction positions (mRNA coords of each downstream exon's
 *  first base), excluding the transcript end. Single-exon -> []. */
export function junctionsFromExonLengths(exonLengths) {
  const junctions = [];
  let acc = 0;
  for (let i = 0; i < exonLengths.length - 1; i++) {
    acc += exonLengths[i];
    junctions.push(acc);
  }
  return junctions;
}

/** 1-based exon number containing an mRNA position (or null if out of range). */
export function exonForPosition(pos, exonLengths) {
  let acc = 0;
  for (let i = 0; i < exonLengths.length; i++) {
    acc += exonLengths[i];
    if (pos < acc) return i + 1;
  }
  return null;
}

/** In-frame first stop from `start` in `seq`. Returns the 0-based index of the
 *  stop codon's first base, or null if translation runs off the end. */
export function firstStopIndex(seq, start) {
  for (let i = start; i + 3 <= seq.length; i += 3) {
    if (STOP_CODONS.has(seq.slice(i, i + 3))) return i;
  }
  return null;
}

/** The transcript's normal stop codon: the first in-frame stop from cdsStart in
 *  the unedited mRNA. */
export function findNormalStop(mrna, cdsStart) {
  return firstStopIndex(mrna, cdsStart);
}

/** Build a transcript model from raw inputs, validating exon lengths and CDS. */
export function buildTranscript({ mrna, exonLengths, cdsStart }) {
  const seq = mrna.replace(/\s+/g, "").toUpperCase();
  const lens = exonLengths && exonLengths.length ? exonLengths.slice() : [seq.length];
  const total = lens.reduce((a, b) => a + b, 0);
  if (total !== seq.length) {
    throw new Error(
      `Exon lengths sum to ${total} but the sequence is ${seq.length} nt. They must match.`,
    );
  }
  const singleExon = lens.length === 1;
  const junctions = junctionsFromExonLengths(lens);
  const lastJunction = junctions.length ? junctions[junctions.length - 1] : null;
  const normalStop = findNormalStop(seq, cdsStart);
  return {
    mrna: seq,
    exonLengths: lens,
    cdsStart,
    singleExon,
    junctions,
    lastJunction,
    normalStop,
    length: seq.length,
  };
}

/** Model a single-nucleotide frameshift edit at `cut` and return the resulting
 *  PTC position in ORIGINAL mRNA coordinates (or null if none appears).
 *  mode "del1" deletes mrna[cut]; mode "ins1" duplicates mrna[cut] (a common
 *  slippage insertion). The inserted base only affects the boundary codon; the
 *  PTC is determined by the shifted frame over existing downstream sequence. */
export function frameshiftPtc(mrna, cdsStart, cut, mode) {
  let edited;
  if (mode === "del1") {
    edited = mrna.slice(0, cut) + mrna.slice(cut + 1);
  } else {
    // ins1: duplicate the base at the cut (deterministic, biologically plausible)
    edited = mrna.slice(0, cut) + mrna[cut] + mrna.slice(cut);
  }
  const stopEdited = firstStopIndex(edited, cdsStart);
  if (stopEdited === null) return null;
  // Map the edited stop index back to original mRNA coordinates.
  if (mode === "del1") return stopEdited >= cut ? stopEdited + 1 : stopEdited;
  return stopEdited >= cut + 1 ? stopEdited - 1 : stopEdited;
}

/** Classify a PTC position against the 50-nt last-junction rule.
 *  Returns { triggersNmd, rule } where rule names the governing biology. */
export function classifyPtc(ptcPos, transcript) {
  const { singleExon, lastJunction } = transcript;
  if (ptcPos === null) return { triggersNmd: false, rule: "no-ptc" };
  if (singleExon || lastJunction === null)
    return { triggersNmd: false, rule: "single-exon" };
  if (ptcPos >= lastJunction) return { triggersNmd: false, rule: "last-exon" };
  const distance = lastJunction - ptcPos;
  if (distance <= NMD_BOUNDARY_NT) return { triggersNmd: false, rule: "within-50nt" };
  return { triggersNmd: true, rule: "upstream-of-boundary" };
}

const RULE_TEXT = {
  "no-ptc": "the frameshifted reading frame finds no downstream stop — no PTC",
  "single-exon": "single-exon transcript has no downstream exon-junction complex to trigger NMD",
  "last-exon": "the premature stop falls in the last exon (no downstream junction)",
  "within-50nt": `the premature stop is within ${NMD_BOUNDARY_NT} nt of the last exon-exon junction`,
  "upstream-of-boundary": `the premature stop is >${NMD_BOUNDARY_NT} nt upstream of the last exon-exon junction`,
};

/**
 * Predict the NMD outcome of the knockout a guide would create.
 * @param {object} guide       A guide from pam.js (uses guide.cutSite, mRNA coord).
 * @param {object} transcript  From buildTranscript().
 * @returns {object} verdict, competence factor (0-1), PTC positions, reasons.
 */
export function predictNmd(guide, transcript) {
  const { mrna, cdsStart, normalStop, lastJunction, exonLengths } = transcript;
  const cut = guide.cutSite;
  const reasons = [];
  const exonOfCut = exonForPosition(cut, exonLengths);

  // Region check: KO logic only applies to a cut inside the coding sequence.
  if (cut < cdsStart) {
    reasons.push({ kind: "warn", text: "Cut lies in the 5' UTR — will not frameshift the protein." });
    return { verdict: "Non-coding", region: "5'UTR", triggersNmd: false, competence: 0.05,
      ptcDel1: null, ptcIns1: null, ptcRepresentative: null, distanceToLastJunction: null,
      exonOfCut, reasons };
  }
  if (normalStop !== null && cut > normalStop) {
    reasons.push({ kind: "warn", text: "Cut lies in the 3' UTR (past the normal stop) — no knockout." });
    return { verdict: "Non-coding", region: "3'UTR", triggersNmd: false, competence: 0.05,
      ptcDel1: null, ptcIns1: null, ptcRepresentative: null, distanceToLastJunction: null,
      exonOfCut, reasons };
  }

  // Model the two canonical out-of-frame indels.
  const ptcDel1 = frameshiftPtc(mrna, cdsStart, cut, "del1");
  const ptcIns1 = frameshiftPtc(mrna, cdsStart, cut, "ins1");
  const cDel = classifyPtc(ptcDel1, transcript);
  const cIns = classifyPtc(ptcIns1, transcript);

  let verdict;
  let triggersNmd;
  let competence;
  let ptcRepresentative;
  if (cDel.triggersNmd && cIns.triggersNmd) {
    verdict = "Triggers NMD";
    triggersNmd = true;
    competence = 1.0;
    ptcRepresentative = Math.max(ptcDel1, ptcIns1); // later PTC = closest call
  } else if (!cDel.triggersNmd && !cIns.triggersNmd) {
    verdict = "Escapes NMD";
    triggersNmd = false;
    competence = 0.15;
    ptcRepresentative = ptcDel1 ?? ptcIns1 ?? null;
  } else {
    verdict = "Frame-dependent";
    triggersNmd = "mixed";
    competence = 0.5;
    // Show the escaping frame's PTC (the risk case).
    ptcRepresentative = cDel.triggersNmd ? ptcIns1 : ptcDel1;
  }

  const distanceToLastJunction =
    lastJunction !== null && ptcRepresentative !== null ? lastJunction - ptcRepresentative : null;

  // Reasons ---------------------------------------------------------------
  if (verdict === "Triggers NMD") {
    reasons.push({ kind: "good", text: `Both +1 and -1 frameshifts place the premature stop where ${RULE_TEXT["upstream-of-boundary"]} — the transcript should be degraded (clean knockout).` });
  } else if (verdict === "Escapes NMD") {
    const rule = cDel.rule === "no-ptc" ? cIns.rule : cDel.rule;
    reasons.push({ kind: "warn", text: `The premature stop escapes surveillance: ${RULE_TEXT[rule]}. A truncated protein may still be made — the knockout can fail.` });
  } else {
    reasons.push({ kind: "warn", text: "Outcome is frame-dependent: one indel frame triggers NMD, the other escapes. Which one dominates is stochastic — treat as risky for a clean knockout." });
  }

  if (exonOfCut !== null) {
    reasons.push({ kind: "info", text: `Cut in exon ${exonOfCut} of ${exonLengths.length}.` });
  }
  if (ptcRepresentative !== null && distanceToLastJunction !== null) {
    const side = distanceToLastJunction > 0 ? `${distanceToLastJunction} nt upstream of` : `${-distanceToLastJunction} nt downstream of`;
    reasons.push({ kind: "info", text: `Predicted premature stop ~nt ${ptcRepresentative}, ${side} the last exon-exon junction (nt ${lastJunction}).` });
  }
  // Start-proximal reinitiation caveat.
  if (ptcRepresentative !== null && ptcRepresentative - cdsStart <= AUG_PROXIMAL_NT && triggersNmd === true) {
    reasons.push({ kind: "warn", text: `Premature stop is start-proximal (<${AUG_PROXIMAL_NT} nt from AUG); translation reinitiation can occasionally rescue it.` });
    competence = Math.min(competence, 0.85);
  }
  // In-frame indel caveat (always present, since ~1/3 of indels are in-frame).
  reasons.push({ kind: "info", text: "Note: in-frame indels (multiples of 3, ~1/3 of repair outcomes) would not frameshift and may leave a partly functional protein." });

  return {
    verdict,
    region: "CDS",
    triggersNmd,
    competence,
    ptcDel1,
    ptcIns1,
    ptcRepresentative,
    distanceToLastJunction,
    exonOfCut,
    reasons,
  };
}

/** Combined "Clean-KO" score: a guide is a good knockout guide only if it cuts
 *  efficiently AND the edit triggers NMD. onTarget and competence are 0-1. */
export function cleanKoScore(onTarget, competence) {
  const s = Math.max(0, Math.min(1, onTarget)) * Math.max(0, Math.min(1, competence));
  return Math.round(s * 1e4) / 1e4;
}

/** Grade a Clean-KO score for the UI. */
export function cleanKoGrade(score) {
  if (score >= 0.6) return "High";
  if (score >= 0.35) return "Moderate";
  return "Low";
}

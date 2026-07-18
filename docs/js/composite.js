// Composite Guide Quality Score (CGQS) — port of backend/app/core/composite.py.
//
// An original, transparent, EDUCATIONAL 0-1 ranking score that combines the
// published axes (on-target efficiency, off-target specificity, GC stability,
// sequence quality) with explicitly justified weights, and emits plain-language
// reasons so the number teaches biology. CGQS is NOT a validated predictor of
// editing outcomes — it is a didactic aggregate for ranking and explanation.
//
// Weights (all four present): on-target 0.45, specificity 0.25, GC 0.20,
// sequence quality 0.10. When no off-target search has run, specificity's weight
// is redistributed across the other three and offtargetIncluded is false.

import { gcContent, longestHomopolymer, maxPolyT } from "./sequence.js";

export const METHOD = "CGQS_v1";

export const W_ON_TARGET = 0.45;
export const W_SPECIFICITY = 0.25;
export const W_GC = 0.2;
export const W_SEQ_QUALITY = 0.1;

const DISCLAIMER =
  "CGQS is an educational aggregate for ranking/teaching, not a validated " +
  "predictor. Components partially correlate (GC also feeds on-target).";

function round(x, dp) {
  const f = 10 ** dp;
  return Math.round(x * f) / f;
}

/** 1.0 at 50% GC, falling to 0 by ~15% or ~85% GC (quadratic). */
export function gcStability(seq) {
  const dev = (gcContent(seq) - 0.5) / 0.35;
  return Math.max(0.0, 1.0 - dev * dev);
}

/** Usability score in [0,1]: penalizes poly-T terminators and homopolymers. */
export function sequenceQuality(seq) {
  let score = 1.0;
  const polyT = maxPolyT(seq);
  if (polyT >= 4) score -= 0.4 * (polyT - 3);
  const homo = longestHomopolymer(seq);
  if (homo >= 5) score -= 0.2 * (homo - 4);
  return Math.max(0.0, Math.min(1.0, score));
}

function grade(score) {
  if (score >= 0.7) return "High";
  if (score >= 0.5) return "Moderate";
  return "Low";
}

/** Build plain-language reasons describing why a guide scores as it does. */
export function explain(protospacer, onTarget, specificity) {
  const seq = protospacer.toUpperCase();
  const reasons = [];

  const gc = gcContent(seq);
  const gcPct = Math.round(gc * 100);
  if (gc >= 0.4 && gc <= 0.6) reasons.push({ kind: "good", text: `Balanced GC content (${gcPct}%)` });
  else if (gc < 0.4) reasons.push({ kind: "warn", text: `Low GC content (${gcPct}%) can weaken binding` });
  else reasons.push({ kind: "warn", text: `High GC content (${gcPct}%) can reduce activity` });

  const polyT = maxPolyT(seq);
  if (polyT >= 4) reasons.push({ kind: "warn", text: `Poly-T tract of ${polyT} may terminate transcription` });
  else reasons.push({ kind: "good", text: "No transcription-terminating poly-T tract" });

  const homo = longestHomopolymer(seq);
  if (homo >= 5) reasons.push({ kind: "warn", text: `Long homopolymer run (${homo}) is cloning-unfriendly` });

  if (onTarget >= 0.6) reasons.push({ kind: "good", text: `High predicted on-target efficiency (${onTarget.toFixed(2)})` });
  else if (onTarget >= 0.4) reasons.push({ kind: "info", text: `Moderate predicted on-target efficiency (${onTarget.toFixed(2)})` });
  else reasons.push({ kind: "warn", text: `Low predicted on-target efficiency (${onTarget.toFixed(2)})` });

  if (specificity === null || specificity === undefined)
    reasons.push({ kind: "info", text: "Off-target specificity not yet computed" });
  else if (specificity >= 0.8) reasons.push({ kind: "good", text: "Few likely off-target sites (high specificity)" });
  else if (specificity >= 0.5) reasons.push({ kind: "warn", text: "Some off-target risk (moderate specificity)" });
  else reasons.push({ kind: "warn", text: "High off-target risk (low specificity)" });

  return reasons;
}

/** Compute CGQS for one guide. `specificity` is MIT rescaled to [0,1] or null. */
export function compositeScore(protospacer, onTarget, specificity = null) {
  const seq = protospacer.toUpperCase();
  const gcS = gcStability(seq);
  const seqQ = sequenceQuality(seq);

  let weights;
  let components;
  let offtargetIncluded;

  if (specificity === null || specificity === undefined) {
    const total = W_ON_TARGET + W_GC + W_SEQ_QUALITY;
    weights = {
      on_target: W_ON_TARGET / total,
      gc_stability: W_GC / total,
      sequence_quality: W_SEQ_QUALITY / total,
    };
    components = { on_target: onTarget, gc_stability: gcS, sequence_quality: seqQ };
    offtargetIncluded = false;
  } else {
    weights = {
      on_target: W_ON_TARGET,
      specificity: W_SPECIFICITY,
      gc_stability: W_GC,
      sequence_quality: W_SEQ_QUALITY,
    };
    components = { on_target: onTarget, specificity, gc_stability: gcS, sequence_quality: seqQ };
    offtargetIncluded = true;
  }

  let score = 0.0;
  for (const k of Object.keys(weights)) score += weights[k] * components[k];
  score = round(Math.max(0.0, Math.min(1.0, score)), 4);

  const roundObj = (o) => Object.fromEntries(Object.entries(o).map(([k, v]) => [k, round(v, 4)]));

  return {
    score,
    grade: grade(score),
    offtargetIncluded,
    components: roundObj(components),
    weights: roundObj(weights),
    reasons: explain(seq, onTarget, specificity),
    method: METHOD,
    disclaimer: DISCLAIMER,
  };
}

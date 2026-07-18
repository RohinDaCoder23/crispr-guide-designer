// On-target efficiency scoring — port of backend/app/core/ontarget.py.
//
// The gold-standard predictors are trained ML models (Doench 2016 "Rule Set 2" /
// Azimuth; Moreno-Mateos 2015 CRISPRscan). Faithfully reproducing either needs
// their trained coefficient tables. Until those are wired in, this module is a
// TRANSPARENT, DOCUMENTED HEURISTIC, reported as method="heuristic_v1" — a
// teaching approximation, not a validated predictor. It sums interpretable terms:
//   1. GC content (extreme-low/high reduces activity; ~40-60% favourable)
//   2. Poly-T (TTTT+) Pol III terminators -> strong penalty
//   3. G-enrichment / A-depletion -> mild boost (Moreno-Mateos 2015)
//   4. Long homopolymer runs (>=5) -> penalty
// squashed to (0,1) with a logistic. `features` returns per-term contributions
// so the UI can explain the number.

import { gcContent, longestHomopolymer, maxPolyT } from "./sequence.js";

export const HEURISTIC_METHOD = "heuristic_v1";

function logistic(x) {
  return 1.0 / (1.0 + Math.exp(-x));
}

function round(x, dp) {
  const f = 10 ** dp;
  return Math.round(x * f) / f;
}

/** Return {score, features} for a protospacer under the v1 heuristic. */
export function heuristicScore(protospacer) {
  const seq = protospacer.toUpperCase();
  const n = seq.length;
  const gc = gcContent(seq);
  const polyT = maxPolyT(seq);
  const homo = longestHomopolymer(seq);
  const gFrac = n ? (seq.match(/G/g) || []).length / n : 0.0;
  const aFrac = n ? (seq.match(/A/g) || []).length / n : 0.0;

  // Centre GC at 0.5, penalize squared deviation (both extremes hurt).
  const gcTerm = -30.0 * (gc - 0.5) ** 2;
  // Poly-T terminator: harmless below 4, then a steep penalty.
  const polytTerm = polyT < 4 ? 0.0 : -1.5 * (polyT - 3);
  // G enrichment helps, A depletion helps (small weights).
  const compositionTerm = 1.2 * (gFrac - 0.25) - 1.2 * (aFrac - 0.25);
  // Long single-base runs are destabilizing / clone poorly.
  const homoTerm = homo < 5 ? 0.0 : -0.6 * (homo - 4);
  const intercept = 0.4;

  const logit = intercept + gcTerm + polytTerm + compositionTerm + homoTerm;
  const score = logistic(logit);

  const features = {
    gc_content: round(gc, 3),
    max_poly_t: polyT,
    longest_homopolymer: homo,
    g_fraction: round(gFrac, 3),
    a_fraction: round(aFrac, 3),
    terms: {
      gc_term: round(gcTerm, 3),
      polyt_term: round(polytTerm, 3),
      composition_term: round(compositionTerm, 3),
      homopolymer_term: round(homoTerm, 3),
      intercept,
    },
  };
  return { score: round(score, 4), features };
}

/** Score a guide -> {score, method, features}. Central dispatch point. */
export function scoreGuide(protospacer) {
  const { score, features } = heuristicScore(protospacer);
  return { score, method: HEURISTIC_METHOD, features };
}

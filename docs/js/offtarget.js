// Off-target risk scoring — port of backend/app/core/offtarget.py.
//
// - MIT specificity score (Hsu 2013): an aggregate 0-100 guide-level score from
//   the position/distribution of mismatches across candidate off-targets.
// - CFD (Doench 2016): per-position, per-mismatch penalty; overall CFD is the
//   product of penalties for each mismatched position. The authoritative CFD
//   matrix is loaded from a data file when supplied.
//
// These are predictions from models trained on SpCas9; cross-enzyme use is not
// validated. They guide experimental choices; they do not guarantee outcomes.

// Hsu et al. 2013 position-dependent mismatch weights (5'->3' along the 20-nt
// protospacer). Mismatches nearer the PAM (higher index) matter more.
export const HSU_WEIGHTS = [
  0.0, 0.0, 0.014, 0.0, 0.0, 0.395, 0.317, 0.0, 0.389, 0.079, 0.445, 0.508, 0.613,
  0.851, 0.732, 0.828, 0.615, 0.804, 0.685, 0.583,
];

/** Hsu et al. 2013 single-off-target score in [0, 1]. 1.0 for a perfect match. */
export function mitPairwiseScore(mismatchPositions) {
  if (!mismatchPositions.length) return 1.0;
  const n = mismatchPositions.length;

  // Term 1: product of position weights for each mismatch. Positions beyond the
  // 20-nt Hsu table (e.g. longer SaCas9/Cas12a spacers) contribute weight 0.
  let t1 = 1.0;
  for (const i of mismatchPositions) t1 *= 1.0 - (HSU_WEIGHTS[i] ?? 0);

  // Term 2: penalty for clustered mismatches (mean pairwise distance).
  let dTerm = 1.0;
  if (n > 1) {
    const meanDist = (Math.max(...mismatchPositions) - Math.min(...mismatchPositions)) / (n - 1);
    dTerm = 1.0 / (((19.0 - meanDist) / 19.0) * 4.0 + 1.0);
  }

  // Term 3: more mismatches -> lower score.
  const t3 = 1.0 / n ** 2;
  return t1 * dTerm * t3;
}

/** Aggregate guide-level MIT specificity (0-100) from per-off-target scores. */
export function mitSpecificityScore(hitScores) {
  const denom = 100.0 + 100.0 * hitScores.reduce((a, b) => a + b, 0);
  return Math.round(10000.0 / denom);
}

/** CFD for one off-target: product of per-position mismatch penalties. */
export function cfdScore(mismatches, guide, offtarget, matrix) {
  let score = 1.0;
  for (const i of mismatches) {
    const key = `${i}|${guide[i]}|${offtarget[i]}`;
    score *= matrix[key] ?? 1.0;
  }
  return score;
}

/**
 * Score and aggregate raw search hits into a guide-level summary.
 * Perfect matches (0 mismatches) are the intended on-target and are excluded.
 * @param {Array} hits  OffTargetHit-shaped objects {chrom, position, strand, sequence, mismatches}
 */
export function summarizeOfftargets(hits, { guide = null, cfdMatrix = null, topN = 100 } = {}) {
  const offtargets = hits.filter((h) => h.mismatches.length);
  const mitScores = [];
  const byMismatch = {};
  const cfdAvailable = Boolean(cfdMatrix) && guide !== null;

  for (const h of offtargets) {
    h.mitScore = mitPairwiseScore(h.mismatches);
    mitScores.push(h.mitScore);
    const k = h.mismatches.length;
    byMismatch[k] = (byMismatch[k] || 0) + 1;
    if (cfdAvailable) h.cfd = cfdScore(h.mismatches, guide, h.sequence, cfdMatrix);
  }

  const ranked = [...offtargets].sort(
    (a, b) => (b.mitScore || 0) - (a.mitScore || 0) || a.mismatches.length - b.mismatches.length,
  );
  const method = cfdAvailable
    ? "CFD (Doench 2016) + MIT specificity (Hsu 2013)"
    : "MIT specificity (Hsu 2013); CFD matrix not loaded";

  const sortedByMismatch = {};
  for (const k of Object.keys(byMismatch).map(Number).sort((a, b) => a - b)) {
    sortedByMismatch[k] = byMismatch[k];
  }

  return {
    specificity: mitSpecificityScore(mitScores),
    method,
    totalOfftargets: offtargets.length,
    byMismatch: sortedByMismatch,
    cfdAvailable,
    hits: ranked.slice(0, topN),
  };
}

// Off-target *search* — enumerating genomic sites similar to a guide. Port of
// the BruteForceSearcher from backend/app/core/search.py (the genome-scale
// Cas-OFFinder backend is server-only and intentionally omitted client-side).
//
// A site is a candidate off-target if a sequence within a small mismatch budget
// of the guide's protospacer sits next to a valid PAM for the same enzyme. This
// reuses the verified findGuides so scoring is identical to on-target logic.

import { findGuides } from "./pam.js";
import { validateDna } from "./sequence.js";

/** 0-based positions (5'->3') where two equal-length sequences differ. */
export function countMismatches(a, b) {
  if (a.length !== b.length) throw new Error("Sequences must be the same length to compare mismatches");
  const out = [];
  for (let i = 0; i < a.length; i++) if (a[i] !== b[i]) out.push(i);
  return out;
}

/** Exact mismatch search over an in-memory set of reference sequences. */
export class BruteForceSearcher {
  /** @param {Array<[string,string]|[string,string,number]>} references (name, seq[, offset]) */
  constructor(references) {
    this.references = [...references];
  }

  search(guideProtospacer, enzyme, maxMismatches) {
    const guide = validateDna(guideProtospacer);
    const hits = [];
    for (const ref of this.references) {
      const name = ref[0];
      const seq = ref[1];
      const offset = ref.length > 2 ? ref[2] : 0;
      for (const cand of findGuides(seq, enzyme, { genomicOffset: offset, chrom: name })) {
        if (cand.protospacer.length !== guide.length) continue;
        const mm = countMismatches(guide, cand.protospacer);
        if (mm.length <= maxMismatches) {
          hits.push({
            chrom: name,
            position: cand.genomicStart !== null ? cand.genomicStart : cand.start,
            strand: cand.strand,
            sequence: cand.protospacer,
            mismatches: mm,
            cfd: null,
            mitScore: null,
          });
        }
      }
    }
    return hits;
  }
}

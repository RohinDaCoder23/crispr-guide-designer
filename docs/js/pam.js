// PAM site location and protospacer (candidate guide) extraction — port of
// backend/app/core/pam.py.
//
// We scan both strands of a DNA window for PAM motifs and, for every PAM with
// enough flanking sequence, extract the adjacent protospacer (the future guide),
// its strand, its position, and the predicted cut site.
//
// All positions are 0-based, half-open [start, end) on the FORWARD strand of the
// input. `genomicOffset` maps local coordinates to absolute genomic positions.
// For a - strand guide, `protospacer` is written 5'->3' as the spacer would read
// (the reverse complement of the forward-strand slice), i.e. what you would order.

import { matchesIupac, reverseComplement, validateDna } from "./sequence.js";
import { pamLength } from "./enzymes.js";

/** Yield start indices where `pam` (IUPAC) matches `sequence`. */
function iterPamHits(sequence, pam) {
  const hits = [];
  const plen = pam.length;
  for (let i = 0; i <= sequence.length - plen; i++) {
    if (matchesIupac(pam, sequence.slice(i, i + plen))) hits.push(i);
  }
  return hits;
}

/** Cut site for a 3' PAM enzyme (SpCas9/SaCas9) on the forward strand. */
function cutSite3prime(protoStart, spacerLen, offset) {
  return protoStart + spacerLen - offset;
}

/**
 * Find all candidate guides for `enzyme` on both strands of `sequence`.
 *
 * @param {string} sequence  Unambiguous DNA (validated internally).
 * @param {object} enzyme    Enzyme record from enzymes.js.
 * @param {object} [opts]
 * @param {number|null} [opts.genomicOffset] Forward-strand genomic coord of sequence[0].
 * @param {string|null} [opts.chrom]         Chromosome/contig name.
 * @returns {Array<object>} Guides in ascending forward-strand `start`, + before -.
 */
export function findGuides(sequence, enzyme, { genomicOffset = null, chrom = null } = {}) {
  const seq = validateDna(sequence);
  const rc = reverseComplement(seq);
  const n = seq.length;
  const slen = enzyme.spacerLength;
  const plen = pamLength(enzyme);
  const guides = [];

  const makeGuide = (fields) => {
    const g = {
      genomicStart: null,
      genomicEnd: null,
      genomicCutSite: null,
      chrom: null,
      onTargetScore: null,
      onTargetMethod: null,
      scoringFeatures: {},
      ...fields,
    };
    if (genomicOffset !== null) {
      g.genomicStart = genomicOffset + g.start;
      g.genomicEnd = genomicOffset + g.end;
      g.genomicCutSite = genomicOffset + g.cutSite;
      g.chrom = chrom;
    }
    return g;
  };

  // --- Forward strand ---------------------------------------------------------
  for (const i of iterPamHits(seq, enzyme.pam)) {
    if (enzyme.pamSide === "3prime") {
      const protoStart = i - slen; // [protospacer][PAM]
      if (protoStart < 0) continue;
      const protospacer = seq.slice(protoStart, protoStart + slen);
      const cut = cutSite3prime(protoStart, slen, enzyme.cutOffsetFromPam);
      guides.push(
        makeGuide({
          protospacer,
          pam: seq.slice(i, i + plen),
          strand: "+",
          start: protoStart,
          end: protoStart + slen,
          cutSite: cut,
          enzyme: enzyme.key,
        }),
      );
    } else {
      const protoStart = i + plen; // [PAM][protospacer]
      if (protoStart + slen > n) continue;
      const protospacer = seq.slice(protoStart, protoStart + slen);
      const cut = protoStart + enzyme.cutOffsetFromPam;
      guides.push(
        makeGuide({
          protospacer,
          pam: seq.slice(i, i + plen),
          strand: "+",
          start: protoStart,
          end: protoStart + slen,
          cutSite: cut,
          enzyme: enzyme.key,
        }),
      );
    }
  }

  // --- Reverse strand ---------------------------------------------------------
  // Scan rc for PAMs, then translate rc indices to forward coordinates. A length-L
  // rc slice [j, j+L) maps to the forward slice [n - j - L, n - j).
  for (const j of iterPamHits(rc, enzyme.pam)) {
    let protoStartRc;
    let protospacer;
    let cutRc;
    let pamSeq;
    if (enzyme.pamSide === "3prime") {
      protoStartRc = j - slen;
      if (protoStartRc < 0) continue;
      protospacer = rc.slice(protoStartRc, protoStartRc + slen);
      cutRc = cutSite3prime(protoStartRc, slen, enzyme.cutOffsetFromPam);
      pamSeq = rc.slice(j, j + plen);
    } else {
      protoStartRc = j + plen;
      if (protoStartRc + slen > n) continue;
      protospacer = rc.slice(protoStartRc, protoStartRc + slen);
      cutRc = protoStartRc + enzyme.cutOffsetFromPam;
      pamSeq = rc.slice(j, j + plen);
    }
    const fwdStart = n - (protoStartRc + slen);
    const fwdEnd = n - protoStartRc;
    const fwdCut = n - cutRc;
    guides.push(
      makeGuide({
        protospacer,
        pam: pamSeq,
        strand: "-",
        start: fwdStart,
        end: fwdEnd,
        cutSite: fwdCut,
        enzyme: enzyme.key,
      }),
    );
  }

  guides.sort((a, b) => a.start - b.start || (a.strand === "+" ? 0 : 1) - (b.strand === "+" ? 0 : 1));
  return guides;
}

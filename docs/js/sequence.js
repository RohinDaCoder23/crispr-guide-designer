// Low-level DNA sequence utilities — a faithful browser/Node ES-module port of
// backend/app/core/sequence.py. All functions are pure (no I/O, no state) so the
// same code powers the app and can be checked outside it.
//
// Everything operates on upper-case DNA over {A,C,G,T}. Ambiguous IUPAC codes
// are only allowed in PAM patterns, never in the genomic sequence being scanned.

// Watson-Crick complements. Restricted to the unambiguous alphabet on purpose:
// genomic input containing anything else is a bug we want to surface.
const COMPLEMENT = { A: "T", T: "A", C: "G", G: "C" };

// IUPAC degenerate nucleotide codes -> the set of concrete bases each matches.
// Used ONLY for matching PAM patterns (e.g. SpCas9 "NGG", Cas12a "TTTV").
export const IUPAC = {
  A: new Set(["A"]),
  C: new Set(["C"]),
  G: new Set(["G"]),
  T: new Set(["T"]),
  R: new Set(["A", "G"]), // puRine
  Y: new Set(["C", "T"]), // pYrimidine
  S: new Set(["G", "C"]), // Strong (3 H-bonds)
  W: new Set(["A", "T"]), // Weak (2 H-bonds)
  K: new Set(["G", "T"]), // Keto
  M: new Set(["A", "C"]), // aMino
  B: new Set(["C", "G", "T"]), // not A
  D: new Set(["A", "G", "T"]), // not C
  H: new Set(["A", "C", "T"]), // not G
  V: new Set(["A", "C", "G"]), // not T
  N: new Set(["A", "C", "G", "T"]), // aNy
};

export const VALID_BASES = new Set(["A", "C", "G", "T"]);

/** Upper-case a sequence and strip all whitespace/newlines. Does not validate. */
export function normalize(seq) {
  return seq.replace(/\s+/g, "").toUpperCase();
}

/** Return the normalized sequence, throwing if it is not pure unambiguous DNA. */
export function validateDna(seq) {
  const s = normalize(seq);
  if (!s) throw new Error("Empty sequence");
  const bad = [...new Set([...s].filter((b) => !VALID_BASES.has(b)))].sort();
  if (bad.length) {
    throw new Error(
      `Sequence contains non-ACGT characters: ${JSON.stringify(bad)}. ` +
        "Genomic input must be unambiguous DNA.",
    );
  }
  return s;
}

/** Complement each base of an unambiguous DNA sequence (no reversal). */
export function complement(seq) {
  let out = "";
  for (const b of seq) {
    const c = COMPLEMENT[b];
    if (c === undefined) throw new Error(`Cannot complement base ${JSON.stringify(b)}`);
    out += c;
  }
  return out;
}

/** Return the reverse complement (5'->3') of an unambiguous DNA sequence. */
export function reverseComplement(seq) {
  return complement(seq).split("").reverse().join("");
}

/** Fraction of G or C bases in `seq` (0.0-1.0). Empty -> 0.0. */
export function gcContent(seq) {
  if (!seq) return 0.0;
  let gc = 0;
  for (const b of seq) if (b === "G" || b === "C") gc++;
  return gc / seq.length;
}

/** True if `seq` (concrete ACGT) satisfies an IUPAC `pattern` of equal length. */
export function matchesIupac(pattern, seq) {
  if (pattern.length !== seq.length) return false;
  for (let i = 0; i < pattern.length; i++) {
    const allowed = IUPAC[pattern[i]];
    if (allowed === undefined) throw new Error(`Invalid IUPAC code in pattern: ${pattern[i]}`);
    if (!allowed.has(seq[i])) return false;
  }
  return true;
}

/** Length of the longest run of a single repeated base ('AAAA' -> 4). */
export function longestHomopolymer(seq) {
  let best = 0;
  let run = 0;
  let prev = "";
  for (const b of seq) {
    run = b === prev ? run + 1 : 1;
    prev = b;
    if (run > best) best = run;
  }
  return best;
}

/** Length of the longest run of T (poly-T terminator detection). */
export function maxPolyT(seq) {
  let best = 0;
  let run = 0;
  for (const b of seq) {
    run = b === "T" ? run + 1 : 0;
    if (run > best) best = run;
  }
  return best;
}

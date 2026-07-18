"""Low-level DNA sequence utilities.

These functions are deliberately pure (no I/O, no global state) so they are
trivial to unit-test and reason about. Everything operates on upper-case DNA
strings over the alphabet {A, C, G, T}. Ambiguous IUPAC codes are only allowed
in *PAM patterns*, never in the genomic sequence being scanned.

Biology note
------------
DNA is double-stranded and antiparallel. A guide RNA can target either the
"forward" (+) strand of the reference assembly or the "reverse" (-) strand.
To find targets on the - strand we scan the reverse complement of the forward
sequence. The reverse complement of 5'-ACG-3' is 5'-CGT-3': we complement each
base (A<->T, C<->G) and then reverse the string, because the complementary
strand runs in the opposite direction.
"""

from __future__ import annotations

# Watson-Crick complements. Restricted to the unambiguous DNA alphabet on
# purpose: genomic input containing anything else is a bug we want to surface.
_COMPLEMENT = {"A": "T", "T": "A", "C": "G", "G": "C"}

# IUPAC degenerate nucleotide codes -> the set of concrete bases each matches.
# Used ONLY for matching PAM patterns (e.g. SpCas9 "NGG", Cas12a "TTTV").
# Reference: Cornish-Bowden A. Nucleic Acids Res. 1985 (IUPAC-IUB codes).
IUPAC = {
    "A": {"A"},
    "C": {"C"},
    "G": {"G"},
    "T": {"T"},
    "R": {"A", "G"},      # puRine
    "Y": {"C", "T"},      # pYrimidine
    "S": {"G", "C"},      # Strong (3 H-bonds)
    "W": {"A", "T"},      # Weak (2 H-bonds)
    "K": {"G", "T"},      # Keto
    "M": {"A", "C"},      # aMino
    "B": {"C", "G", "T"}, # not A
    "D": {"A", "G", "T"}, # not C
    "H": {"A", "C", "T"}, # not G
    "V": {"A", "C", "G"}, # not T
    "N": {"A", "C", "G", "T"},  # aNy
}

VALID_BASES = frozenset("ACGT")


def normalize(seq: str) -> str:
    """Upper-case a sequence and strip surrounding whitespace/newlines.

    Does not validate; call :func:`validate_dna` when the caller guarantees a
    clean genomic sequence.
    """
    return "".join(seq.split()).upper()


def validate_dna(seq: str) -> str:
    """Return the normalized sequence, raising ``ValueError`` if it is not
    pure unambiguous DNA. Empty input is rejected.
    """
    s = normalize(seq)
    if not s:
        raise ValueError("Empty sequence")
    bad = set(s) - VALID_BASES
    if bad:
        raise ValueError(
            f"Sequence contains non-ACGT characters: {sorted(bad)}. "
            "Genomic input must be unambiguous DNA."
        )
    return s


def complement(seq: str) -> str:
    """Complement each base of an unambiguous DNA sequence (no reversal)."""
    try:
        return "".join(_COMPLEMENT[b] for b in seq)
    except KeyError as exc:  # pragma: no cover - guarded by validate_dna
        raise ValueError(f"Cannot complement base {exc.args[0]!r}") from exc


def reverse_complement(seq: str) -> str:
    """Return the reverse complement (5'->3') of an unambiguous DNA sequence."""
    return complement(seq)[::-1]


def gc_content(seq: str) -> float:
    """Fraction of G or C bases in ``seq`` (0.0-1.0). Empty -> 0.0."""
    if not seq:
        return 0.0
    gc = sum(1 for b in seq if b in ("G", "C"))
    return gc / len(seq)


def matches_iupac(pattern: str, seq: str) -> bool:
    """True if ``seq`` (concrete ACGT) satisfies an IUPAC ``pattern``.

    Lengths must be equal. ``pattern`` may contain degenerate codes; ``seq``
    must be unambiguous. Example: ``matches_iupac("NGG", "AGG") -> True``.
    """
    if len(pattern) != len(seq):
        return False
    for p, b in zip(pattern, seq):
        allowed = IUPAC.get(p)
        if allowed is None:
            raise ValueError(f"Invalid IUPAC code in pattern: {p!r}")
        if b not in allowed:
            return False
    return True


def longest_homopolymer(seq: str) -> int:
    """Length of the longest run of a single repeated base (e.g. 'AAAA' -> 4)."""
    best = run = 0
    prev = ""
    for b in seq:
        run = run + 1 if b == prev else 1
        prev = b
        best = max(best, run)
    return best

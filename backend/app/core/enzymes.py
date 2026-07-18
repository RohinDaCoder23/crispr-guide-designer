"""CRISPR nuclease ("Cas") definitions.

Each enzyme is described by the few parameters that fully determine where it
can cut and how a candidate guide is laid out relative to its PAM. Keeping this
as data (not branching logic scattered across the codebase) means adding a new
enzyme later is a one-line table entry.

Key concepts
------------
PAM (Protospacer-Adjacent Motif): a short fixed DNA motif that must sit
immediately next to the 20-ish nt protospacer for the enzyme to bind and cut.
The PAM is in the genome, not in the guide RNA. No PAM -> no cut.

PAM side: SpCas9/SaCas9 read a PAM that is 3' (downstream) of the protospacer
on the targeted strand. Cas12a (Cpf1) reads a PAM that is 5' (upstream).

cut_offset_from_pam: where the double-strand break falls, expressed as the
number of nucleotides into the protospacer measured from the PAM-proximal end.
For SpCas9 the blunt cut is ~3 bp upstream of the PAM (between protospacer
positions 17 and 18, counting from the PAM-distal end). Cas12a cuts distally
from its 5' PAM and leaves staggered ends; we record the approximate top-strand
position and flag it as staggered.

References
----------
- SpCas9 NGG PAM, blunt cut 3 bp from PAM: Jinek et al. 2012, Science
  (doi:10.1126/science.1225829); Cong et al. 2013, Science (doi:10.1126/science.1231143).
- SaCas9 NNGRRT PAM: Ran et al. 2015, Nature (doi:10.1038/nature14299).
- Cas12a/Cpf1 TTTV PAM, staggered distal cut: Zetsche et al. 2015, Cell
  (doi:10.1016/j.cell.2015.09.038).
"""

from __future__ import annotations

from dataclasses import dataclass
from typing import Literal

PamSide = Literal["3prime", "5prime"]


@dataclass(frozen=True)
class Enzyme:
    """Immutable description of a CRISPR nuclease."""

    key: str                 # stable machine id, e.g. "SpCas9"
    display_name: str        # human label for the UI
    pam: str                 # IUPAC PAM pattern, e.g. "NGG"
    pam_side: PamSide        # which side of the protospacer the PAM sits on
    spacer_length: int       # canonical protospacer/guide length in nt
    cut_offset_from_pam: int # bp from the PAM-proximal protospacer end to the cut
    staggered_cut: bool      # True for Cas12a-style staggered (sticky) ends
    on_target_note: str      # honesty label about scoring validity for this enzyme

    @property
    def pam_length(self) -> int:
        return len(self.pam)


# --- Enzyme table -------------------------------------------------------------

SPCAS9 = Enzyme(
    key="SpCas9",
    display_name="SpCas9 (S. pyogenes)",
    pam="NGG",
    pam_side="3prime",
    spacer_length=20,
    cut_offset_from_pam=3,   # blunt cut ~3 bp 5' of the PAM
    staggered_cut=False,
    on_target_note=(
        "On-target models (Doench 2016 Rule Set 2; Moreno-Mateos 2015 "
        "CRISPRscan) are best validated for SpCas9."
    ),
)

SACAS9 = Enzyme(
    key="SaCas9",
    display_name="SaCas9 (S. aureus)",
    pam="NNGRRT",
    pam_side="3prime",
    spacer_length=21,
    cut_offset_from_pam=3,
    staggered_cut=False,
    on_target_note=(
        "No on-target model as well validated as SpCas9's exists for SaCas9; "
        "scores here are a labelled teaching heuristic."
    ),
)

CAS12A = Enzyme(
    key="Cas12a",
    display_name="Cas12a / Cpf1 (e.g. AsCas12a)",
    pam="TTTV",
    pam_side="5prime",
    spacer_length=23,
    cut_offset_from_pam=18,  # staggered cut PAM-distal; approximate top-strand pos
    staggered_cut=True,
    on_target_note=(
        "Cas12a uses a 5' T-rich PAM and a staggered cut. On-target scores here "
        "are a labelled teaching heuristic, not a validated Cas12a model."
    ),
)

ENZYMES: dict[str, Enzyme] = {e.key: e for e in (SPCAS9, SACAS9, CAS12A)}


def get_enzyme(key: str) -> Enzyme:
    """Look up an enzyme by key, raising a clear error for unknown values."""
    try:
        return ENZYMES[key]
    except KeyError:
        raise ValueError(
            f"Unknown enzyme {key!r}. Available: {', '.join(ENZYMES)}"
        ) from None

// Baked-in demo transcripts so NMDesign runs out of the box (the analog of the
// retinopathy app's sample image). These are SYNTHETIC teaching transcripts:
// their reading frames and exon structures are engineered so that early-exon
// guides trigger NMD (clean knockout) while guides near the last exon-exon
// junction escape it — the contrast the tool is built to surface. They are not
// real genomic sequence; paste a real mRNA + exon lengths to design for a gene.
//
// exonLengths describe the mature mRNA (UTRs included). cdsStart is the 0-based
// index of the A in the start ATG. Themed loosely on islet/beta-cell knockout
// design (Type-1-diabetes NMD context) — see README.

export const DEMOS = {
  islet_tf_multi_exon: {
    name: "Islet-TF demo (4 exons)",
    blurb:
      "A 4-exon transcript (630 nt). Last exon-exon junction at nt 480, so the " +
      "NMD boundary sits at nt 430. Early-exon guides give clean knockouts; " +
      "guides that cut near/after the last junction escape NMD.",
    enzyme: "SpCas9",
    cdsStart: 60,
    exonLengths: [180, 150, 150, 150],
    mrna:
      "GAGTTCGGCTCCACAACACTCAACGTCAGGTAGCTTATACCAAGGACAGTATCCGTTGTTATGTCTGTGAGTATACACC" +
      "GGGATTCACTCAGGCAAACGGAGGATCTTATCGTACTTACGCTCTTGGACCACTTACAATCAATCTGCGCAGTTAAGGA" +
      "CCTGCCGATGGGAATAGCGCGTAAAGAGCTCATTATACGGCGACTGGAAGAAGGAAACGGTGGTATTATGGCAAGCAGG" +
      "GTCTACGATGATTCTTGCGCAATGAGGAATCACCTGCAGATTAGTGGCGGTTCTGAATCTGGCATGTTACGAAACTCCG" +
      "AGTGCACTCTTGAGGGTCTACAAGCTCTTCAGGCTGGCACAGAGCGAACCCGGACACAACGTCGGCCAGGGACAGTTCT" +
      "CACTACTTCTAAGCGCCGTTATGCTGCCTGTATCGACCGCGCCGGTATCACGCGCGTGACCAGAACCCGAAGGTTCCGG" +
      "AGCCTTCTTTTTCCAATGGAAAGATACAGGTTATGGCATAGTCCTTATAGCAAACGATCACACTAAAGTTATATAAACT" +
      "GCCCCGCGGGACCCTGATTATACAGAGAACCCGAACGTCCTTATAAGGGACGGCGGTGTTGCTTCCTTTATCCACCA",
  },
  single_exon: {
    name: "Single-exon demo (NMD-immune)",
    blurb:
      "A single-exon transcript (390 nt). With no downstream exon-exon junction, " +
      "NMD is EJC-independent — every frameshift guide escapes NMD. Shows why " +
      "intronless genes are hard to knock out by decay alone.",
    enzyme: "SpCas9",
    cdsStart: 30,
    exonLengths: [390],
    mrna:
      "GAGTTCGGCTCCACAACACTCAACGTCAGGATGCTTATACCAAGGACAGTATGCCGTTGTTTAATCTGTGAGTATACAC" +
      "CGGGATTCACTCAGGCAAACGGAGGATCTTTAAATCGTACTTTAAACGCTCTTGGACCACTTACAATCAATCTGCGCAG" +
      "TGGACCTGCCGATGGGAATAGCGCGAGAGCTCATTATACGGCGACTGGAAGAAGGAAACGGTGGTATTATGGCAAGCAG" +
      "GGTCTACGATTAAGATTCTTGCGCAATGAGGAATCACCTGCAGATTGGCGGTTCATCTGGCATGTAATTACGAAACTCC" +
      "GAGTGCACTCTTAATGAGGGTCTACAAGCTCTTCAGGCTGGCACAGAGCGAACCCGGACATACAACGTCGGCCA",
  },
};

export const DEFAULT_DEMO = "islet_tf_multi_exon";

// NMDesign — UI orchestration. Mirrors the retinopathy app flow: fill an input,
// press Run, and see results rendered in-browser (a headline verdict, a spatial
// map, score bars, and ranked cards). All computation is client-side.

import { getEnzyme } from "./enzymes.js";
import { findGuides } from "./pam.js";
import { scoreGuide } from "./ontarget.js";
import { compositeScore } from "./composite.js";
import { BruteForceSearcher } from "./search.js";
import { summarizeOfftargets } from "./offtarget.js";
import { buildTranscript, predictNmd, cleanKoScore, cleanKoGrade, NMD_BOUNDARY_NT } from "./nmd.js";
import { DEMOS, DEFAULT_DEMO } from "./demo.js";

const $ = (id) => document.getElementById(id);
const state = { transcript: null, enzyme: null, guides: [], selected: 0 };

// --- helpers ---------------------------------------------------------------
function verdictClass(verdict) {
  if (verdict === "Triggers NMD") return "good";
  if (verdict === "Escapes NMD") return "risk";
  if (verdict === "Frame-dependent") return "warn";
  return "neutral";
}
function scoreClass(v) {
  if (v >= 0.6) return "good";
  if (v >= 0.35) return "warn";
  return "risk";
}
function esc(s) {
  return String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]);
}
function parseExons(text, seqLen) {
  const t = text.trim();
  if (!t) return [seqLen];
  return t.split(/[,\s]+/).filter(Boolean).map((x) => {
    const n = parseInt(x, 10);
    if (!Number.isFinite(n) || n <= 0) throw new Error(`Invalid exon length: ${x}`);
    return n;
  });
}
function cleanSeq(s) {
  // Strip FASTA headers and whitespace; upper-case.
  return s.replace(/^>.*$/gm, "").replace(/\s+/g, "").toUpperCase();
}

// --- main run --------------------------------------------------------------
function run() {
  hideError();
  try {
    const mrna = cleanSeq($("mrna").value);
    if (!mrna) throw new Error("Enter a transcript sequence.");
    const enzyme = getEnzyme($("enzyme").value);
    const exonLengths = parseExons($("exons").value, mrna.length);
    const cdsStart = parseInt($("cdsStart").value, 10);
    if (!Number.isFinite(cdsStart) || cdsStart < 0) throw new Error("Enter a valid CDS start (0-based).");

    const transcript = buildTranscript({ mrna, exonLengths, cdsStart });
    if (transcript.normalStop === null) {
      throw new Error("No in-frame stop codon found from the CDS start — check the CDS start index and reading frame.");
    }

    const guides = findGuides(mrna, enzyme);
    for (const g of guides) {
      const s = scoreGuide(g.protospacer);
      g.onTargetScore = s.score;
      g.onTargetMethod = s.method;
      g.scoringFeatures = s.features;
      g.nmd = predictNmd(g, transcript);
      g.specificity = null; // filled by an optional off-target scan
      g.composite = compositeScore(g.protospacer, g.onTargetScore, null);
      g.cleanKo = cleanKoScore(g.onTargetScore, g.nmd.competence);
    }
    // Rank by the headline metric: cut efficiently AND trigger NMD.
    guides.sort((a, b) => b.cleanKo - a.cleanKo || b.onTargetScore - a.onTargetScore || a.start - b.start);

    state.transcript = transcript;
    state.enzyme = enzyme;
    state.guides = guides;
    state.selected = 0;

    $("results").classList.remove("hidden");
    renderAll();
    $("offResult").innerHTML = "";
    $("refs").value = "";
  } catch (e) {
    showError(e.message || String(e));
    $("results").classList.add("hidden");
  }
}

function renderAll() {
  renderVerdict();
  renderMap();
  renderBars();
  renderGuides();
  renderMethods();
}

// --- verdict banner --------------------------------------------------------
function renderVerdict() {
  const { guides, transcript } = state;
  const cds = guides.filter((g) => g.nmd.region === "CDS");
  const clean = cds.filter((g) => g.nmd.verdict === "Triggers NMD");
  const top = guides[0];
  const grade = top ? cleanKoGrade(top.cleanKo) : "Low";
  const cls = grade === "High" ? "good" : grade === "Moderate" ? "warn" : "risk";

  const singleExon = transcript.singleExon;
  const lead = singleExon
    ? "This is a single-exon transcript — NMD is EJC-independent, so frameshift knockouts here <b>escape decay</b>. Consider a strategy other than NMD."
    : clean.length
      ? `<b>${clean.length}</b> of ${cds.length} coding-region guides are predicted to give a <b>clean, NMD-triggering knockout</b>.`
      : "No coding guides here are predicted to trigger NMD — every candidate risks leaving a truncated protein.";

  $("verdict").className = `verdict ${cls}`;
  $("verdict").innerHTML = `
    <div>
      <div class="big">${grade} <span style="font-size:15px;font-weight:600;color:var(--text-muted)">clean-KO potential</span></div>
      <div class="lead" style="margin-top:6px;max-width:560px">${lead}</div>
    </div>
    <span class="spacer"></span>
    <div class="metric"><div class="n">${guides.length}</div><div class="l">guides</div></div>
    <div class="metric"><div class="n" style="color:var(--good)">${clean.length}</div><div class="l">clean KO</div></div>
    <div class="metric"><div class="n" style="color:var(--risk)">${cds.filter((g) => g.nmd.verdict === "Escapes NMD").length}</div><div class="l">NMD escape</div></div>
  `;
  $("resultHint").textContent = `${transcript.length} nt · ${transcript.exonLengths.length} exon(s) · ${state.enzyme.displayName}`;
}

// --- transcript map (SVG) --------------------------------------------------
function renderMap() {
  const t = state.transcript;
  const g = state.guides[state.selected];
  const W = 960, H = 158, padL = 46, padR = 22;
  const x = (p) => padL + (p / t.length) * (W - padL - padR);
  const trackY = 66, trackH = 26, zoneY = 50, zoneH = 58;
  const boundary = t.lastJunction !== null ? t.lastJunction - NMD_BOUNDARY_NT : null;

  const parts = [];
  parts.push(`<svg viewBox="0 0 ${W} ${H}" xmlns="http://www.w3.org/2000/svg" font-family="Inter, sans-serif">`);

  // NMD zones (behind track)
  if (t.singleExon || t.lastJunction === null) {
    parts.push(rect(x(t.cdsStart), zoneY, x(t.length) - x(t.cdsStart), zoneH, "rgba(178,59,59,0.09)"));
  } else {
    parts.push(rect(x(t.cdsStart), zoneY, x(boundary) - x(t.cdsStart), zoneH, "rgba(47,125,50,0.10)"));
    parts.push(rect(x(boundary), zoneY, x(t.length) - x(boundary), zoneH, "rgba(178,59,59,0.10)"));
  }

  // Exon blocks
  let acc = 0;
  t.exonLengths.forEach((len, i) => {
    const x0 = x(acc) + (i === 0 ? 0 : 1.2);
    const x1 = x(acc + len) - (i === t.exonLengths.length - 1 ? 0 : 1.2);
    const fill = i % 2 === 0 ? "#e7efee" : "#d8e7e5";
    parts.push(`<rect x="${x0.toFixed(1)}" y="${trackY}" width="${(x1 - x0).toFixed(1)}" height="${trackH}" rx="4" fill="${fill}" stroke="#c6d5d3"/>`);
    if (x1 - x0 > 18) parts.push(text((x0 + x1) / 2, trackY + 17, `E${i + 1}`, 10.5, "#6a7a77", "middle", 500));
    acc += len;
  });

  // CDS strip (ORF)
  if (t.normalStop !== null) {
    parts.push(`<rect x="${x(t.cdsStart).toFixed(1)}" y="${trackY + 6}" width="${(x(t.normalStop + 3) - x(t.cdsStart)).toFixed(1)}" height="${trackH - 12}" rx="2.5" fill="rgba(15,118,110,0.55)"/>`);
  }

  // Junction lines
  t.junctions.forEach((j, i) => {
    const last = i === t.junctions.length - 1;
    parts.push(`<line x1="${x(j).toFixed(1)}" y1="${zoneY - 4}" x2="${x(j).toFixed(1)}" y2="${zoneY + zoneH + 4}" stroke="${last ? "#334" : "#9aa"}" stroke-width="${last ? 1.6 : 1}" stroke-dasharray="${last ? "" : "3 3"}"/>`);
    if (last) parts.push(text(x(j), zoneY - 8, "last junction", 9.5, "#334", "middle", 600));
  });

  // NMD boundary line
  if (boundary !== null) {
    parts.push(`<line x1="${x(boundary).toFixed(1)}" y1="${zoneY - 4}" x2="${x(boundary).toFixed(1)}" y2="${zoneY + zoneH + 4}" stroke="#b23b3b" stroke-width="1.2" stroke-dasharray="4 3"/>`);
    parts.push(text(x(boundary), zoneY + zoneH + 16, `−${NMD_BOUNDARY_NT} nt`, 9, "#b23b3b", "middle", 600));
  }

  // ATG + normal stop ticks
  parts.push(tick(x(t.cdsStart), trackY, "ATG", "#0f766e"));
  if (t.normalStop !== null) parts.push(tick(x(t.normalStop), trackY, "stop", "#556"));

  // Selected guide: cut + PTC
  if (g) {
    const cutX = x(g.cutSite);
    parts.push(`<path d="M ${cutX - 5} 30 L ${cutX + 5} 30 L ${cutX} 40 Z" fill="#0f766e"/>`);
    parts.push(text(cutX, 24, "cut", 9.5, "#0f766e", "middle", 700));
    parts.push(`<line x1="${cutX}" y1="40" x2="${cutX}" y2="${trackY + trackH}" stroke="#0f766e" stroke-width="1.3"/>`);
    if (g.nmd.ptcRepresentative !== null && g.nmd.ptcRepresentative !== undefined) {
      const px = x(g.nmd.ptcRepresentative);
      const col = g.nmd.verdict === "Triggers NMD" ? "#2f7d32" : g.nmd.verdict === "Escapes NMD" ? "#b23b3b" : "#9a5b06";
      parts.push(`<line x1="${px}" y1="40" x2="${px}" y2="${trackY + trackH}" stroke="${col}" stroke-width="1.3"/>`);
      parts.push(`<path d="M ${px} 36 l 5 5 l -5 5 l -5 -5 Z" fill="${col}"/>`);
      parts.push(text(px, 24, "PTC", 9.5, col, "middle", 700));
    }
  }

  // Axis labels
  parts.push(text(padL, H - 6, "nt 0", 9, "#8a9794", "start", 400));
  parts.push(text(W - padR, H - 6, `nt ${t.length}`, 9, "#8a9794", "end", 400));

  parts.push("</svg>");
  $("map").innerHTML = parts.join("");

  // legend
  const zoneLegend = t.singleExon
    ? `<span><span class="swatch" style="background:rgba(178,59,59,0.18)"></span>Single exon: no NMD (escape)</span>`
    : `<span><span class="swatch" style="background:rgba(47,125,50,0.20)"></span>NMD-competent zone</span>
       <span><span class="swatch" style="background:rgba(178,59,59,0.20)"></span>NMD-escape zone (last exon + ${NMD_BOUNDARY_NT} nt)</span>`;
  $("legend").innerHTML = `
    ${zoneLegend}
    <span><span class="swatch" style="background:rgba(15,118,110,0.55)"></span>coding sequence (ORF)</span>
    <span><span class="dot" style="background:#0f766e"></span>cut site</span>
    <span><span class="dot" style="background:#2f7d32"></span>predicted premature stop</span>`;
}

function rect(x0, y, w, h, fill) {
  return `<rect x="${x0.toFixed(1)}" y="${y}" width="${Math.max(0, w).toFixed(1)}" height="${h}" fill="${fill}"/>`;
}
function text(x0, y, s, size, fill, anchor = "middle", weight = 400) {
  return `<text x="${x0.toFixed(1)}" y="${y}" font-size="${size}" fill="${fill}" text-anchor="${anchor}" font-weight="${weight}">${esc(s)}</text>`;
}
function tick(x0, trackY, label, col) {
  return `<line x1="${x0.toFixed(1)}" y1="${trackY - 3}" x2="${x0.toFixed(1)}" y2="${trackY + 29}" stroke="${col}" stroke-width="1" stroke-dasharray="2 2"/>` +
    text(x0, trackY + 42, label, 9, col, "middle", 600);
}

// --- score bars ------------------------------------------------------------
function renderBars() {
  const g = state.guides[state.selected];
  if (!g) return;
  const rows = [
    ["On-target efficiency", g.onTargetScore, scoreClass(g.onTargetScore)],
    ["NMD competence", g.nmd.competence, scoreClass(g.nmd.competence)],
  ];
  if (g.specificity !== null) rows.push(["Off-target specificity", g.specificity, scoreClass(g.specificity)]);
  rows.push(["Clean-KO score", g.cleanKo, "primary"]);

  $("bars").innerHTML = rows
    .map(([lab, v, cls]) => `
      <div class="bar-row">
        <div class="lab">${lab}</div>
        <div class="bar-track"><div class="bar-fill ${cls}" style="width:${(v * 100).toFixed(0)}%"></div></div>
        <div class="val">${v.toFixed(2)}</div>
      </div>`)
    .join("");
}

// --- guide cards -----------------------------------------------------------
function renderGuides() {
  const { guides, enzyme } = state;
  if (!guides.length) {
    $("guides").innerHTML = `<div class="card empty">No ${enzyme.pam} PAM sites found on either strand. Try a longer sequence or a different enzyme.</div>`;
    return;
  }
  $("guides").innerHTML = guides.map((g, i) => guideCard(g, i, enzyme)).join("");
  document.querySelectorAll(".guide").forEach((el) => {
    el.addEventListener("click", () => {
      state.selected = Number(el.dataset.i);
      renderMap();
      renderBars();
      document.querySelectorAll(".guide").forEach((x) => x.classList.remove("selected"));
      el.classList.add("selected");
      el.scrollIntoView({ block: "nearest", behavior: "smooth" });
    });
  });
}

function seqHtml(g, enzyme) {
  const pam = `<span class="pam">${g.pam}</span>`;
  return enzyme.pamSide === "5prime" ? `${pam} ${g.protospacer}` : `${g.protospacer} ${pam}`;
}
function guideCard(g, i, enzyme) {
  const vc = verdictClass(g.nmd.verdict);
  const koc = scoreClass(g.cleanKo);
  const cgqs = g.composite;
  const ptc = g.nmd.ptcRepresentative;
  const reasons = g.nmd.reasons
    .map((r) => `<li class="${r.kind}"><span class="ic">${r.kind === "good" ? "✓" : r.kind === "warn" ? "!" : "i"}</span><span>${esc(r.text)}</span></li>`)
    .join("");
  return `
    <div class="guide ${i === state.selected ? "selected" : ""}" data-i="${i}">
      <div class="guide-top">
        <span class="seq"><span class="rank">#${i + 1}</span>${seqHtml(g, enzyme)}</span>
        <span class="chips-inline">
          <span class="chip ${vc}"><span class="dot" style="background:currentColor"></span>${g.nmd.verdict}</span>
          <span class="chip ${koc}">Clean-KO ${g.cleanKo.toFixed(2)}</span>
        </span>
      </div>
      <div class="guide-meta">
        <span><b>${g.strand}</b> strand</span>
        <span>cut @ nt <b>${g.cutSite}</b></span>
        ${g.nmd.exonOfCut ? `<span>exon <b>${g.nmd.exonOfCut}</b></span>` : ""}
        ${ptc !== null && ptc !== undefined ? `<span>premature stop @ <b>${ptc}</b></span>` : ""}
        <span>on-target <b>${g.onTargetScore.toFixed(2)}</b></span>
        <span>CGQS <b>${cgqs.score.toFixed(2)}</b> · ${cgqs.grade}</span>
      </div>
      <ul class="reasons">${reasons}</ul>
    </div>`;
}

// --- off-target scan (optional) -------------------------------------------
function runOfftarget() {
  const g = state.guides[state.selected];
  if (!g) return;
  const raw = $("refs").value;
  const blocks = raw.split(/^>.*$/m).map((s) => s.replace(/\s+/g, "").toUpperCase()).filter(Boolean);
  if (!blocks.length) {
    $("offResult").innerHTML = `<div class="empty">Paste at least one reference sequence.</div>`;
    return;
  }
  const refs = blocks.map((seq, i) => [`ref_${i + 1}`, seq]);
  const maxmm = Math.max(0, Math.min(6, parseInt($("maxmm").value, 10) || 3));
  let hits;
  try {
    hits = new BruteForceSearcher(refs).search(g.protospacer, state.enzyme, maxmm);
  } catch (e) {
    $("offResult").innerHTML = `<div class="error card">${esc(e.message)}</div>`;
    return;
  }
  const summary = summarizeOfftargets(hits, { guide: g.protospacer });
  g.specificity = summary.specificity / 100;
  g.composite = compositeScore(g.protospacer, g.onTargetScore, g.specificity);
  renderBars();

  const spDefined = g.protospacer.length === 20;
  const rows = summary.hits.slice(0, 12).map((h) => `
    <div class="guide-meta" style="margin:0;padding:4px 0;border-top:1px solid var(--border)">
      <span class="mono">${esc(h.sequence)}</span>
      <span><b>${h.mismatches.length}</b> mm</span>
      <span>${esc(h.chrom)} · ${h.strand}</span>
      <span>MIT ${(h.mitScore ?? 0).toFixed(3)}</span>
    </div>`).join("");
  $("offResult").innerHTML = `
    <div class="chips-inline" style="margin-bottom:8px">
      <span class="chip ${scoreClass(g.specificity)}">MIT specificity ${summary.specificity}/100</span>
      <span class="chip neutral">${summary.totalOfftargets} off-target hit(s)</span>
      ${spDefined ? "" : `<span class="chip warn">MIT weights are 20-nt SpCas9-specific — treat as approximate</span>`}
    </div>
    <div style="font-size:12px;color:var(--text-muted)">${esc(summary.method)}</div>
    ${rows || `<div class="empty" style="margin-top:8px">No off-target sites within ${maxmm} mismatches.</div>`}`;
}

// --- methods ---------------------------------------------------------------
function renderMethods() {
  $("methods").innerHTML = `
    <p><b>NMD prediction.</b> For each guide we model the two canonical out-of-frame repair
    outcomes (a +1 and a −1 frameshift at the cut), translate the shifted reading frame to the
    first premature termination codon (PTC), and apply the EJC-dependent <b>50–55 nt rule</b>: a PTC
    triggers NMD only if it lies more than ${NMD_BOUNDARY_NT} nt upstream of the last exon–exon
    junction. PTCs in the last exon, within ${NMD_BOUNDARY_NT} nt of the final junction, or in a
    single-exon transcript escape NMD. Start-proximal PTCs (&lt;150 nt from the AUG) are flagged for
    possible reinitiation rescue.</p>
    <h3>Clean-KO score</h3>
    <p>Clean-KO = on-target efficiency × NMD competence. A guide scores well only if it both cuts
    efficiently and produces an edit the cell will actually degrade.</p>
    <h3>Supporting scores</h3>
    <p>On-target efficiency is the transparent <code>heuristic_v1</code> (GC balance, poly-T
    terminators, G-enrichment, homopolymers). Off-target specificity uses the MIT model (Hsu 2013);
    CGQS is a transparent guide-quality aggregate. These carry honest method labels — they inform,
    not guarantee, experimental choices.</p>
    <h3>Key references</h3>
    <p>Nagy &amp; Maquat 1998 (50–55 nt rule) · Popp &amp; Maquat 2016 (PTC recognition) ·
    Lindeboom et al. 2016 (NMD rules genome-wide) · Doench et al. 2016 (on-target / CFD) ·
    Hsu et al. 2013 (MIT specificity) · Jinek 2012, Ran 2015, Zetsche 2015 (enzyme PAMs).</p>`;
}

// --- errors ----------------------------------------------------------------
function showError(msg) {
  $("error").textContent = msg;
  $("error").classList.remove("hidden");
}
function hideError() {
  $("error").classList.add("hidden");
}

// --- demo loading + events -------------------------------------------------
function loadDemo(key) {
  const d = DEMOS[key];
  $("mrna").value = d.mrna;
  $("exons").value = d.exonLengths.join(", ");
  $("cdsStart").value = d.cdsStart;
  $("enzyme").value = d.enzyme;
  run();
}
function autoAtg() {
  const seq = cleanSeq($("mrna").value);
  const i = seq.indexOf("ATG");
  if (i >= 0) $("cdsStart").value = i;
  else showError("No ATG found in the sequence.");
}

$("run").addEventListener("click", run);
$("autoAtg").addEventListener("click", autoAtg);
$("demo1").addEventListener("click", () => loadDemo("islet_tf_multi_exon"));
$("demo2").addEventListener("click", () => loadDemo("single_exon"));
$("runOff").addEventListener("click", runOfftarget);

// Load the default demo and run once so the app is useful on first paint.
loadDemo(DEFAULT_DEMO);

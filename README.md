# NMDesign — NMD-aware CRISPR knockout guide designer

**Design CRISPR knockouts that actually knock out — by predicting nonsense-mediated decay.**

NMDesign is a static, fully client-side web app (no backend, no server, nothing
uploaded). It finds candidate CRISPR guides in a transcript, scores them for
on-target efficiency and specificity like a normal guide designer, and then does
something mainstream tools (CHOPCHOP, CRISPOR, Benchling) do not: for every
guide it predicts whether the knockout that guide creates will actually **trigger
nonsense-mediated decay (NMD)** — so you can pick guides whose transcript the
cell destroys, instead of guides that quietly leave a truncated protein behind.

It runs entirely in the browser and deploys on GitHub Pages from the `docs/`
folder, mirroring the architecture of the Diabetic-Retinopathy-Application (a
static Pages site that runs its model client-side) — here the "model" is a set of
deterministic JavaScript algorithms ported from the original Python engine in
`backend/`.

Access the link at:
rohindacoder23.github.io/crispr-guide-designer/ 

---

## Why this is different

A CRISPR knockout usually works by cutting an exon; error-prone repair leaves a
small indel; if that indel shifts the reading frame, a **premature termination
codon (PTC)** appears downstream, and the cell's surveillance machinery degrades
the mRNA — no protein, clean knockout.

But NMD does not fire on every PTC. The dominant rule is the **50–55 nt rule**: a
PTC triggers NMD only if it sits **more than ~50 nt upstream of the last
exon–exon junction**. A PTC in the last exon, within ~50 nt of the final
junction, or in a single-exon transcript **escapes** NMD — leaving a truncated,
sometimes still-functional or dominant-negative protein. This is a well
documented reason CRISPR knockouts silently fail, and it is exactly what
NMDesign models.

For each guide NMDesign models the two canonical out-of-frame indels (+1 and −1),
translates the shifted frame to the first PTC, applies the 50-nt rule, and
reports a verdict — **Triggers NMD** (clean KO), **Escapes NMD** (KO may fail),
or **Frame-dependent** — plus a combined **Clean-KO score** (on-target × NMD
competence) used to rank guides.

The signature visual is a **transcript map**: exons, the last exon–exon junction,
the shaded NMD-escape zone, and — for the selected guide — the cut site and the
predicted premature stop, color-coded by outcome.

---

## Use it

1. Paste an exonic **mRNA/transcript sequence** (5′→3′, A/C/G/T).
2. Enter **exon lengths** (comma-separated, in nt; they must sum to the sequence
   length) and the **CDS start** (0-based index of the A in the start ATG — the
   *Auto-detect ATG* button fills this in).
3. Pick an **enzyme** (SpCas9 / SaCas9 / Cas12a) and press **Design knockout
   guides**.

Two baked-in demo transcripts load out of the box (a 4-exon transcript that shows
both clean-KO and NMD-escape guides, and a single-exon transcript that is
NMD-immune). An optional *Advanced* panel runs an exact off-target scan (MIT
specificity, Hsu 2013) of the selected guide against reference sequences you
paste.

---

## Run it locally

Because the app uses native ES modules, it must be served over `http://` — opening
`docs/index.html` directly as a `file://` URL will fail (browsers block module
imports over `file://`). Serve the `docs/` folder with any static server:

```bash
cd "/Users/rohinkethipally/Claude/Projects/CRISPR APP/docs"
python3 -m http.server 8000
# then open http://localhost:8000
```

There are no dependencies to install and no build step — the files you serve are
the files that deploy.

> Quick look without a server: a single-file `preview.html` snapshot (all
> JS/CSS inlined) can be opened by double-clicking. It is only a convenience
> snapshot; `docs/` is the real, deployable source.

---

## Deploy on GitHub Pages

The site is served from the **`docs/`** folder on your existing repository.

### 1. Commit the app

First clear a stale lock file if present (harmless if it isn't — this avoids a
`Unable to create '.git/index.lock': File exists` error), then stage and commit:

```bash
cd "/Users/rohinkethipally/Claude/Projects/CRISPR APP"
rm -f .git/index.lock
git add docs README.md .gitignore
git commit -m "NMDesign: static client-side NMD-aware CRISPR knockout designer (docs/ for Pages)"
```

*(To also commit the rest of the existing backend/frontend work in the tree, use
`git add -A` before committing. Optionally set your identity first with
`git config user.name "Your Name"` and `git config user.email "you@example.com"`.)*

### 2. Push to your repo

Check whether a remote is already set:

```bash
git remote -v
```

- **If it prints an `origin`**, just push:

  ```bash
  git push -u origin master
  ```

- **If it prints nothing**, add your existing GitHub repo as the remote, then
  push (replace the URL with your repo's actual URL):

  ```bash
  git remote add origin https://github.com/RohinDaCoder23/crispr-app.git
  git push -u origin master
  ```

The branch here is `master`. (If you prefer `main`, rename first with
`git branch -M main` and push `main` instead.)

### 3. Turn on Pages

On GitHub: **Settings → Pages → Build and deployment → Source: “Deploy from a
branch” → Branch: `master`, Folder: `/docs` → Save.**

After a minute your app is live at:

```
https://RohinDaCoder23.github.io/crispr-app/
```

(substitute your username and repo name). The `docs/.nojekyll` file is included
so Pages serves the `js/` module folder verbatim instead of running it through
Jekyll.

### Caching note

GitHub Pages caches aggressively behind a CDN. After you push an update, the old
version can linger for a few minutes — **hard-refresh** (`Cmd/Ctrl+Shift+R`) or
open the page in an **incognito/private window** to see your latest changes.

---

## Project layout

```
docs/                     ← GitHub Pages web root
  index.html              app shell (loads the ES modules)
  .nojekyll               serve js/ as-is (no Jekyll)
  css/styles.css          design system + layout
  js/
    sequence.js           DNA utilities            ┐
    enzymes.js            Cas enzyme table         │ ported from backend/app/core
    pam.js                PAM + protospacer finder │ (deterministic, pure functions)
    ontarget.js           on-target heuristic      │
    offtarget.js          MIT / CFD scoring        │
    search.js             brute-force off-target   │
    composite.js          CGQS guide-quality score ┘
    nmd.js                ★ NMD prediction engine (the new, unique layer)
    demo.js               baked-in demo transcripts
    app.js                UI orchestration + transcript-map SVG
backend/                  original FastAPI engine (the source of the ported logic)
frontend/                 original React SPA (pre-Pages)
docs/*.md                 biology / algorithms / limitations notes
```

Everything the app needs is inside `docs/` and runs client-side; `backend/` and
`frontend/` remain as the project's original full-stack implementation.

---

## The science, briefly

NMD prediction applies the EJC-dependent 50–55 nt rule and the standard escape
cases (last-exon PTC, start-proximal reinitiation, single-exon transcripts). The
supporting scores carry honest method labels: on-target is a transparent
`heuristic_v1` (GC balance, poly-T terminators, G-enrichment, homopolymers), and
specificity is the MIT model; these inform, not guarantee, experimental choices.

**Key references:** Nagy & Maquat 1998 (50–55 nt rule) · Popp & Maquat 2016 (PTC
recognition) · Lindeboom et al. 2016 (NMD rules genome-wide) · Doench et al. 2016
(on-target / CFD) · Hsu et al. 2013 (MIT specificity) · Jinek 2012, Ran 2015,
Zetsche 2015 (enzyme PAMs).

## License

MIT — see [LICENSE](LICENSE).

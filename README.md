# CRISPR Guide Designer

An educational web platform that helps students **design and understand**
CRISPR-Cas guide RNAs. It finds PAM sites in a target sequence, extracts
candidate guides on both strands, scores them for on-target efficiency, and
explains the underlying biology at every step.

> **Not for clinical use.** On- and off-target scores are predictions from
> models trained on specific datasets and enzymes. They guide experimental
> choices; they do not guarantee outcomes. Each API response carries a method
> label describing its validity.

## What works today (v1 increment)

This repository implements the first slice of the [roadmap](PLANNING.md):
milestones M0–M3 plus the data layer and API.

- **Guide generation (M2):** PAM finding + protospacer extraction on both
  strands for **SpCas9** (NGG), **SaCas9** (NNGRRT), and **Cas12a** (TTTV),
  including Cas12a's 5' PAM and staggered-cut geometry.
- **On-target scoring (M3):** a transparent, documented heuristic
  (`heuristic_v1`) capturing published activity determinants (GC content,
  poly-T terminators, G-enrichment/A-depletion, homopolymers). Faithful
  Azimuth/CRISPRscan model integration is a planned upgrade and will be
  reported under its own method label.
- **Data layer (M1):** Ensembl REST + MyGene.info clients with caching for gene
  search and transcript/exon annotation.
- **API:** FastAPI with automatic OpenAPI docs.

**On the roadmap:** full-genome off-target search via Cas-OFFinder + CFD/MIT
scoring (M4, async worker), genome visualization (M5), the beginner/expert
education layer (M6), accounts & saved designs (M7), and UI polish/deploy (M8).
The off-target scoring *interface* and the MIT/CFD primitives already exist in
`backend/app/core/offtarget.py`.

## Architecture

```
React SPA  ──>  FastAPI  ──>  Redis (cache + job broker)
                  │     └──>  PostgreSQL (users + saved designs)   [M7]
                  ├──>  Ensembl REST + MyGene.info (cached)
                  └──>  Background worker ──> Cas-OFFinder + genome indices  [M4]
```

See [PLANNING.md](PLANNING.md) for the full architecture, endpoint contracts,
and the biology each milestone implements.

## Quick start

### Backend

```bash
cd backend
python -m venv .venv && source .venv/bin/activate
pip install -r requirements-dev.txt
uvicorn app.main:app --reload
```

- Interactive API docs: <http://localhost:8000/docs>
- OpenAPI schema: <http://localhost:8000/openapi.json>
- Run tests: `pytest`

Example: generate guides over a raw sequence (no external calls needed):

```bash
curl -s localhost:8000/api/guides/generate -H 'content-type: application/json' \
  -d '{"sequence":"GACGGAAACCGTAGCTGCCCTGGAATTCCGTACCTGCATGGGCGGCATGAACCGG","enzyme":"SpCas9"}'
```

### Frontend

```bash
cd frontend
npm install
npm run dev        # http://localhost:5173 (proxies /api to :8000)
```

### Docker (self-hosted)

```bash
docker compose up --build      # api on :8000, redis on :6379, postgres on :5432
```

The `worker` and `web` services and the genome-index volume are scaffolded in
`docker-compose.yml` (commented) for milestones M4/M8.

## API endpoints

| Method | Path | Purpose |
|---|---|---|
| GET | `/health` | Liveness probe |
| GET | `/api/enzymes` | List supported enzymes + PAM/geometry |
| GET | `/api/genes/search?q=&organism=` | Gene autocomplete (MyGene.info) |
| GET | `/api/genes/{id}?organism=` | Gene info + transcripts/exons (Ensembl) |
| POST | `/api/guides/generate` | Find + score candidate guides |

## Repository layout

```
backend/   FastAPI app
  app/core/      pure domain logic (sequence, enzymes, pam, ontarget, offtarget)
  app/services/  Ensembl + MyGene clients, caching
  app/api/       HTTP routes
  app/models/    Pydantic schemas (API contract)
  tests/         unit tests for the core domain logic
frontend/  Vite + React + TypeScript SPA
PLANNING.md  roadmap, architecture, design direction, citations
```

## Scientific references

On-target efficiency
- Doench JG et al. *Optimized sgRNA design to maximize activity and minimize
  off-target effects of CRISPR-Cas9.* Nat Biotechnol 2016;34:184-191.
  <https://doi.org/10.1038/nbt.3437> (Rule Set 2 / Azimuth; also defines CFD)
- Moreno-Mateos MA et al. *CRISPRscan: designing highly efficient sgRNAs for
  CRISPR-Cas9 targeting in vivo.* Nat Methods 2015;12:982-988.
  <https://doi.org/10.1038/nmeth.3543>

Off-target risk
- Hsu PD et al. *DNA targeting specificity of RNA-guided Cas9 nucleases.*
  Nat Biotechnol 2013;31:827-832. <https://doi.org/10.1038/nbt.2647> (MIT score)
- CFD: Doench et al. 2016 (above).

Full-genome off-target search
- Bae S, Park J, Kim JS. *Cas-OFFinder: a fast and versatile algorithm that
  searches for potential off-target sites of Cas9 RNA-guided endonucleases.*
  Bioinformatics 2014;30:1473-1475. <https://doi.org/10.1093/bioinformatics/btu048>

Enzyme PAMs / geometry
- SpCas9: Jinek M et al. Science 2012. <https://doi.org/10.1126/science.1225829>
- SaCas9: Ran FA et al. Nature 2015. <https://doi.org/10.1038/nature14299>
- Cas12a/Cpf1: Zetsche B et al. Cell 2015. <https://doi.org/10.1016/j.cell.2015.09.038>

Data sources
- Ensembl REST API — <https://rest.ensembl.org>
- MyGene.info — Xin J et al. Genome Biol 2016 — <https://mygene.info>

## License

MIT — see [LICENSE](LICENSE).

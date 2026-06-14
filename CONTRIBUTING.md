# Contributing

Thanks for your interest in improving CRISPR Guide Designer — an educational
tool for designing and understanding CRISPR-Cas guide RNAs.

## Ground rules

- **Scientific honesty first.** Every scoring method must be labelled as either a
  faithful implementation of a published method (with citation) or a transparent
  teaching approximation. Never present an approximation as validated accuracy.
- **Cite your sources.** New algorithms or data sources need a citation (DOI or
  stable URL) in code comments and in the README's references section.
- **Keep domain logic pure.** Code in `backend/app/core/` must stay free of I/O
  and framework dependencies so it remains easy to test and reason about.

## Development setup

Backend:

```bash
cd backend
python -m venv .venv && source .venv/bin/activate
pip install -r requirements-dev.txt
uvicorn app.main:app --reload      # http://localhost:8000/docs
pytest                             # run the test suite
```

Frontend:

```bash
cd frontend
npm install
npm run dev                        # http://localhost:5173
```

## Tests

- Pure domain logic (`core/`) must have unit tests; add cases under
  `backend/tests/`.
- Run `pytest` before opening a PR. Aim to keep the core modules green.

## Commit style

Small, logically-scoped commits with imperative messages
(`feat: add Cas12a PAM geometry`, `fix: clamp on-target score to [0,1]`).
Reference the roadmap milestone (M0–M8) where relevant.

# Strata 问掘 — Dig through two thousand years of being wrong

**▶ Play it live:** https://123456azngz-dot.github.io/strata-wenjue/ — no install, no account, works on your phone.

An archaeology game about how ideas change, built for **ConstructEd 2026**.

Textbooks present knowledge as if it was always obvious. It wasn't. In Strata you
excavate the confident wrong answers underneath today's facts: dig layer by layer,
unearth historical artifacts (with blind-box rarity), read each era's *best*
argument — these were smart people, not fools — then deliver your verdict:
**Superseded / Partially true / Still load-bearing**. Correct verdicts light the
strata profile. Reach bedrock for your profile card and the closing line:

> "Today's truth will be someone else's third layer."

## Dig sites

- **🦠 What Makes Us Sick?** — healing tablets and four humors → Fracastoro's
  contagion seeds (1546) and miasma → Semmelweis (1847) and John Snow's Broad
  Street map (1854) → germ theory, and why "one germ, one disease" is only
  partially true.
- **⚛️ What Is Matter Made Of?** — Democritus and Aristotle → alchemy and Dalton's
  ratios → electrons, the nuclear atom, Bohr orbits → quantum clouds and quarks.
- **🧠 Where Is the Mind?** — thinking heart and animal spirits → Descartes'
  pineal gateway → Broca/Wernicke, Penfield's homunculus → mind as computation.
- **🌍 How Old Is the Earth?** — Ussher's chronology and the cooling sphere →
  flood geology vs Hutton/Lyell → helium clock → Patterson's 4.54 billion years.
- **🦎 Where Did Species Come From?** — fixity of species and Lamarck → Darwin &
  Wallace, Mendel → modern synthesis → beyond the gene's-eye view.
- **♾️ Can the Infinite Be Trusted?** — Aristotle and Zeno → Cantor's infinities,
  Hilbert's Hotel → ZF axioms → Gödel/Turing proven limits.

42 hand-written artifacts across six dig sites, each with era, claim, the era's
original argument, a classification, a verdict explaining *why*, a transferable
lesson ("what this teaches"), and a cited source — including honest corrections
(e.g. the Broad Street pump handle was removed by the local board, not Snow;
Thomson's plum-pudding model dates to 1904, not 1897).

## Features

- Single-file web app, zero dependencies, fully offline, no account, no backend
- Mobile-first, English primary with full 中文 toggle
- Layer-gated digging: finish a stratum to dig deeper; rarity reveal ceremony
- Clickable, verifiable primary & scholarly source links (DOIs, PMC, SEP, arXiv, Internet Archive, Project Gutenberg, MIT Classics) on all 42 artifact cards
- Collection album with clickable artifact revisit, localStorage progress, plus validated JSON progress export/import and confirmed reset
- Finale strata profile + Canvas share card (1080×1350, Web Share with download fallback)
- **60-second Judge Demo mode**: deterministic, clearly labelled DEMO, scripted
  captions, does not pollute real progress
- First-run onboarding; modal keyboard focus trapping (`Tab`/`Shift+Tab`/`Esc`) and focus restoration; `prefers-reduced-motion` respected

## Run & Test

Open `index.html` in any modern browser. That's it — no build step, no network.

To run the full zero-dependency automated test suite locally (also runs automatically in GitHub Actions on push/PR to `main`):

```bash
npm test
# Runs:
#   node tests/validate-content.mjs
#   node --test tests/*.test.mjs
```

Test coverage under `tests/`:
- `tests/validate-content.mjs` — schema, 42-artifact completeness, I18N, demo & accessibility checks
- `tests/citations.test.mjs` — 42-card source accuracy regressions, authoritative HTTPS/DOI link verification & HTML escaping
- `tests/progress-import.test.mjs` — envelope/version validation, BOM/malformed/oversized JSON, partial corruption & prototype-pollution defense
- `tests/app-runtime.test.mjs` — DOM-stub runtime integration tests for clickable citations, `#importFile` flows, Finale transitions & Album demo guards

## Honesty notes

No AI is used at runtime and none is claimed: every artifact, argument and verdict
is hand-written and fact-checked. AI coding assistants were used during
development (disclosed per ConstructEd rules) and a multi-model helper team
reviewed UX and historical accuracy; their corrections are incorporated.

## Evaluation plan

Learning gain would be tested with a pre/post design: before digging, learners
classify 6 unseen historical claims and explain one in writing; after one dig
site, they classify 6 new claims from the *other* concept (transfer, not recall).
Success = improved classification accuracy plus explanations that cite evidence
and mechanism rather than authority. A delayed re-test after one week checks
retention of the "right intervention, wrong mechanism" pattern (miasma) in a
modern scenario.

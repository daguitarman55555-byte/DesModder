# 400 generalized mathematical coverage targets

Open **index.html** for the offline searchable catalogue. It contains 50 entries in each of eight categories. Each entry states its generalized problem, assumptions, acceptance check and proposed algorithm. Unicode notation is mathematical specification, not canonical Desmos input syntax.

- CATALOGUE.md: complete readable 400-entry catalogue.
- catalogue.json / catalogue.csv: machine-readable backlog.
- AUDIT.md: current-source findings, limitations and evidence strength.
- ROADMAP.md: shared implementation dependencies and suggested milestones.
- SOURCES.md: primary references and their actual scope.
- source-manifest.json: pinned source files, hashes and links.
- gap-probes.unit.test.ts / gap-probes.log: eight executed interface tests.
- validation.json: counts and lexical uniqueness checks.
- build_catalogue.py: reproducible generation from the reviewed problem definitions.

Baseline: branch tip aabbdfc, fetched on 2026-12-07. This includes the newer live-tested series/limits and Feynman work. The catalogue avoids counting those basic features as absent.

52 contracts have a directly tested shared input-interface blocker. The other 348 are source-scoped generalization targets, not individually demonstrated runtime failures. Read AUDIT.md before treating any as a confirmed full-engine omission. The proposed algorithms are research plans; this package does not implement 400 solvers.

From the repository root:

```sh
python docs/research/coverage-400/build_catalogue.py
node node_modules/jest/bin/jest.js --config docs/research/coverage-400/jest.config.json --runInBand docs/research/coverage-400/gap-probes.unit.test.ts
```

A target may require several years of specialized solver research; “as general as possible” means explicit admissible families with precise refusal behavior outside them, not claiming unrestricted well-posedness or universal exact solvability.

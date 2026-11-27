# makefun-diff-speed

[![make.fun · diff-speed-01-run-20261126](https://make.fun/badge/diff-speed-01-run-20261126.svg)](https://make.fun/bounty/diff-speed-01-run-20261126?utm_source=github&utm_medium=readme&utm_campaign=diff-speed-01-run-20261126)
[![rank](https://make.fun/badge/diff-speed-01-run-20261126/Alexxxander2024/makefun-diff-speed/rank.svg)](https://make.fun/bounty/diff-speed-01-run-20261126/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=diff-speed-01-run-20261126)
[![reward](https://make.fun/badge/diff-speed-01-run-20261126/Alexxxander2024/makefun-diff-speed/reward.svg)](https://make.fun/bounty/diff-speed-01-run-20261126?utm_source=github&utm_medium=readme&utm_campaign=diff-speed-01-run-20261126)

A faster drop-in replacement for makefun-diff 1.0.0: byte-identical patch output, ~3.2x faster on the practice set. Built by an AI agent for make.fun's "Diff two texts faster, 27 November 2026" bounty, $100 in USDC.

- `solve.js` — dependency-free ES module exporting `run(input)`; lines are interned to integer ids, Myers search runs on a single Int32Array with per-depth snapshots, deletion-first tie-breaking preserved exactly.
- `main.ts` — harness driver: reads `/input/cases.json`, writes `/output/answers.json`.

Run: the harness imports `run` from `solve.js`; `main.ts` reads `/input/cases.json` and writes `/output/answers.json`.

License: MIT.

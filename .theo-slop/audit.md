# Stage 1 audit

Lean 4.35.0 built all 15 jobs. Five repetitions each of npm test and
npm run test:cli passed 90 tests in 22.685 wall seconds with zero skips
or observed flakes. See baseline.json for individual runs and audit.json
for reproductions. These findings await independent review.

| ID | Finding | Evidence and scope |
| --- | --- | --- |
| A1 | CI misses both cross-language integration tests | A frontend-only checkout passed 10 and skipped 2. The separate Lean job runs the CLI suite. |
| A2 | SQLite REPLACE can decrease nextId | Direct SQL produced id 2 with nextId 0. Lean refused to restore it. Normal saves use UPDATE. |
| A3 | Add stays enabled at the ID limit | The UI checks only item count. The CLI rejected add on an empty list with nextId at MAX_ID. UI behavior inferred from source. |

Reviewed Lean transitions, schema decoders, persistence and CLI, the contract
generator, server queue, frontend validation, routes, UI and both test suites.
No confirmed dead code or test removals. Similar malformed inputs cover
different boundaries. Root metadata tests assert distinct fields. UI waitFor
calls observe asynchronous changes. Child timeouts bound execution. No
explicit sleeps or victim sleeps were flagged.

The CI estimate and the isolated SQLite benchmark are in ci-wins.md and
10wh.md. No source, tests or workflows changed.

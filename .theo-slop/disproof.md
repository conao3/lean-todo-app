# Stage 2 independent disproof

Reviewed commit `ff5a6644af0b117fe05b1915fee91a5082b4a742`. All three audit.json findings survived. Zero were disproved or vetoed. The separate timing proposals below do not enter these counts.

## Audit findings

### A1 (survived) - CI silently omits both integration cases

In a clean frontend archive with Node 24.22.3, npm ci and npm test gave 10 passes and 2 skips. The binary at ../backend/.lake/build/bin/todo is absent. contract.test.ts:11-12 gates lines 43 and 81 on its existence. The SQLite field test still runs.

frontend_ci.yml never builds Lean. lean_action_ci.yml builds in a separate job and invokes only scripts/todo-cli-check.mjs. Its CLI restore and malformed-input tests never reopen openDatabase through createTodoStore or compare parseCommand with Lean. No artifact transfer or npm script joins the jobs. Stage 1's local 12 passes therefore do not establish CI coverage. Require the binary in a combined integration run and retain the CLI and frontend checks.

### A2 (survived) - REPLACE defeats the singleton counter invariant

Tested exported ddl from frontend/src/server/ddl.gen.ts in Node DatabaseSync(':memory:') with default recursive_triggers=0. After UPDATE todo_state SET nextId=3 and INSERT INTO todos VALUES(2,'x',0,0), decreasing UPDATE and explicit DELETE both failed as expected. REPLACE INTO todo_state VALUES(1,0) succeeded. Executing ddl again still left nextId=0 with id=2.

LeanTodo/Persistence.lean defines state_update and state_delete. Replacement inserts after an implicit delete that skips the delete trigger under this setting. contract.test.ts covers only the explicit operations. The normal persistence.ts save uses UPDATE, so the failure requires a different writer. On reopen, the nonempty snapshot takes --restore through restore, verified and Basic.lean's ids_lt, where 2 < 0 fails. Lake was unavailable here, so this last step was checked in source. Preserve INSERT OR IGNORE initialization on existing databases, generated contract parity and the public save interface.

### A3 (survived) - Exhausted IDs leave Add enabled

In a temporary jsdom Vitest case, parseLeanResponse accepted an empty list at MAX_ID. Rendered TodoPage with createTodoStore initialized to that state. Add was enabled. Submitting x called apply, never reached the runner spy, showed 'Please try again' and left Add enabled. Both existing UI tests and this probe passed.

routes/index.tsx supplies getTodos data and dispatches via applyCommand in server/todo.ts. Schema.identifier allows equality, while todo-store.ts and Json.lean reject add there. scripts/todo-cli-check.mjs tests that rejection. TodoPage.tsx:19,47,64-71 checks count alone. This rare restored state is valid and removing items cannot lower nextId. Guard both submit and controls, distinguish exhaustion from temporary capacity and retain other commands.

## Supplemental timing proposals

### CI1 (survived) - Conditional frontend step savings

Timed the frontend_ci.yml commands in the clean archive. npm ci took 3.899 s, npm test 1.610 s and npm run build 1.225 s, totaling 6.734 s before diff overhead. No frontend build or test reads root README.md, docs/assets/ or images/. Commits 3f7919c and 84e217c are examples of eligible changes. Only skip those steps for a complete diff confined to those paths. Check both sides of renames, preserve the job and run normally for manual, mixed or uncertain changes. This is local work avoided, not a measured hosted Node 26 net gain.

### CI2 (disproved) - Install flag change

The three pairs in ci-wins.md include a slowdown and a median paired saving of only 0.145 s. Disabling audit also changes behavior. Reject.

### P1 (survived) - SQLite toggle save at capacity only

Repeated the 10wh.md harness on Node 24.22.3 with one warmup pair and 12 alternating AB/BA pairs. Eleven toggles per batch on 1000 rows gave median batch times of 23.371 ms full and 0.163 ms selective. Median paired ratio was 147.26x, minimum 101.33x. Ordered rows and nextId matched after each batch. This only verifies the in-memory save cost. No end-to-end or disk speedup is established.

persistence.ts currently rewrites all rows. openDatabase reads by position without retaining gaps, and getState and apply expose mutable objects. A caller could mutate a retained reference, hiding a change from comparison. Do not assume a trusted prior state from object identity. Require an independent committed snapshot and dense positions, unchanged size, order, IDs, titles and nextId, with full save fallback. Preserve BEGIN IMMEDIATE, data_version checks, rollback and restart behavior. No general replacement for save is approved.

## Victim-Sleep Veto and API preservation

No sleep removal was proposed. Keep the UI waitFor assertions that observe asynchronous status and error changes and all child process timeouts. The five successful baseline pairs do not prove waits redundant. No purge or dead code candidates. Preserve all declarations and consumers in api-surface.before.txt, including generated exports, CLI formats and database contracts. Only these reports change.

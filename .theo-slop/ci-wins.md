# Workflow execution time

One conditional win. For a complete diff limited to README.md, docs/assets/
or images/, keep the frontend check running but skip its install, test and
build steps. Run normally on manual dispatch, unknown diffs and code changes.
An isolated git archive of HEAD frontend on this VM with warm npm cache
and Node 24.22.3 measured 5.698 s for npm ci, 2.449 s for npm test and
1.724 s for npm run build. That is 9.871 execution seconds avoided per
eligible run before diff detection overhead. One sample, excluding queue
and runner setup. Hosted Node 26 timings may differ.

frontend_ci.yml already keys setup-node's npm cache on the lockfile.
lean_action_ci.yml uses lean-action in backend with no explicit cache
override (v1.8.0 defaults use-github-cache to true) and then runs the CLI suite. No repeated Lake build or forced
single-job setting found. Both workflows cancel superseded PR runs and
set timeouts (15 and 30 minutes respectively). No further savings counted.

Three warm npm ci comparisons against --prefer-offline --no-audit took
7.579/4.788, 4.861/5.196 and 5.087/4.942 seconds. Inconsistent direction
and changed audit behavior make this unsuitable as a recommendation.
No workflow or actions.lock edits.

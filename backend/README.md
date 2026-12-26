# Lean todo core

Run `lake build` to compile the state machine, check its proofs, and build
`.lake/build/bin/todo`.

The executable reads one JSON request from standard input and prints one JSON
response. It is stateless; the caller passes the state returned by the previous
command into the next request.

    {"state":{"items":[],"nextId":0},"command":{"type":"add","title":"Read"}}

A successful response contains `ok: true` and the next `state`. A rejected
request contains `ok: false` and an `error`. Commands are `add` (with `title`),
`toggle` and `remove` (with `id`), and `clearCompleted` (with no arguments).
`add` trims surrounding Unicode whitespace and the byte-order mark; blank
titles and titles longer than 200 Unicode code points are rejected. Unknown
nonnegative IDs are no-ops for `toggle` and `remove`.

The proof boundary is the ID invariant: IDs in a list are unique and below
`nextId`. The JSON CLI checks it before applying any command. The clear-completed
proofs also show that the operation leaves exactly the active items in order,
does not reset `nextId`, and is idempotent.

Run the CLI regression tests with `cd ../frontend && npm run test:cli` after
building the executable.

## Schema boundaries

Objects require exactly the declared fields. IDs and `nextId` are integers
from 0 through 9007199254740991. Stored titles must already be trimmed and
cannot contain NUL. A list holds up to 1,000 items. Adding at capacity or
with an exhausted ID counter fails. Other commands remain available.

`todo --contract` prints the JSON Schema, SQLite DDL and title whitespace
code points used by `npm run generate` in the frontend. `todo --restore`
reads a list snapshot with SQLite integer flags in place of JSON booleans.
It checks the field constraints, decodes flags through `FromRow`, then
checks the list invariant. `Todo.row_roundtrip` proves that encoding and
decoding a todo row preserves the todo. The SQLite engine, JSON parser
and TypeScript runtime are covered by integration tests.

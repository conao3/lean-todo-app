<p align="center"><img src="docs/assets/banner.png" alt="todo-app: A Todo app with a Lean 4-verified state-transition core and a TanStack Start + React frontend" width="880"></p>
<p align="center"><strong>A Todo app with a Lean 4-verified state-transition core and a TanStack Start + React frontend</strong></p>
<p align="center"><a href="LICENSE"><img src="https://img.shields.io/github/license/conao3/lean-todo-app" alt="License"></a> <a href="https://github.com/conao3/lean-todo-app/stargazers"><img src="https://img.shields.io/github/stars/conao3/lean-todo-app?style=flat" alt="GitHub stars"></a></p>
<p align="center"><a href="#quick-start">Quick start</a> | <a href="#proven-properties">Proven properties</a> | <a href="#architecture">Architecture</a> | <a href="#license">License</a></p>
<h1>todo-app</h1>

Web applications usually guard domain invariants with scattered runtime checks and example-based tests while frontend types, API schemas, and database DDL drift apart. `todo-app` moves its entire state-transition core into Lean 4 so every transition is machine-checked at compile time by `lake build`. A single `LeanTodo.Schema` definition generates the JSON Schema, TypeScript types, and SQLite DDL consumed by the TanStack Start and React frontend.

<p align="center"><img src="images/todo.png" width="832" alt="The lean-todo screen: an input to add a todo, and a list with two open and two completed items"></p>

## Quick start

Enter the Nix flake development shell, verify and build the Lean 4 backend, validate the generated contract, and start the frontend dev server:

```bash
git clone https://github.com/conao3/lean-todo-app.git
cd lean-todo-app
nix develop
(cd backend && lake build)
(cd frontend && npm ci && npm run check:contract && npm run dev)
```

You can also start the local session with `devo session start-session`.

By default, persistence runs against Node.js 24+ built-in SQLite in memory. Set `TODO_DB_PATH` to persist todos to a file on disk:

```bash
TODO_DB_PATH=./todos.sqlite npm run dev
```

## Proven properties

All proofs live in `backend/LeanTodo/*` and are checked automatically by `lake build` (see [`backend/README.md`](backend/README.md) for the full specification):

| Property group | What Lean 4 proves |
| --- | --- |
| `Valid` state invariant | Every todo ID is unique, strictly less than `nextId`, and never reused |
| Functional correctness | Core transitions preserve `Valid` and produce the exact expected list updates |
| Algebraic laws | `toggle` is involutive; `remove` and `clearCompleted` are idempotent |

## Architecture

`LeanTodo.Schema` acts as the single source of truth across backend verification, frontend typing, and storage:

| Path | Role |
| --- | --- |
| `backend/LeanTodo/*` | Lean 4 state-transition core, formal proofs, and schema definitions |
| `frontend/src/todo.schema.json` | JSON Schema generated from `LeanTodo.Schema` |
| `frontend/src/todo.gen.ts` | TypeScript types generated from `LeanTodo.Schema` |
| `frontend/src/server/ddl.gen.ts` | SQLite DDL generated from `LeanTodo.Schema` |

### Key capabilities

- **Compile-time verification**: broken invariants or algebraic regressions fail `lake build` before the app runs.
- **Contract drift check**: `npm run check:contract` verifies that generated frontend artifacts match `LeanTodo.Schema`.
- **Zero-dependency SQLite**: uses Node.js 24+ built-in SQLite with in-memory default and `TODO_DB_PATH` file support.

## License

Licensed under the [Apache License 2.0](LICENSE). Maintained by `conao3`.

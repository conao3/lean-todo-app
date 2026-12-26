<p align="center"><img src="docs/assets/banner.png" alt="todo-app: A Todo app with a Lean 4-verified state-transition core and a TanStack Start + React frontend" width="880"></p>

<p align="center"><strong>A Todo app with a Lean 4-verified state-transition core and a TanStack Start + React frontend</strong></p>

<p align="center"><a href="LICENSE"><img src="https://img.shields.io/github/license/conao3/lean-todo-app" alt="License"></a> <a href="https://github.com/conao3/lean-todo-app/stargazers"><img src="https://img.shields.io/github/stars/conao3/lean-todo-app?style=flat" alt="GitHub stars"></a></p>

<p align="center"><a href="#architecture">Architecture</a> | <a href="#proven-properties">Proven properties</a> | <a href="#development-environment">Development environment</a> | <a href="#backend-lean-4">Backend</a> | <a href="#frontend-tanstack-start">Frontend</a></p>

<h1>todo-app</h1>

A Todo app whose state-transition core is **verified in Lean 4**, with a TanStack Start + React frontend.

<img src="images/todo.png" width="832" alt="The lean-todo screen: an input to add a todo, and a list with two open and two completed items">

The screenshot shows the app with sample data.

## Architecture

```
frontend/   TanStack Start + React: UI and HTTP
backend/    Lean 4 (lake): defines the Todo state machine and proves its invariants
```

The Lean 4 state machine defines add, toggle, remove, and clear-completed. Starting from a valid state, each operation preserves the ID invariant. A one-shot JSON CLI validates the input and runs the transition. The TanStack Start server serializes commands against the latest successful state, and the frontend displays that state with All, Active, and Completed views.

One server process owns one SQLite list shared by its visitors. The default database is in memory. Set `TODO_DB_PATH` to an absolute SQLite file path for durable storage. Use Node.js 24 or newer with built-in SQLite.

## Contract and persistence

[LeanTodo.Schema](backend/LeanTodo/Schema.lean) builds typed JSON decoders and JSON Schema from the same fields. [LeanTodo.Persistence](backend/LeanTodo/Persistence.lean) defines SQLite constraints and the row decoder. The server commits each validated snapshot in a transaction before exposing it. It stores list order and the next ID separately from item identity. Lean verifies restored rows before the server accepts commands.

After editing the contract, run `lake build` in `backend/` and `npm run generate` in `frontend/`. Commit the generated [JSON Schema](frontend/src/todo.schema.json), [TypeScript types](frontend/src/todo.gen.ts), and [SQLite DDL](frontend/src/server/ddl.gen.ts). The schema root accepts a CLI request or response. The web server validates commands and responses against its definitions. Lean and the web response parser also check ID uniqueness and ordering relative to `nextId`, which require comparisons across fields.

## Proven properties

The invariant `Valid` requires unique todo IDs and requires every ID to be below `nextId`. Add increments `nextId`, and all other commands leave it unchanged, so deleted IDs are not reused within a list’s history.

```
-- Safety: every operation preserves the Valid invariant
empty_valid / add_valid / toggle_valid / remove_valid / clearCompleted_valid / step_valid

-- Functional correctness
add_length               (l.add title).items.length = l.items.length + 1
toggle_length            toggle preserves the item count
remove_removes           the removed ID is gone from the list
clearCompleted_mem       exactly the active items remain
clearCompleted_sublist   remaining items keep their relative order
clearCompleted_nextId    the next ID is unchanged

-- Algebraic properties
toggle_involutive          toggling the same ID twice returns the original list
remove_idempotent          removing twice equals removing once
clearCompleted_idempotent  clearing twice equals clearing once
```

`lake build` succeeding means these hold for all inputs, checked at compile time.

## Development environment

The flake devShell pins lean4 (with lake) and Node.js.

```sh
nix develop
```

With direnv, copy `.envrc.example` to `.envrc`. `devo.yaml` launches backend + frontend together (see `devo session start-session`); the frontend is served via portless at `https://lean-todo.localhost`.

## backend (Lean 4)

```sh
cd backend
lake build
```

## frontend (TanStack Start)

```sh
cd frontend
npm ci
npm run check:contract
npm exec -- tsc --noEmit
npm test
npm run test:cli # uses the executable built in backend/
npm run build
npm run dev      # http://localhost:3000
```

# lean-todo-frontend

The TanStack Start + React frontend of [lean-todo-app](../README.md). The home page adds, toggles and removes todos, filters them by completion, and can clear all completed items from any view.

## Run

Run the commands in the `nix develop` shell at the repository root. Build the Lean executable first, because the server runs it for every command.

```sh
cd backend
lake build
cd ../frontend
npm ci
npm run dev      # http://localhost:3000
```

`src/server/todo.ts` finds the executable at `../backend/.lake/build/bin/todo`, relative to the working directory, so start the server from `frontend/`.

Use Node.js 24 or newer. One process serves one shared list. SQLite runs in memory by default. For a durable list, run `TODO_DB_PATH="$HOME/todos.sqlite" npm run dev`. Keep one writer per file. A write from another connection makes the server reject further writes until restart.

Titles contain 1 to 200 Unicode code points after trimming and exclude NUL. A list holds at most 1,000 items. The server exposes a new snapshot only after the Lean command and SQLite transaction both succeed.

## Scripts

| Command | What it does |
|---|---|
| `npm run dev` | Starts the Vite dev server on port 3000 |
| `npm run build` | Builds the client and the server into `dist/` |
| `npm run preview` | Serves the build in `dist/` |
| `npm run generate` | Generates the schema, types and SQLite DDL from the compiled CLI |
| `npm run check:contract` | Checks the generated files for drift |
| `npm test` | Runs Vitest, including SQLite restart and contract tests when the CLI is built |
| `npm run test:cli` | Runs integration tests against the built Lean executable |

## Layout

| Path | Contents |
|---|---|
| `src/routes/__root.tsx` | The HTML document and the page title |
| `src/routes/index.tsx` | Route loading and server-function wiring |
| `src/components/TodoPage.tsx` | The todo screen, filters, and command feedback |
| `src/todo.ts` | Web command and CLI response validation |
| `src/server/todo.ts` | The server functions that read and update the list |
| `src/server/todo-store.ts` | The command queue and Lean child process |
| `src/server/persistence.ts` | SQLite transactions and restore |
| `src/styles.css` | The Tailwind CSS entry point |
| `src/tests/` | The Vitest tests |
| `public/` | Static files: the icons, `manifest.json` and `robots.txt` |

`src/routeTree.gen.ts` is generated from `src/routes/` by the TanStack Router plugin.

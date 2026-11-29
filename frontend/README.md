# lean-todo-frontend

The TanStack Start + React frontend of [lean-todo-app](../README.md). The `/` route adds, toggles and removes todos.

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

The todo list lives in the memory of the server process. Restarting the server empties it.

## Scripts

| Command | What it does |
|---|---|
| `npm run dev` | Starts the Vite dev server on port 3000 |
| `npm run build` | Builds the client and the server into `dist/` |
| `npm run preview` | Serves the build in `dist/` |
| `npm run test` | Runs the Vitest tests in `src/tests/` |

## Layout

| Path | Contents |
|---|---|
| `src/routes/__root.tsx` | The HTML document and the page title |
| `src/routes/index.tsx` | The todo screen |
| `src/server/todo.ts` | The server functions that run the Lean executable |
| `src/styles.css` | The Tailwind CSS entry point |
| `src/tests/` | The Vitest tests |
| `public/` | Static files: the icons, `manifest.json` and `robots.txt` |

`src/routeTree.gen.ts` is generated from `src/routes/` by the TanStack Router plugin.

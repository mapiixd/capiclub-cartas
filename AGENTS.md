<!-- BEGIN:nextjs-agent-rules -->

## This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->

## Project scope

This repository is the independent singles catalog and ticket system. Never connect it to, import credentials from, or modify the sibling `capiclub-inventario` project as part of routine work here.

Use PostgreSQL through `src/server/db.ts`. PGlite is for local development and tests only; production requires `DATABASE_URL`. Add schema changes as new migrations and preserve stock/ticket transactions and their audit history. Never seed example inventory into the default database automatically. The user explicitly requested the 20 cards in `fixtures/requested-demo-cards.json`; load these only through the explicit `seed:demo -- --confirm-local-demo` command with the local server stopped.

Run `npm run typecheck`, `npm test`, and `npm run build` after substantive changes. Use `.data/qa` exclusively for disposable browser fixtures, with `CARDS_LOCAL_DATA_DIR=qa` when launching the local development server.

# Teen Patti Arena architecture

This is a TanStack Start / React 19 app hosted on Lovable, not the requested Next.js/Fastify/pnpm monorepo. A resident Socket.IO process is not compatible with this deployment. The implementation uses same-origin typed server functions and 1.5-second authoritative snapshot refreshes. No frontend-only synchronization or game demo data is used.

Pure TypeScript game logic is in src/game/engine.ts. Shared Zod schemas and DTOs are in src/game/shared.ts. Pages use src/components/arena; file-based pages are in src/routes. Hosted PostgreSQL stores durable state and sessions.

The server hashes a cryptographically random 32-byte guest credential, resolves identity on each call and validates the intent through the engine. Commits use a PostgreSQL row lock and compare-and-swap sequence. A transaction writes state and its unique action ID together. A contention loser retries against fresh authoritative state.

## Current limitations — not production complete

- No Socket.IO contracts or push transport; snapshot polling has latency and ongoing request cost.
- The database uses JSON state snapshots, not the requested normalized Prisma schema. Balances and settlements are engine-validated, not independent SQL balance checks or normalized unique Settlement rows.
- Timer expiry is processed by an authenticated snapshot/action request. When all devices close, no background process runs until a device returns.
- Entry requests are not fully idempotent; create/join need durable retry credentials and per-IP entry rate limiting before broad public launch.
- Sideshow timeouts clear on reads and persist on the next action. No dedicated autonomous timer worker.
- Final show has a single winner; split-pot show ties are not implemented.
- No Framer Motion player-to-pot chip trajectories, distinct sound set or separate authored card-note illustrations.
- Guest kicking revokes future requests, not a socket disconnect (there is no socket).
- Offline worker generation is configured but not verified on a published domain. There is no published deployment yet.

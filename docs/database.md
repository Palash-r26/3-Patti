# Database

Migration drizzle/migrations/0000_arena_guest_rooms.sql creates:

- arena_rooms: unique six-character code, durable JSON state and integer revision.
- arena_sessions: room/player identity, SHA-256 credential hash, last-seen time and revocation.
- arena_actions: unique per-room action UUID, actor, type, sequence, timestamp. Server grants allow select/insert only.

RLS is enabled with no client policies. Only the server service role reads these tables. arena_create inserts room/session atomically. arena_commit locks a room, verifies session membership, checks expected sequence, updates state, inserts action and revokes removed seats in one transaction. Both functions are executable only by the server role.

There is no Prisma or direct DATABASE_URL client. SQL migrations are managed by Lovable. Room JSON is the current state representation; normalized balances and settlements with independent SQL constraints are future hardening work.

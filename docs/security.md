# Security review

Guest credentials are 256-bit random values; only SHA-256 hashes are stored. Tokens are sent as POST body data, never URLs. No cards, email, accounts or real payment details are collected. Credentials persist in per-room localStorage; XSS could steal them, so avoid untrusted HTML and audit dependencies.

Tables have RLS, no anon/authenticated access grants, server-only RPC grants. All actions validate Zod payloads, resolve token identity, enforce host/turn rules in the engine and commit atomically. Invalid or removed sessions are rejected. State contains no session hashes or tokens. CSRF middleware remains enabled.

Action throttling is scoped to persisted per-player successful actions (30 per 10 seconds); this is not full per-IP or invalid-request rate limiting. Entry endpoints and snapshot abuse need edge rate limiting before public-scale use. JSON balances are validated by engine; normalized SQL constraints/settlement rows remain required for the original production-hardening specification. Snapshot reads/heartbeat updates are separate from mutation transactions.

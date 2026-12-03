# Transport contract

Deviation: no Socket.IO server. enterRoom and roomAction are Zod-validated TanStack server functions. Creation returns a guest credential once. Room intents include code, token, actionId, type and optional amount/target/settings/accept. Identity is resolved from token; target identifies a subject, never the actor.

Snapshots include sequence. Clients replace state only for same/newer sequence, refresh every 1.5 seconds and after reconnection. Offline pending actions retain their actionId for replay. No optimistic balance or pot updates. Same-origin requests use platform CSRF middleware.

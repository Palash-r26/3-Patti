<!-- LOVABLE:BEGIN -->

> [!IMPORTANT]
> This project is connected to [Lovable](https://lovable.dev). Avoid rewriting
> published git history — force pushing, or rebasing/amending/squashing commits
> that are already pushed — as it rewrites history on Lovable's side and the
> user will likely lose their project history.
>
> Commits you push to the connected branch sync back to Lovable and show up in
> the editor, so keep the branch in a working state.

## What Lovable manages

Rules outside this block are the project's own. Change the pieces below in
Lovable, not by hand. With the [Lovable MCP](https://mcp.lovable.dev)
connected, `send_message` asks Lovable to do it; otherwise ask the user to
use the editor.

- **Database.** Do not add or edit `supabase/migrations/` or `drizzle/`.
  Ask Lovable to change the schema.
- **Generated files.** Do not edit a file whose header says it is automatically
  generated.
- **AI gateway.** Keep model calls on Lovable's gateway, and keep
  `LOVABLE_API_KEY` out of browser code.
- **Connectors.** Lovable provides native connectors. `list_connectors` shows
  which are enabled; `add_connector` only returns the dashboard link. When a
  connector is enabled, calls go through the connector gateway and need
  `LOVABLE_API_KEY`. When Lovable does not provide one, users can bring their
  own key and store it in Secrets.
- **Secrets.** Lovable manages them. Do not put secret values in the repo.

<!-- LOVABLE:END -->

## Arena architecture

- Keep round transitions in pure `src/game/engine.ts` and use its shared betting helpers for server validation and UI legality so rules never drift.
- Resolve guest identity from hashed revocable sessions on every server action; never authorize using client player IDs.
- Commit versioned room snapshots and append-only action IDs together through a locked PostgreSQL RPC to prevent race conditions and repeated chip transfers.
- Use same-origin TanStack server functions and periodic authoritative snapshots rather than a resident Socket.IO server, because this deployment has stateless request handlers.
- Register the generated app-shell worker only through the preview-guarded wrapper so installed-app caches never intercept editor previews.
- Implement round contracts and shared legality in pure ESM `types`, `money`, `turn`, and `betting` modules; adapt persisted room snapshots at `round-state` so existing rooms need no destructive migration.
- Run trusted clock expiry through the pure engine and commit it before processing client intents so timeouts cannot silently diverge between polling clients.

import { createServerFn } from "@tanstack/react-start";
import { getRequestHeader, setResponseHeader } from "@tanstack/react-start/server";
import { z } from "zod";
import { actionSchema, settingsSchema, type State, type Action } from "./shared";
import { applyAction, expireRound, newPlayer, newRoom } from "./engine";
async function hash(token: string) {
  return Array.from(
    new Uint8Array(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(token))),
  )
    .map((x) => x.toString(16).padStart(2, "0"))
    .join("");
}
function token() {
  return Array.from(crypto.getRandomValues(new Uint8Array(32)))
    .map((x) => x.toString(16).padStart(2, "0"))
    .join("");
}
const entrySchema = z
  .object({
    mode: z.enum(["create", "join"]),
    name: z.string().trim().min(2).max(24),
    roomName: z.string().trim().min(2).max(40).default("Friday Night Arena"),
    code: z
      .string()
      .regex(/^[ABCDEFGHJKLMNPQRSTUVWXYZ23456789]{6}$/)
      .optional(),
    settings: settingsSchema.default(() => settingsSchema.parse({})),
    actionId: z.uuid(),
  })
  .strict();
export const enterRoom = createServerFn({ method: "POST" })
  .inputValidator((v: unknown) => entrySchema.parse(v))
  .handler(async ({ data }) => {
    setResponseHeader("Cache-Control", "no-store");
    const { supabaseAdmin: db } = await import("@/integrations/supabase/client.server");
    const raw = token(),
      tokenHash = await hash(raw),
      id = crypto.randomUUID(),
      now = Date.now();
    const p = newPlayer(id, data.name, data.settings, now);
    if (data.mode === "create") {
      for (let i = 0; i < 5; i++) {
        const chars = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
        const code = Array.from(crypto.getRandomValues(new Uint8Array(6)))
          .map((x) => chars[x % chars.length])
          .join("");
        const state = newRoom(code, data.roomName, p, data.settings);
        const { error } = await db.rpc("arena_create", {
          p_code: code,
          p_state: state as never,
          p_player: id,
          p_hash: tokenHash,
        });
        if (!error) return { token: raw, playerId: id, state };
        if (error.code !== "23505") throw new Error("Unable to create room. Please try again.");
      }
      throw new Error("Please try again.");
    }
    for (let attempt = 0; attempt < 5; attempt++) {
      const { data: room } = await db
        .from("arena_rooms")
        .select("*")
        .eq("code", data.code ?? "")
        .single();
      if (!room) throw new Error("ROOM_NOT_FOUND");
      const s = room.state as unknown as State;
      if (s.status !== "LOBBY") throw new Error("GAME_ALREADY_STARTED");
      if (s.players.filter((q) => !q.removed).length >= s.settings.maxPlayers)
        throw new Error("ROOM_FULL");
      if (s.players.some((q) => !q.removed && q.name.toLowerCase() === data.name.toLowerCase()))
        throw new Error("NAME_TAKEN");
      const player = newPlayer(id, data.name, s.settings, now);
      s.players.push(player);
      s.sequence = room.sequence + 1;
      s.events.push({
        id: data.actionId,
        actor: id,
        at: now,
        type: "join",
        amount: 0,
        round: s.round,
        turn: 0,
      });
      const { data: ok, error } = await db.rpc("arena_commit", {
        p_room: room.id,
        p_sequence: room.sequence,
        p_state: s as never,
        p_actor: id,
        p_action: data.actionId,
        p_type: "join",
        p_hash: tokenHash,
        p_join: true,
      });
      if (error) throw new Error("Unable to join room.");
      if (ok) return { token: raw, playerId: id, state: s };
    }
    throw new Error("Room is busy. Try again.");
  });
export const roomAction = createServerFn({ method: "POST" })
  .inputValidator((v: unknown) => actionSchema.parse(v))
  .handler(async ({ data }) => {
    setResponseHeader("Cache-Control", "no-store");
    const { supabaseAdmin: db } = await import("@/integrations/supabase/client.server");
    const tokenHash = await hash(data.token);
    const { data: session } = await db
      .from("arena_sessions")
      .select("*")
      .eq("token_hash", tokenHash)
      .is("revoked_at", null)
      .single();
    if (!session) throw new Error("INVALID_SESSION");
    const now = Date.now();
    if (data.type !== "snapshot") {
      const { count } = await db
        .from("arena_actions")
        .select("id", { count: "exact", head: true })
        .eq("player_id", session.player_id)
        .gte("created_at", new Date(now - 10000).toISOString());
      if ((count ?? 0) > 30) throw new Error("RATE_LIMITED");
    }
    await db
      .from("arena_sessions")
      .update({ last_seen_at: new Date(now).toISOString() })
      .eq("id", session.id);
    for (let attempt = 0; attempt < 6; attempt++) {
      const { data: room } = await db
        .from("arena_rooms")
        .select("*")
        .eq("id", session.room_id)
        .eq("code", data.code)
        .single();
      if (!room) throw new Error("ROOM_NOT_FOUND");
      const state = room.state as unknown as State;
      const { data: sessions } = await db
        .from("arena_sessions")
        .select("player_id,last_seen_at")
        .eq("room_id", room.id)
        .is("revoked_at", null);
      for (const p of state.players) {
        p.lastSeen = Date.parse(
          sessions?.find((s) => s.player_id === p.id)?.last_seen_at ?? "1970-01-01",
        );
      }
      const expired = expireRound(state, now, crypto.randomUUID());
      if (expired !== state) {
        const event = expired.events.at(-1);
        if (!event) throw new Error("Unable to record timeout.");
        const { error } = await db.rpc("arena_commit", {
          p_room: room.id,
          p_sequence: room.sequence,
          p_state: expired as never,
          p_actor: session.player_id,
          p_action: event.id,
          p_type: event.type,
          p_hash: tokenHash,
          p_join: false,
        });
        if (error) throw new Error("Unable to save timeout. Please reconnect.");
        // Re-read after either a commit or a race; never apply a player's intent to a stale turn.
        continue;
      }
      let intent: Action = data;
      const actor = session.player_id;
      if (data.type === "start" && state.settings.startingPlayer === "random") {
        const seats = state.players.filter((p) => !p.removed);
        const picked = seats[(crypto.getRandomValues(new Uint32Array(1))[0] ?? 0) % seats.length];
        intent = { ...data, ...(picked ? { target: picked.id } : {}) };
      }
      if (data.type === "snapshot" && intent.type === "snapshot")
        return { state, playerId: session.player_id };
      const { data: existing } = await db
        .from("arena_actions")
        .select("id")
        .eq("room_id", room.id)
        .eq("action_id", intent.actionId)
        .maybeSingle();
      if (existing) return { state, playerId: session.player_id };
      const next = applyAction(state, actor, intent, now);
      const { data: ok, error } = await db.rpc("arena_commit", {
        p_room: room.id,
        p_sequence: room.sequence,
        p_state: next as never,
        p_actor: session.player_id,
        p_action: intent.actionId,
        p_type: intent.type,
        p_hash: tokenHash,
        p_join: false,
      });
      if (error) throw new Error("Unable to save action. Please reconnect.");
      if (ok) return { state: next, playerId: session.player_id };
    }
    throw new Error("Room is busy. Please retry.");
  });

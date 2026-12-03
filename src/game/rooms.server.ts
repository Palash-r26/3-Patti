import {
  actionSchema,
  historySchema,
  type Action,
  type EntryInput,
  type Event,
  type State,
} from "./shared";
import { applyAction, expireRound, newPlayer, newRoom } from "./engine";
import { SYSTEM_ACTOR } from "./types";
import type { z } from "zod";

export const SYSTEM_TIMEOUT_TYPES = ["timeout-pack", "sideshow-timeout"] as const;

export function normalizeActionActor(type: string, playerId: string): string {
  return (SYSTEM_TIMEOUT_TYPES as readonly string[]).includes(type) ? SYSTEM_ACTOR : playerId;
}

class SlidingWindowLimiter {
  private readonly hits = new Map<string, number[]>();

  check(key: string, now: number, limit: number, windowMs: number): boolean {
    const cutoff = now - windowMs;
    const recent = (this.hits.get(key) ?? []).filter((t) => t > cutoff);
    if (recent.length >= limit) {
      this.hits.set(key, recent);
      return false;
    }
    recent.push(now);
    this.hits.set(key, recent);
    if (this.hits.size > 1000) {
      for (const [k, times] of this.hits) {
        if (times.every((t) => t <= cutoff)) this.hits.delete(k);
      }
    }
    return true;
  }

  clear() {
    this.hits.clear();
  }
}

const entryIpLimiter = new SlidingWindowLimiter();
const snapshotLimiter = new SlidingWindowLimiter();

export function resetRateLimiters() {
  entryIpLimiter.clear();
  snapshotLimiter.clear();
}

export const ENTRY_IP_LIMIT = 20;
export const ENTRY_IP_WINDOW_MS = 60_000;
export const SNAPSHOT_LIMIT = 25;
export const SNAPSHOT_WINDOW_MS = 10_000;
export const SNAPSHOT_EVENT_CAP = 25;

export function toSnapshotState(state: State): State {
  if (state.events.length <= SNAPSHOT_EVENT_CAP) return state;
  return {
    ...state,
    events: state.events.slice(-SNAPSHOT_EVENT_CAP),
  };
}

export interface EntryResult {
  token: string;
  playerId: string;
  state: State;
}

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type DbClient = any;

export async function hashToken(token: string): Promise<string> {
  return Array.from(
    new Uint8Array(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(token))),
  )
    .map((x) => x.toString(16).padStart(2, "0"))
    .join("");
}

function bytesToUuid(bytes: Uint8Array): string {
  const b = new Uint8Array(bytes.slice(0, 16));
  b[6] = ((b[6] ?? 0) & 0x0f) | 0x40;
  b[8] = ((b[8] ?? 0) & 0x3f) | 0x80;
  const hex = Array.from(b)
    .map((x) => x.toString(16).padStart(2, "0"))
    .join("");
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20, 32)}`;
}

async function hmacSha256(secret: string, message: string): Promise<Uint8Array> {
  const enc = new TextEncoder();
  const key = await crypto.subtle.importKey(
    "raw",
    enc.encode(secret),
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["sign"],
  );
  const sig = await crypto.subtle.sign("HMAC", key, enc.encode(message));
  return new Uint8Array(sig);
}

function getEntrySecret(): string {
  return (
    process.env["SESSION_SECRET"] ||
    process.env["SUPABASE_SERVICE_ROLE_KEY"] ||
    process.env["MONGODB_URI"] ||
    "arena-local-entry-secret"
  );
}

async function deriveEntryCredentials(mode: "create" | "join", code: string, actionId: string) {
  const secret = getEntrySecret();
  const playerBytes = await hmacSha256(secret, `player:${mode}:${code}:${actionId}`);
  const tokenBytes = await hmacSha256(secret, `token:${mode}:${code}:${actionId}`);
  const eventBytes = await hmacSha256(secret, `event:${mode}:${code}:${actionId}`);
  const playerId = bytesToUuid(playerBytes);
  const rawToken = Array.from(tokenBytes)
    .map((x) => x.toString(16).padStart(2, "0"))
    .join("");
  const tokenHash = await hashToken(rawToken);
  const eventId = bytesToUuid(eventBytes);
  return { playerId, rawToken, tokenHash, eventId };
}

const pendingCreates = new Map<string, Promise<EntryResult>>();

export async function handleEnterRoom(
  data: EntryInput,
  db: DbClient,
  clientIp = "unknown",
  now = Date.now(),
): Promise<EntryResult> {
  if (!entryIpLimiter.check(clientIp, now, ENTRY_IP_LIMIT, ENTRY_IP_WINDOW_MS)) {
    throw new Error("RATE_LIMITED");
  }
  if (data.mode === "create") {
    const existingPromise = pendingCreates.get(data.actionId);
    if (existingPromise) return existingPromise;
    const work = runCreate(data, db).finally(() => {
      pendingCreates.delete(data.actionId);
    });
    pendingCreates.set(data.actionId, work);
    return work;
  }
  return runJoin(data, db);
}

async function runCreate(data: EntryInput, db: DbClient): Promise<EntryResult> {
  const { playerId, rawToken, tokenHash } = await deriveEntryCredentials(
    "create",
    "",
    data.actionId,
  );
  const { data: existingAction } = await db
    .from("arena_actions")
    .select("room_id,player_id")
    .eq("action_id", data.actionId)
    .eq("type", "create")
    .maybeSingle();

  if (existingAction) {
    const { data: existingRoom } = await db
      .from("arena_rooms")
      .select("id,state")
      .eq("id", existingAction.room_id)
      .single();
    if (!existingRoom) throw new Error("ROOM_NOT_FOUND");
    const { data: activeSession } = await db
      .from("arena_sessions")
      .select("id")
      .eq("room_id", existingRoom.id)
      .eq("player_id", existingAction.player_id)
      .eq("token_hash", tokenHash)
      .is("revoked_at", null)
      .maybeSingle();
    if (!activeSession) throw new Error("INVALID_SESSION");
    return {
      token: rawToken,
      playerId: existingAction.player_id,
      state: toSnapshotState(existingRoom.state as unknown as State),
    };
  }

  const now = Date.now();
  const p = newPlayer(playerId, data.name, data.settings, now);
  for (let i = 0; i < 5; i++) {
    const chars = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
    const code = Array.from(crypto.getRandomValues(new Uint8Array(6)))
      .map((x) => chars[x % chars.length])
      .join("");
    const state = newRoom(code, data.roomName, p, data.settings);
    const { data: roomId, error } = await db.rpc("arena_create", {
      p_code: code,
      p_state: state as never,
      p_player: playerId,
      p_hash: tokenHash,
    });
    if (!error && roomId) {
      await db.from("arena_actions").insert({
        room_id: roomId,
        player_id: playerId,
        action_id: data.actionId,
        type: "create",
        sequence: 0,
      });
      return { token: rawToken, playerId, state };
    }
    if (error?.code !== "23505") throw new Error("Unable to create room. Please try again.");
  }
  throw new Error("Please try again.");
}

async function runJoin(data: EntryInput, db: DbClient): Promise<EntryResult> {
  const code = data.code ?? "";
  if (!code) throw new Error("ROOM_NOT_FOUND");
  const { playerId, rawToken, tokenHash, eventId } = await deriveEntryCredentials(
    "join",
    code,
    data.actionId,
  );
  const now = Date.now();

  for (let attempt = 0; attempt < 5; attempt++) {
    const { data: room } = await db.from("arena_rooms").select("*").eq("code", code).single();
    if (!room) throw new Error("ROOM_NOT_FOUND");

    const { data: existingJoin } = await db
      .from("arena_actions")
      .select("player_id")
      .eq("room_id", room.id)
      .eq("action_id", data.actionId)
      .maybeSingle();

    if (existingJoin) {
      const { data: activeSession } = await db
        .from("arena_sessions")
        .select("id")
        .eq("room_id", room.id)
        .eq("player_id", existingJoin.player_id)
        .eq("token_hash", tokenHash)
        .is("revoked_at", null)
        .maybeSingle();
      if (!activeSession) throw new Error("INVALID_SESSION");
      return {
        token: rawToken,
        playerId: existingJoin.player_id,
        state: toSnapshotState(room.state as unknown as State),
      };
    }

    const s = structuredClone(room.state as unknown as State);
    if (s.status !== "LOBBY") throw new Error("GAME_ALREADY_STARTED");
    if (s.players.filter((q) => !q.removed).length >= s.settings.maxPlayers)
      throw new Error("ROOM_FULL");
    if (s.players.some((q) => !q.removed && q.name.toLowerCase() === data.name.toLowerCase()))
      throw new Error("NAME_TAKEN");

    const player = newPlayer(playerId, data.name, s.settings, now);
    s.players.push(player);
    s.sequence = room.sequence + 1;
    s.events.push({
      id: eventId,
      actor: playerId,
      at: now,
      type: "join",
      amount: 0,
      round: s.round,
      turn: 0,
    });
    if (s.events.length > SNAPSHOT_EVENT_CAP) {
      s.events = s.events.slice(-SNAPSHOT_EVENT_CAP);
    }

    const { data: ok, error } = await db.rpc("arena_commit", {
      p_room: room.id,
      p_sequence: room.sequence,
      p_state: s as never,
      p_actor: playerId,
      p_action: data.actionId,
      p_type: "join",
      p_hash: tokenHash,
      p_join: true,
    });
    if (error) throw new Error("Unable to join room.");
    if (ok) {
      const { data: latestRoom } = await db
        .from("arena_rooms")
        .select("state")
        .eq("id", room.id)
        .maybeSingle();
      return {
        token: rawToken,
        playerId,
        state: toSnapshotState((latestRoom?.state as unknown as State | undefined) ?? s),
      };
    }
  }
  throw new Error("Room is busy. Try again.");
}

export async function handleRoomAction(
  data: z.infer<typeof actionSchema>,
  db: DbClient,
  now = Date.now(),
): Promise<{ state: State; playerId: string; serverNow: number }> {
  const tokenHash = await hashToken(data.token);
  const { data: session } = await db
    .from("arena_sessions")
    .select("*")
    .eq("token_hash", tokenHash)
    .is("revoked_at", null)
    .single();
  if (!session) throw new Error("INVALID_SESSION");
  if (data.type === "snapshot") {
    if (!snapshotLimiter.check(session.id, now, SNAPSHOT_LIMIT, SNAPSHOT_WINDOW_MS)) {
      throw new Error("RATE_LIMITED");
    }
  } else {
    const { count } = await db
      .from("arena_actions")
      .select("id", { count: "exact", head: true })
      .eq("player_id", session.player_id)
      .neq("type", "timeout-pack")
      .neq("type", "sideshow-timeout")
      .gte("created_at", new Date(now - 10000).toISOString());
    if ((count ?? 0) > 30) throw new Error("RATE_LIMITED");
  }
  const lastSeenMs = session.last_seen_at ? Date.parse(String(session.last_seen_at)) : 0;
  let touchedSession =
    data.type !== "snapshot" ||
    !Number.isFinite(lastSeenMs) ||
    now < lastSeenMs ||
    now - lastSeenMs >= 4000;
  for (let attempt = 0; attempt < 6; attempt++) {
    const shouldTouchThisAttempt = attempt === 0 && touchedSession;
    touchedSession = false;
    const [{ data: room }, { data: sessions }] = await Promise.all([
      db.from("arena_rooms").select("*").eq("id", session.room_id).eq("code", data.code).single(),
      db
        .from("arena_sessions")
        .select("player_id,last_seen_at")
        .eq("room_id", session.room_id)
        .is("revoked_at", null),
      shouldTouchThisAttempt
        ? db
            .from("arena_sessions")
            .update({ last_seen_at: new Date(now).toISOString() })
            .eq("id", session.id)
        : Promise.resolve(null),
    ]);
    if (!room) throw new Error("ROOM_NOT_FOUND");
    const state = room.state as unknown as State;
    for (const p of state.players) {
      if (p.id === session.player_id) {
        p.lastSeen = now;
        continue;
      }
      p.lastSeen = Date.parse(
        sessions?.find((s: { player_id: string; last_seen_at: string }) => s.player_id === p.id)
          ?.last_seen_at ?? "1970-01-01",
      );
    }
    const expired = expireRound(state, now, crypto.randomUUID());
    if (expired !== state) {
      const event = expired.events.at(-1);
      if (!event) throw new Error("Unable to record timeout.");
      const cappedExpired = toSnapshotState(expired);
      const { error } = await db.rpc("arena_commit", {
        p_room: room.id,
        p_sequence: room.sequence,
        p_state: cappedExpired as never,
        p_actor: session.player_id,
        p_action: event.id,
        p_type: event.type,
        p_hash: tokenHash,
        p_join: false,
      });
      if (error) throw new Error("Unable to save timeout. Please reconnect.");
      continue;
    }
    let intent: Action = data;
    const actor = session.player_id;
    if (data.type === "start") {
      const seats = state.players.filter((p) => !p.removed && p.balance >= state.settings.boot);
      const picked = seats[(crypto.getRandomValues(new Uint32Array(1))[0] ?? 0) % seats.length];
      intent = { ...data, ...(picked ? { target: picked.id } : {}) };
    }
    if (data.type === "snapshot" && intent.type === "snapshot")
      return { state: toSnapshotState(state), playerId: session.player_id, serverNow: Date.now() };
    const { data: existing } = await db
      .from("arena_actions")
      .select("id")
      .eq("room_id", room.id)
      .eq("action_id", intent.actionId)
      .maybeSingle();
    if (existing)
      return { state: toSnapshotState(state), playerId: session.player_id, serverNow: Date.now() };
    const next = toSnapshotState(applyAction(state, actor, intent, now));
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
    if (ok) return { state: next, playerId: session.player_id, serverNow: Date.now() };
  }
  throw new Error("Room is busy. Please retry.");
}

export async function handleRoomHistory(
  data: z.infer<typeof historySchema>,
  db: DbClient,
  now = Date.now(),
): Promise<{ events: Event[] }> {
  const tokenHash = await hashToken(data.token);
  const { data: session } = await db
    .from("arena_sessions")
    .select("*")
    .eq("token_hash", tokenHash)
    .is("revoked_at", null)
    .single();
  if (!session) throw new Error("INVALID_SESSION");
  if (!snapshotLimiter.check(session.id, now, SNAPSHOT_LIMIT, SNAPSHOT_WINDOW_MS)) {
    throw new Error("RATE_LIMITED");
  }
  const { data: room } = await db
    .from("arena_rooms")
    .select("id")
    .eq("id", session.room_id)
    .eq("code", data.code)
    .single();
  if (!room) throw new Error("ROOM_NOT_FOUND");
  const { data: rows } = await db
    .from("arena_actions")
    .select("action_id,player_id,type,sequence,amount,round,turn,at,created_at")
    .eq("room_id", room.id)
    .order("sequence", { ascending: true });
  const events: Event[] = (rows ?? []).map(
    (row: {
      action_id: string;
      player_id: string;
      type: string;
      sequence: number;
      amount?: number;
      round?: number;
      turn?: number;
      at?: number;
      created_at: string;
    }) => ({
      id: row.action_id,
      at: typeof row.at === "number" ? row.at : Date.parse(row.created_at),
      actor: normalizeActionActor(row.type, row.player_id),
      type: row.type,
      amount: typeof row.amount === "number" ? row.amount : 0,
      round: typeof row.round === "number" ? row.round : 0,
      turn: typeof row.turn === "number" ? row.turn : row.sequence,
    }),
  );
  return { events };
}

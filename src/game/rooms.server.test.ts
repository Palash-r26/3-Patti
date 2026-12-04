import { beforeEach, describe, expect, it } from "vitest";
import { actionSchema, defaults, entrySchema, type State } from "./shared";
import {
  ENTRY_IP_LIMIT,
  SNAPSHOT_EVENT_CAP,
  SNAPSHOT_LIMIT,
  handleEnterRoom,
  handleRoomAction,
  handleRoomHistory,
  normalizeActionActor,
  resetRateLimiters,
} from "./rooms.server";
import { SYSTEM_ACTOR } from "./types";

interface RoomRow {
  id: string;
  code: string;
  state: State;
  sequence: number;
}

interface SessionRow {
  id: string;
  room_id: string;
  player_id: string;
  token_hash: string;
  revoked_at: string | null;
  last_seen_at: string;
}

interface ActionRow {
  id: string;
  room_id: string;
  player_id: string;
  action_id: string;
  type: string;
  sequence: number;
  amount?: number;
  round?: number;
  turn?: number;
  at?: number;
  created_at: string;
}

function createFakeDb() {
  const rooms: RoomRow[] = [];
  const sessions: SessionRow[] = [];
  const actions: ActionRow[] = [];

  function makeQuery(table: "arena_rooms" | "arena_sessions" | "arena_actions") {
    const filters: Array<(row: Record<string, unknown>) => boolean> = [];
    let headCount = false;
    let orderCol: string | null = null;
    let orderAsc = true;

    const executeList = () => {
      const source =
        table === "arena_rooms" ? rooms : table === "arena_sessions" ? sessions : actions;
      const matched = source.filter((r) =>
        filters.every((fn) => fn(r as unknown as Record<string, unknown>)),
      );
      if (orderCol) {
        matched.sort((a, b) => {
          const av = (a as unknown as Record<string, number>)[orderCol!] ?? 0;
          const bv = (b as unknown as Record<string, number>)[orderCol!] ?? 0;
          return orderAsc ? av - bv : bv - av;
        });
      }
      if (headCount) return { data: null, count: matched.length, error: null };
      return { data: structuredClone(matched), error: null };
    };

    const builder = {
      select(_cols?: string, opts?: { count?: string; head?: boolean }) {
        if (opts?.head) headCount = true;
        return builder;
      },
      eq(col: string, val: unknown) {
        filters.push((r) => r[col] === val);
        return builder;
      },
      neq(col: string, val: unknown) {
        filters.push((r) => r[col] !== val);
        return builder;
      },
      is(col: string, val: unknown) {
        filters.push((r) => r[col] === val);
        return builder;
      },
      gte(col: string, val: string) {
        filters.push((r) => String(r[col]) >= val);
        return builder;
      },
      order(col: string, opts?: { ascending?: boolean }) {
        orderCol = col;
        orderAsc = opts?.ascending ?? true;
        return builder;
      },
      async single() {
        const res = executeList();
        const row = Array.isArray(res.data) ? res.data[0] : null;
        return row ? { data: row, error: null } : { data: null, error: { code: "PGRST116" } };
      },
      async maybeSingle() {
        const res = executeList();
        const row = Array.isArray(res.data) ? (res.data[0] ?? null) : null;
        return { data: row, error: null };
      },
      async insert(row: Record<string, unknown>) {
        if (table === "arena_actions") {
          const dup = actions.some(
            (a) => a.room_id === row["room_id"] && a.action_id === row["action_id"],
          );
          if (dup) return { data: null, error: { code: "23505" } };
          actions.push({
            id: crypto.randomUUID(),
            created_at: new Date().toISOString(),
            ...(row as Omit<ActionRow, "id" | "created_at">),
          });
          return { data: null, error: null };
        }
        return { data: null, error: null };
      },
      update(patch: Record<string, unknown>) {
        return {
          eq(col: string, val: unknown) {
            if (table === "arena_sessions") {
              for (const s of sessions) {
                if ((s as unknown as Record<string, unknown>)[col] === val) {
                  Object.assign(s, patch);
                }
              }
            }
            return Promise.resolve({ data: null, error: null });
          },
        };
      },
      then(resolve: (val: unknown) => void) {
        resolve(executeList());
      },
    };
    return builder;
  }

  return {
    rooms,
    sessions,
    actions,
    from(table: "arena_rooms" | "arena_sessions" | "arena_actions") {
      return makeQuery(table);
    },
    async rpc(name: string, params: Record<string, unknown>) {
      if (name === "arena_create") {
        const code = params["p_code"] as string;
        if (rooms.some((r) => r.code === code)) {
          return { data: null, error: { code: "23505" } };
        }
        const id = crypto.randomUUID();
        rooms.push({
          id,
          code,
          state: structuredClone(params["p_state"] as State),
          sequence: 0,
        });
        sessions.push({
          id: crypto.randomUUID(),
          room_id: id,
          player_id: params["p_player"] as string,
          token_hash: params["p_hash"] as string,
          revoked_at: null,
          last_seen_at: new Date().toISOString(),
        });
        return { data: id, error: null };
      }

      if (name === "arena_commit") {
        const room = rooms.find((r) => r.id === params["p_room"]);
        if (!room) return { data: false, error: null };
        if (
          actions.some(
            (a) => a.room_id === room.id && a.action_id === (params["p_action"] as string),
          )
        ) {
          return { data: true, error: null };
        }
        if (room.sequence !== params["p_sequence"]) return { data: false, error: null };

        const join = Boolean(params["p_join"]);
        const actor = params["p_actor"] as string;
        const hash = params["p_hash"] as string;
        if (
          !join &&
          !sessions.some(
            (s) =>
              s.room_id === room.id &&
              s.player_id === actor &&
              s.token_hash === hash &&
              s.revoked_at === null,
          )
        ) {
          return { data: null, error: { message: "INVALID_SESSION" } };
        }

        room.state = structuredClone(params["p_state"] as State);
        room.sequence += 1;
        if (join) {
          sessions.push({
            id: crypto.randomUUID(),
            room_id: room.id,
            player_id: actor,
            token_hash: hash,
            revoked_at: null,
            last_seen_at: new Date().toISOString(),
          });
        }
        const activeIds = new Set(
          (params["p_state"] as State).players.filter((p) => !p.removed).map((p) => p.id),
        );
        for (const s of sessions) {
          if (s.room_id === room.id && s.revoked_at === null && !activeIds.has(s.player_id)) {
            s.revoked_at = new Date().toISOString();
          }
        }
        const lastEv = (params["p_state"] as State).events?.at(-1);
        const sameType = lastEv && lastEv.type === params["p_type"];
        actions.push({
          id: crypto.randomUUID(),
          room_id: room.id,
          player_id: actor,
          action_id: params["p_action"] as string,
          type: params["p_type"] as string,
          sequence: room.sequence,
          amount: sameType ? lastEv.amount : 0,
          round: sameType ? lastEv.round : (params["p_state"] as State).round,
          turn: sameType ? lastEv.turn : (params["p_state"] as State).turnNumber,
          at: sameType ? lastEv.at : Date.now(),
          created_at: new Date().toISOString(),
        });
        return { data: true, error: null };
      }

      throw new Error(`Unknown RPC: ${name}`);
    },
  };
}

describe("enterRoom idempotency", () => {
  beforeEach(() => {
    resetRateLimiters();
  });
  it("retried create with the same actionId does not create a second room and returns the same credentials", async () => {
    const db = createFakeDb();
    const actionId = crypto.randomUUID();
    const input = {
      mode: "create" as const,
      name: "Host",
      roomName: "Friday Table",
      settings: { ...defaults, maxPlayers: 2 },
      actionId,
    };

    const [first, second] = await Promise.all([
      handleEnterRoom(input, db),
      handleEnterRoom(input, db),
    ]);
    const third = await handleEnterRoom(input, db);

    expect(db.rooms).toHaveLength(1);
    expect(db.sessions).toHaveLength(1);
    expect(second.state.code).toBe(first.state.code);
    expect(second.playerId).toBe(first.playerId);
    expect(second.token).toBe(first.token);
    expect(third.state.code).toBe(first.state.code);
    expect(third.playerId).toBe(first.playerId);
    expect(third.token).toBe(first.token);

    const snap = await handleRoomAction(
      {
        code: first.state.code,
        token: third.token,
        actionId: crypto.randomUUID(),
        type: "snapshot",
      },
      db,
    );
    expect(snap.playerId).toBe(first.playerId);
    expect(typeof snap.serverNow).toBe("number");
    expect(snap.serverNow).toBeGreaterThan(0);
  });

  it("retried join with the same actionId returns the same playerId and working token even when room is now full", async () => {
    const db = createFakeDb();
    const created = await handleEnterRoom(
      {
        mode: "create",
        name: "Host",
        roomName: "Two Seat Room",
        settings: { ...defaults, maxPlayers: 2 },
        actionId: crypto.randomUUID(),
      },
      db,
    );

    const joinActionId = crypto.randomUUID();
    const joinInput = {
      mode: "join" as const,
      name: "Friend",
      roomName: "Friday Night Arena",
      code: created.state.code,
      settings: defaults,
      actionId: joinActionId,
    };

    const firstJoin = await handleEnterRoom(joinInput, db);
    // Room is now 2/2 full; retrying the same join must still return the first join's playerId & token
    const retriedJoin = await handleEnterRoom(joinInput, db);

    expect(db.rooms[0]?.state.players).toHaveLength(2);
    expect(db.sessions).toHaveLength(2);
    expect(retriedJoin.playerId).toBe(firstJoin.playerId);
    expect(retriedJoin.token).toBe(firstJoin.token);
    // Join actionId must never be leaked inside public room state events
    expect(retriedJoin.state.events.some((e) => e.id === joinActionId)).toBe(false);

    // Returned token is valid and usable for roomAction
    const readyRes = await handleRoomAction(
      {
        code: created.state.code,
        token: retriedJoin.token,
        actionId: crypto.randomUUID(),
        type: "ready",
      },
      db,
    );
    expect(readyRes.playerId).toBe(firstJoin.playerId);
    expect(readyRes.state.players.find((p) => p.id === firstJoin.playerId)?.ready).toBe(true);
  });

  it("rate limits enterRoom per IP", async () => {
    const db = createFakeDb();
    const now = 1_700_000_000_000;
    for (let i = 0; i < ENTRY_IP_LIMIT; i++) {
      await handleEnterRoom(
        {
          mode: "create",
          name: "Host",
          roomName: `Room ${i}`,
          settings: defaults,
          actionId: crypto.randomUUID(),
        },
        db,
        "203.0.113.10",
        now + i,
      );
    }

    await expect(
      handleEnterRoom(
        {
          mode: "create",
          name: "Host",
          roomName: "Overflow",
          settings: defaults,
          actionId: crypto.randomUUID(),
        },
        db,
        "203.0.113.10",
        now + 1000,
      ),
    ).rejects.toThrow("RATE_LIMITED");

    const other = await handleEnterRoom(
      {
        mode: "create",
        name: "Other",
        roomName: "Other Room",
        settings: defaults,
        actionId: crypto.randomUUID(),
      },
      db,
      "203.0.113.11",
      now + 1000,
    );
    expect(other.state.code).toHaveLength(6);
  });

  it("rate limits snapshot polling and attributes timeouts to SYSTEM without penalizing polling player", async () => {
    const db = createFakeDb();
    const now = 1_700_000_000_000;
    const host = await handleEnterRoom(
      {
        mode: "create",
        name: "Host",
        roomName: "Table",
        settings: {
          ...defaults,
          turnTimerSeconds: 15,
          startingPlayer: "hostPick",
          autoPackDisconnected: true,
        },
        actionId: crypto.randomUUID(),
      },
      db,
      "198.51.100.1",
      now,
    );
    const friend = await handleEnterRoom(
      {
        mode: "join",
        name: "Friend",
        roomName: "Table",
        code: host.state.code,
        settings: defaults,
        actionId: crypto.randomUUID(),
      },
      db,
      "198.51.100.2",
      now,
    );

    for (let i = 0; i < SNAPSHOT_LIMIT; i++) {
      await handleRoomAction(
        {
          code: host.state.code,
          token: host.token,
          actionId: crypto.randomUUID(),
          type: "snapshot",
        },
        db,
        now + i,
      );
    }
    await expect(
      handleRoomAction(
        {
          code: host.state.code,
          token: host.token,
          actionId: crypto.randomUUID(),
          type: "snapshot",
        },
        db,
        now + 500,
      ),
    ).rejects.toThrow("RATE_LIMITED");

    await handleRoomAction(
      { code: host.state.code, token: host.token, actionId: crypto.randomUUID(), type: "ready" },
      db,
      now + 20_000,
    );
    await handleRoomAction(
      {
        code: host.state.code,
        token: friend.token,
        actionId: crypto.randomUUID(),
        type: "ready",
      },
      db,
      now + 20_000,
    );
    const started = await handleRoomAction(
      {
        code: host.state.code,
        token: host.token,
        actionId: crypto.randomUUID(),
        type: "start",
        target: friend.playerId,
      },
      db,
      now + 20_000,
    );
    expect([host.playerId, friend.playerId]).toContain(started.state.turn);
    expect(started.state.status).toBe("BOOTING");
    await handleRoomAction(
      {
        code: host.state.code,
        token: host.token,
        actionId: crypto.randomUUID(),
        type: "boot",
      },
      db,
      now + 20_000,
    );
    await handleRoomAction(
      {
        code: host.state.code,
        token: friend.token,
        actionId: crypto.randomUUID(),
        type: "boot",
      },
      db,
      now + 20_000,
    );
    const nonTurnPoller = started.state.turn === friend.playerId ? host : friend;

    const afterExpiry = now + 40_000;
    const polledByWaitingPlayer = await handleRoomAction(
      {
        code: host.state.code,
        token: nonTurnPoller.token,
        actionId: crypto.randomUUID(),
        type: "snapshot",
      },
      db,
      afterExpiry,
    );
    const timeoutEvent = polledByWaitingPlayer.state.events.at(-1);
    expect(timeoutEvent?.type).toBe("timeout-pack");
    expect(timeoutEvent?.actor).toBe(SYSTEM_ACTOR);
    expect(polledByWaitingPlayer.state.status).toBe("COMPLETED");
    expect(polledByWaitingPlayer.state.results.at(-1)?.winner).toBe(nonTurnPoller.playerId);
    expect(normalizeActionActor("timeout-pack", host.playerId)).toBe(SYSTEM_ACTOR);
    expect(normalizeActionActor("sideshow-timeout", host.playerId)).toBe(SYSTEM_ACTOR);

    for (let i = 0; i < 30; i++) {
      db.actions.push({
        id: crypto.randomUUID(),
        room_id: db.rooms[0]!.id,
        player_id: host.playerId,
        action_id: crypto.randomUUID(),
        type: "timeout-pack",
        sequence: 100 + i,
        created_at: new Date(afterExpiry).toISOString(),
      });
    }
    const afterTimeouts = await handleRoomAction(
      {
        code: host.state.code,
        token: host.token,
        actionId: crypto.randomUUID(),
        type: "next",
      },
      db,
      afterExpiry + 100,
    );
    expect(afterTimeouts.state.round).toBe(2);
  });

  it("caps snapshot events while roomHistory returns the full log from arena_actions with SYSTEM attribution", async () => {
    const db = createFakeDb();
    let now = 1_700_000_000_000;
    const host = await handleEnterRoom(
      {
        mode: "create",
        name: "Host",
        roomName: "Long Night",
        settings: { ...defaults, maxStake: 100000, startingBalance: 1000000 },
        actionId: crypto.randomUUID(),
      },
      db,
      "198.51.100.5",
      now,
    );
    const friend = await handleEnterRoom(
      {
        mode: "join",
        name: "Friend",
        roomName: "Long Night",
        code: host.state.code,
        settings: defaults,
        actionId: crypto.randomUUID(),
      },
      db,
      "198.51.100.6",
      now,
    );

    // Toggle ready 35 times across two players to generate > SNAPSHOT_EVENT_CAP actions
    for (let i = 0; i < 35; i++) {
      now += 1000;
      const actor = i % 2 === 0 ? host : friend;
      await handleRoomAction(
        {
          code: host.state.code,
          token: actor.token,
          actionId: crypto.randomUUID(),
          type: "ready",
        },
        db,
        now,
      );
    }

    const snap = await handleRoomAction(
      {
        code: host.state.code,
        token: host.token,
        actionId: crypto.randomUUID(),
        type: "snapshot",
      },
      db,
      now + 1000,
    );
    expect(snap.state.events.length).toBe(SNAPSHOT_EVENT_CAP);

    const history = await handleRoomHistory(
      { code: host.state.code, token: host.token },
      db,
      now + 2000,
    );
    // create + join + 35 ready = 37 actions in arena_actions
    expect(history.events.length).toBe(37);
    expect(history.events[0]?.type).toBe("create");
    expect(history.events[1]?.type).toBe("join");
  });

  it("enforces token-only identity, rejects forged fields, blocks non-host actions, and revokes kicked sessions", async () => {
    // Reject client-supplied actor/playerId/balance in Zod schemas
    expect(
      actionSchema.safeParse({
        code: "ABCDEF",
        token: "t".repeat(64),
        actionId: crypto.randomUUID(),
        type: "bet",
        amount: 10,
        playerId: crypto.randomUUID(),
      }).success,
    ).toBe(false);
    expect(
      actionSchema.safeParse({
        code: "ABCDEF",
        token: "t".repeat(64),
        actionId: crypto.randomUUID(),
        type: "bet",
        amount: 10,
        balance: 999999,
      }).success,
    ).toBe(false);
    expect(
      entrySchema.safeParse({
        mode: "join",
        name: "Alice",
        code: "ABCDEF",
        actionId: crypto.randomUUID(),
        playerId: crypto.randomUUID(),
      }).success,
    ).toBe(false);

    const db = createFakeDb();
    const now = 1_700_000_000_000;
    const host = await handleEnterRoom(
      {
        mode: "create",
        name: "Host",
        roomName: "Secure Room",
        settings: defaults,
        actionId: crypto.randomUUID(),
      },
      db,
      "198.51.100.10",
      now,
    );
    const guest = await handleEnterRoom(
      {
        mode: "join",
        name: "Guest",
        roomName: "Secure Room",
        code: host.state.code,
        settings: defaults,
        actionId: crypto.randomUUID(),
      },
      db,
      "198.51.100.11",
      now,
    );
    const otherRoom = await handleEnterRoom(
      {
        mode: "create",
        name: "Other",
        roomName: "Other Room",
        settings: defaults,
        actionId: crypto.randomUUID(),
      },
      db,
      "198.51.100.12",
      now,
    );

    // Cross-room token is rejected
    await expect(
      handleRoomAction(
        {
          code: host.state.code,
          token: otherRoom.token,
          actionId: crypto.randomUUID(),
          type: "snapshot",
        },
        db,
        now,
      ),
    ).rejects.toThrow("ROOM_NOT_FOUND");

    // Non-host cannot execute host-only actions
    const hostOnlyCalls: Array<{
      type:
        | "settings"
        | "start"
        | "next"
        | "propose"
        | "reject"
        | "confirm"
        | "correct"
        | "pause"
        | "resume"
        | "undo"
        | "kick"
        | "close"
        | "lobby"
        | "rejoin";
      target?: string;
      settings?: typeof defaults;
    }> = [
      { type: "settings", settings: defaults },
      { type: "start" },
      { type: "next" },
      { type: "propose", target: guest.playerId },
      { type: "reject" },
      { type: "confirm" },
      { type: "correct", target: guest.playerId },
      { type: "pause" },
      { type: "resume" },
      { type: "undo" },
      { type: "kick", target: host.playerId },
      { type: "close" },
      { type: "lobby" },
      { type: "rejoin", target: guest.playerId },
    ];
    for (const call of hostOnlyCalls) {
      await expect(
        handleRoomAction(
          {
            code: host.state.code,
            token: guest.token,
            actionId: crypto.randomUUID(),
            ...call,
          },
          db,
          now,
        ),
      ).rejects.toThrow("NOT_HOST");
    }

    // Host kicks guest -> guest's token is revoked everywhere
    await handleRoomAction(
      {
        code: host.state.code,
        token: host.token,
        actionId: crypto.randomUUID(),
        type: "kick",
        target: guest.playerId,
      },
      db,
      now,
    );
    await expect(
      handleRoomAction(
        {
          code: host.state.code,
          token: guest.token,
          actionId: crypto.randomUUID(),
          type: "snapshot",
        },
        db,
        now + 100,
      ),
    ).rejects.toThrow("INVALID_SESSION");
    await expect(
      handleRoomHistory({ code: host.state.code, token: guest.token }, db, now + 100),
    ).rejects.toThrow("INVALID_SESSION");
  });
});

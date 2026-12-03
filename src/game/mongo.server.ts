import { MongoClient, type Db, type Document, type Filter } from "mongodb";
import type { State } from "./shared";

function loadLocalEnv() {
  if (process.env["MONGODB_URI"]) return;
  try {
    const loader = (process as unknown as { loadEnvFile?: (path?: string) => void }).loadEnvFile;
    loader?.();
  } catch {
    /* ignore missing .env */
  }
}

export function hasMongoConfig(): boolean {
  loadLocalEnv();
  return Boolean(process.env["MONGODB_URI"]);
}

interface MongoGlobalCache {
  clientPromise?: Promise<MongoClient>;
  indexesReady?: Promise<void>;
}

const g = globalThis as unknown as { __arenaMongo?: MongoGlobalCache };
if (!g.__arenaMongo) g.__arenaMongo = {};

async function getMongoDb(): Promise<Db> {
  loadLocalEnv();
  const uri = process.env["MONGODB_URI"];
  if (!uri) throw new Error("Missing MONGODB_URI environment variable.");
  if (!g.__arenaMongo!.clientPromise) {
    const client = new MongoClient(uri, {
      minPoolSize: 2,
      maxPoolSize: 20,
      serverSelectionTimeoutMS: 5000,
      connectTimeoutMS: 5000,
    });
    g.__arenaMongo!.clientPromise = client.connect();
  }
  const client = await g.__arenaMongo!.clientPromise;
  const dbName = process.env["MONGODB_DB"] || "teen_patti_arena";
  const db = client.db(dbName);
  if (!g.__arenaMongo!.indexesReady) {
    g.__arenaMongo!.indexesReady = Promise.all([
      db.collection("arena_rooms").createIndex({ code: 1 }, { unique: true }),
      db.collection("arena_rooms").createIndex({ id: 1 }, { unique: true }),
      db.collection("arena_sessions").createIndex({ token_hash: 1 }, { unique: true }),
      db.collection("arena_sessions").createIndex({ room_id: 1 }),
      db.collection("arena_actions").createIndex({ room_id: 1, action_id: 1 }, { unique: true }),
      db.collection("arena_actions").createIndex({ room_id: 1, sequence: 1 }),
      db.collection("arena_actions").createIndex({ action_id: 1, type: 1 }),
    ]).then(() => undefined);
  }
  await g.__arenaMongo!.indexesReady;
  return db;
}

export function createMongoDbClient() {
  function makeQuery(table: "arena_rooms" | "arena_sessions" | "arena_actions") {
    const filter: Filter<Document> = {};
    let headCount = false;
    let orderCol: string | null = null;
    let orderAsc = true;
    let maxRows: number | null = null;

    const executeList = async () => {
      const db = await getMongoDb();
      const col = db.collection(table);
      if (headCount) {
        const count = await col.countDocuments(filter);
        return { data: null, count, error: null };
      }
      let cursor = col.find(filter, { projection: { _id: 0 } });
      if (orderCol) cursor = cursor.sort({ [orderCol]: orderAsc ? 1 : -1 });
      if (maxRows !== null) cursor = cursor.limit(maxRows);
      const data = await cursor.toArray();
      return { data, error: null };
    };

    const builder = {
      select(_cols?: string, opts?: { count?: string; head?: boolean }) {
        if (opts?.head) headCount = true;
        return builder;
      },
      eq(col: string, val: unknown) {
        filter[col] = val;
        return builder;
      },
      neq(col: string, val: unknown) {
        const prev = (filter[col] as Record<string, unknown> | undefined) ?? {};
        const prevNin = (prev["$nin"] as unknown[] | undefined) ?? [];
        filter[col] = { ...prev, $nin: [...prevNin, val] };
        return builder;
      },
      is(col: string, val: unknown) {
        filter[col] = val;
        return builder;
      },
      gte(col: string, val: unknown) {
        const prev = (filter[col] as Record<string, unknown> | undefined) ?? {};
        filter[col] = { ...prev, $gte: val };
        return builder;
      },
      order(col: string, opts?: { ascending?: boolean }) {
        orderCol = col;
        orderAsc = opts?.ascending ?? true;
        return builder;
      },
      limit(n: number) {
        maxRows = n;
        return builder;
      },
      async single() {
        maxRows = 1;
        const res = await executeList();
        const row = Array.isArray(res.data) ? res.data[0] : null;
        return row ? { data: row, error: null } : { data: null, error: { code: "PGRST116" } };
      },
      async maybeSingle() {
        maxRows = 1;
        const res = await executeList();
        const row = Array.isArray(res.data) ? (res.data[0] ?? null) : null;
        return { data: row, error: null };
      },
      async insert(row: Record<string, unknown>) {
        const db = await getMongoDb();
        try {
          await db.collection(table).insertOne({
            id: crypto.randomUUID(),
            created_at: new Date().toISOString(),
            ...row,
          });
          return { data: null, error: null };
        } catch (err) {
          const code = (err as { code?: number }).code;
          if (code === 11000) return { data: null, error: { code: "23505" } };
          return { data: null, error: { message: "Insert failed" } };
        }
      },
      update(patch: Record<string, unknown>) {
        return {
          async eq(col: string, val: unknown) {
            const db = await getMongoDb();
            await db.collection(table).updateMany({ [col]: val }, { $set: patch });
            return { data: null, error: null };
          },
        };
      },
      then<TResult1 = unknown, TResult2 = never>(
        onfulfilled?: ((value: unknown) => TResult1 | PromiseLike<TResult1>) | null,
        onrejected?: ((reason: unknown) => TResult2 | PromiseLike<TResult2>) | null,
      ) {
        return executeList().then(onfulfilled ?? undefined, onrejected ?? undefined);
      },
    };
    return builder;
  }

  return {
    from: makeQuery,
    async rpc(name: string, params: Record<string, unknown>) {
      const db = await getMongoDb();
      const nowIso = new Date().toISOString();

      if (name === "arena_create") {
        const roomId = crypto.randomUUID();
        try {
          await db.collection("arena_rooms").insertOne({
            id: roomId,
            code: params["p_code"],
            state: params["p_state"],
            sequence: 0,
            created_at: nowIso,
            updated_at: nowIso,
          });
        } catch (err) {
          if ((err as { code?: number }).code === 11000) {
            return { data: null, error: { code: "23505" } };
          }
          return { data: null, error: { message: "Unable to create room" } };
        }
        await db.collection("arena_sessions").insertOne({
          id: crypto.randomUUID(),
          room_id: roomId,
          player_id: params["p_player"],
          token_hash: params["p_hash"],
          revoked_at: null,
          last_seen_at: nowIso,
          created_at: nowIso,
        });
        return { data: roomId, error: null };
      }

      if (name === "arena_commit") {
        const roomId = params["p_room"] as string;
        const expectedSeq = params["p_sequence"] as number;
        const nextState = params["p_state"] as State;
        const actor = params["p_actor"] as string;
        const actionId = params["p_action"] as string;
        const actionType = params["p_type"] as string;
        const tokenHash = params["p_hash"] as string;
        const isJoin = Boolean(params["p_join"]);

        const existing = await db
          .collection("arena_actions")
          .findOne({ room_id: roomId, action_id: actionId });
        if (existing) return { data: true, error: null };

        if (!isJoin) {
          const validSession = await db.collection("arena_sessions").findOne({
            room_id: roomId,
            player_id: actor,
            token_hash: tokenHash,
            revoked_at: null,
          });
          if (!validSession) {
            return { data: null, error: { message: "INVALID_SESSION" } };
          }
        }

        const updated = await db
          .collection("arena_rooms")
          .findOneAndUpdate(
            { id: roomId, sequence: expectedSeq },
            { $set: { state: nextState, updated_at: nowIso }, $inc: { sequence: 1 } },
          );
        if (!updated) return { data: false, error: null };

        if (isJoin) {
          await db.collection("arena_sessions").insertOne({
            id: crypto.randomUUID(),
            room_id: roomId,
            player_id: actor,
            token_hash: tokenHash,
            revoked_at: null,
            last_seen_at: nowIso,
            created_at: nowIso,
          });
        }

        const removedPlayers = (nextState.players ?? []).filter((p) => p.removed);
        if (removedPlayers.length > 0) {
          const activePlayerIds = (nextState.players ?? [])
            .filter((p) => !p.removed)
            .map((p) => p.id);
          await db.collection("arena_sessions").updateMany(
            {
              room_id: roomId,
              revoked_at: null,
              player_id: { $nin: activePlayerIds },
            },
            { $set: { revoked_at: nowIso } },
          );
        }

        const lastEvent = nextState.events?.at(-1);
        try {
          await db.collection("arena_actions").insertOne({
            id: crypto.randomUUID(),
            room_id: roomId,
            player_id: actor,
            action_id: actionId,
            type: actionType,
            sequence: expectedSeq + 1,
            amount: lastEvent?.type === actionType ? lastEvent.amount : 0,
            round: lastEvent?.type === actionType ? lastEvent.round : nextState.round,
            turn: lastEvent?.type === actionType ? lastEvent.turn : nextState.turnNumber,
            at: lastEvent?.type === actionType ? lastEvent.at : Date.now(),
            created_at: nowIso,
          });
        } catch (err) {
          if ((err as { code?: number }).code !== 11000) throw err;
        }
        return { data: true, error: null };
      }

      throw new Error(`Unknown RPC: ${name}`);
    },
  };
}

import { createServerFn } from "@tanstack/react-start";
import { getRequestHeader, setResponseHeader } from "@tanstack/react-start/server";
import { actionSchema, entrySchema, historySchema } from "./shared";

function getClientIp(): string {
  return (
    getRequestHeader("cf-connecting-ip") ??
    getRequestHeader("x-forwarded-for")?.split(",")[0]?.trim() ??
    getRequestHeader("x-real-ip") ??
    "unknown"
  );
}

async function getDb() {
  const { hasMongoConfig, createMongoDbClient } = await import("./mongo.server");
  if (hasMongoConfig()) return createMongoDbClient();
  const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
  return supabaseAdmin;
}

export const enterRoom = createServerFn({ method: "POST" })
  .inputValidator((v: unknown) => entrySchema.parse(v))
  .handler(async ({ data }) => {
    setResponseHeader("Cache-Control", "no-store");
    const [db, { handleEnterRoom }] = await Promise.all([getDb(), import("./rooms.server")]);
    return handleEnterRoom(data, db, getClientIp());
  });

export const roomAction = createServerFn({ method: "POST" })
  .inputValidator((v: unknown) => actionSchema.parse(v))
  .handler(async ({ data }) => {
    setResponseHeader("Cache-Control", "no-store");
    const [db, { handleRoomAction }] = await Promise.all([getDb(), import("./rooms.server")]);
    return handleRoomAction(data, db);
  });

export const roomHistory = createServerFn({ method: "POST" })
  .inputValidator((v: unknown) => historySchema.parse(v))
  .handler(async ({ data }) => {
    setResponseHeader("Cache-Control", "no-store");
    const [db, { handleRoomHistory }] = await Promise.all([getDb(), import("./rooms.server")]);
    return handleRoomHistory(data, db);
  });

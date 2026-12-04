import { z } from "zod";
export const settingsSchema = z
  .object({
    maxPlayers: z.number().int().min(2).max(8).default(6),
    startingBalance: z.number().int().min(100).max(1000000).default(5000),
    boot: z.number().int().min(1).max(10000).default(10),
    maxStake: z.number().int().min(1).max(100000).default(1000),
    blindEnabled: z.boolean().default(true),
    sideshowEnabled: z.boolean().default(true),
    showEnabled: z.boolean().default(true),
    tieRule: z.enum(["requesterLoses", "split", "hostDecides"]).default("requesterLoses"),
    turnTimerSeconds: z.number().int().min(15).max(300).default(60),
    autoPackDisconnected: z.boolean().default(false),
    startingPlayer: z.enum(["random", "hostPick"]).default("random"),
    minPlayersToStart: z.number().int().min(2).max(8).default(2),
  })
  .refine(
    (s) =>
      s.boot <= s.maxStake &&
      s.startingBalance >= s.boot * 10 &&
      s.minPlayersToStart <= s.maxPlayers,
    "Boot, balance and player limits are inconsistent",
  );
export type Settings = z.infer<typeof settingsSchema>;
export const defaults = settingsSchema.parse({});
export type Player = {
  id: string;
  name: string;
  balance: number;
  ready: boolean;
  seen: boolean;
  bootPaid?: boolean;
  status: "ACTIVE" | "FOLDED" | "OUT";
  contribution: number;
  removed: boolean;
  joined: number;
  lastSeen: number;
};
export type Event = {
  id: string;
  at: number;
  actor: string;
  type: string;
  amount: number;
  round: number;
  turn: number;
};
export type RoundResult = {
  round: number;
  winner: string;
  winners?: string[];
  payouts?: Record<string, number>;
  amount: number;
  previous: number;
  balance: number;
  duration: number;
};
export const MAX_SIDESHOW_FURTHER_REQUESTS = 5;

export type State = {
  code: string;
  name: string;
  host: string;
  settings: Settings;
  players: Player[];
  status: "LOBBY" | "BOOTING" | "ACTIVE" | "REVIEW" | "COMPLETED" | "CLOSED";
  round: number;
  pot: number;
  stake: number;
  turn: string;
  turnNumber: number;
  deadline: number;
  started: number;
  paused: boolean;
  sideshowUsedThisTurn?: boolean;
  sideshowDeclined?: string[];
  sideshowRequestsCount?: number;
  sideshowRechoose?: boolean;
  proposal: string | null;
  showRequester: string | null;
  sideshow: {
    requester: string;
    target: string;
    status: "PENDING" | "ACCEPTED";
    deadline: number;
  } | null;
  events: Event[];
  results: RoundResult[];
  undo: Omit<State, "undo" | "events" | "results"> | null;
  sequence: number;
};
export const entrySchema = z
  .object({
    mode: z.enum(["create", "join"]),
    name: z.string().trim().min(2).max(24),
    roomName: z.string().trim().min(2).max(40).default("Patti House"),
    code: z
      .string()
      .regex(/^[ABCDEFGHJKLMNPQRSTUVWXYZ23456789]{6}$/)
      .optional(),
    settings: settingsSchema.default(() => settingsSchema.parse({})),
    actionId: z.uuid(),
  })
  .strict();
export type EntryInput = z.infer<typeof entrySchema>;

export const historySchema = z
  .object({
    code: z.string().regex(/^[ABCDEFGHJKLMNPQRSTUVWXYZ23456789]{6}$/),
    token: z.string().min(40).max(100),
  })
  .strict();

export const actionSchema = z
  .object({
    code: z.string().regex(/^[ABCDEFGHJKLMNPQRSTUVWXYZ23456789]{6}$/),
    token: z.string().min(40).max(100),
    actionId: z.uuid(),
    type: z.enum([
      "snapshot",
      "ready",
      "settings",
      "start",
      "boot",
      "seen",
      "bet",
      "pack",
      "sideshow",
      "respond",
      "sideshow-result",
      "show",
      "propose",
      "confirm",
      "tie",
      "reject",
      "next",
      "pause",
      "resume",
      "undo",
      "correct",
      "kick",
      "leave",
      "close",
      "lobby",
      "rejoin",
    ]),
    amount: z.number().int().positive().max(Number.MAX_SAFE_INTEGER).optional(),
    target: z.uuid().optional(),
    targets: z.array(z.uuid()).min(2).max(8).optional(),
    accept: z.boolean().optional(),
    settings: settingsSchema.optional(),
  })
  .strict();
export type Action = z.infer<typeof actionSchema>;
export function pageHead(title: string, description: string) {
  return {
    meta: [
      { title: `${title} · Teen Patti Arena` },
      { name: "description", content: description },
      { property: "og:title", content: `${title} · Teen Patti Arena` },
      { property: "og:description", content: description },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  };
}
export const rupees = (n: number) => `₹${n.toLocaleString("en-IN")}`;
export function remainingSeconds(deadline: number, localNow: number, clockOffset = 0): number {
  if (!deadline || !localNow) return 0;
  return Math.max(0, Math.ceil((deadline - (localNow + clockOffset)) / 1000));
}

export function getRoomRedirect(
  view: "lobby" | "game" | "history",
  status: State["status"] | undefined,
  code: string,
): string | null {
  if (!status) return null;
  if (view === "lobby" && ["BOOTING", "ACTIVE", "REVIEW", "COMPLETED"].includes(status)) {
    return `/game/${code}`;
  }
  if (view === "game" && status === "LOBBY") {
    return `/room/${code}`;
  }
  return null;
}

import { describe, it, expect } from "vitest";
import {
  applyAction,
  expireRound,
  newPlayer,
  newRoom,
  getLegalBets,
  chips,
  active,
  canSideshow,
} from "./engine";
import { defaults, settingsSchema, type State } from "./shared";
function lobby(n = 4) {
  const s = newRoom("ABCDEF", "Test", newPlayer("p0", "Host", defaults, 0));
  for (let i = 1; i < n; i++) s.players.push(newPlayer(`p${i}`, `P${i}`, defaults, 0));
  s.players.forEach((p) => (p.ready = true));
  return s;
}
let counter = 0;
const act = (
  s: State,
  id: string,
  type: Parameters<typeof applyAction>[2]["type"],
  extra: Record<string, unknown> = {},
) => applyAction(s, id, { type, actionId: `a${++counter}`, ...extra }, 1000);
const payAllBoots = (state: State) => {
  let s = state;
  for (const p of active(s)) s = act(s, p.id, "boot");
  return s;
};
const start = (n = 4) => payAllBoots(act(lobby(n), "p0", "start"));
describe("Teen Patti engine", () => {
  it("defaults to 6 seats, ₹5000, ₹10 boot, ₹1000 cap and 60 seconds", () =>
    expect(defaults).toMatchObject({
      maxPlayers: 6,
      startingBalance: 5000,
      boot: 10,
      maxStake: 1000,
      turnTimerSeconds: 60,
    }));
  it("validates settings cross-field limits", () => {
    expect(
      settingsSchema.safeParse({ ...defaults, boot: 1000, startingBalance: 5000 }).success,
    ).toBe(false);
    expect(settingsSchema.safeParse({ ...defaults, minPlayersToStart: 7 }).success).toBe(false);
  });
  it("requires two ready players and host permission", () => {
    expect(() => act(lobby(1), "p0", "start")).toThrow("ILLEGAL_ACTION");
    const s = lobby();
    const p = s.players[1];
    if (p) p.ready = false;
    expect(() => act(s, "p0", "start")).toThrow("ILLEGAL_ACTION");
    expect(() => act(lobby(), "p1", "start")).toThrow("NOT_HOST");
  });
  it("requires mandatory boot from every player before bets start and conserves chips", () => {
    let s = act(lobby(3), "p0", "start");
    expect(s.status).toBe("BOOTING");
    expect(s.pot).toBe(0);
    expect(() => act(s, "p0", "bet", { amount: 10 })).toThrow("ILLEGAL_ACTION");
    s = act(s, "p0", "boot");
    expect(() => act(s, "p0", "boot")).toThrow("ILLEGAL_ACTION");
    expect(s.status).toBe("BOOTING");
    s = act(s, "p1", "boot");
    expect(s.status).toBe("BOOTING");
    s = act(s, "p2", "boot");
    expect(s.status).toBe("ACTIVE");
    expect(s.pot).toBe(30);
    expect(s.players.map((p) => p.balance)).toEqual([4990, 4990, 4990]);
    expect(chips(s)).toBe(15000);
  });
  it("3-player Seen/Blind cycle keeps Blind at half Seen and preserves Seen rate", () => {
    let s = start(3);
    s = act(s, "p0", "seen");
    s = act(s, "p0", "bet", { amount: 100 });
    expect(s.stake).toBe(50);
    // Blind p1 pays exact half (50)
    expect(getLegalBets(s, "p1")[0]).toBe(50);
    s = act(s, "p1", "bet", { amount: 50 });
    // Seen p2 sees cards and pays same base (100)
    s = act(s, "p2", "seen");
    expect(getLegalBets(s, "p2")[0]).toBe(100);
    // Odd Seen bets are blocked while custom integer Blind bets double cleanly for Seen
    expect(() => act(s, "p2", "bet", { amount: 125 })).toThrow("ILLEGAL_ACTION");
    s = act(s, "p2", "bet", { amount: 100 });
    expect(s.stake).toBe(50);
    expect(getLegalBets(s, "p0")[0]).toBe(100);
    s = act(s, "p0", "bet", { amount: 100 });
    expect(getLegalBets(s, "p1")[0]).toBe(50);
    s = act(s, "p1", "bet", { amount: 75 });
    expect(s.stake).toBe(75);
    expect(getLegalBets(s, "p2")[0]).toBe(150);
    expect(chips(s)).toBe(15000);
  });
  it("blind bets allow 1x/2x and preset dropdown amounts; seen bets double minimum", () => {
    let s = start();
    expect(getLegalBets(s, "p0")).toEqual([
      10, 20, 30, 40, 50, 60, 70, 80, 90, 100, 150, 200, 250, 300, 400, 500,
    ]);
    s = act(s, "p0", "seen");
    expect(getLegalBets(s, "p0")).toEqual([
      20, 30, 40, 50, 60, 70, 80, 90, 100, 150, 200, 250, 300, 400, 500,
    ]);
    // Multi-select sum (e.g. 100 + 20 = 120, or raising 930 seen by +50 -> 980) is legal while staying under cap
    s = act(s, "p0", "bet", { amount: 930 });
    expect(s.stake).toBe(465);
    s = act(s, "p1", "seen");
    s = act(s, "p1", "bet", { amount: 980 });
    expect(s.stake).toBe(490);
    expect(s.pot).toBe(40 + 930 + 980);
  });
  it("filters stake cap and insufficient balance", () => {
    const s = start();
    s.stake = 1000;
    expect(getLegalBets(s, "p0")).toEqual([1000]);
    const p = s.players[0];
    if (p) p.balance = 9;
    expect(getLegalBets(s, "p0")).toEqual([]);
  });
  it("rejects fractional, negative, odd seen, forged and out-of-turn bets", () => {
    let s = start();
    expect(() => act(s, "p1", "bet", { amount: 10 })).toThrow("NOT_YOUR_TURN");
    for (const amount of [-1, 10.5, 5, 9999])
      expect(() => act(s, "p0", "bet", { amount })).toThrow("ILLEGAL_ACTION");
    s = act(s, "p0", "seen");
    expect(() => act(s, "p0", "bet", { amount: 25 })).toThrow("ILLEGAL_ACTION");
    expect(() => act(s, "forged", "pack")).toThrow("INVALID_SESSION");
  });
  it("action ids are idempotent", () => {
    const s = start();
    const a = { type: "bet" as const, actionId: "same", amount: 10 };
    const t = applyAction(s, "p0", a, 1000);
    expect(applyAction(t, "p0", a, 2000)).toEqual(t);
  });
  it("pack with two active players automatically wins and settles pot without host confirm", () => {
    let s = start(2);
    s = act(s, "p0", "pack");
    expect(s.status).toBe("COMPLETED");
    expect(s.pot).toBe(0);
    expect(s.players[1]?.balance).toBe(5010);
    expect(s.results).toHaveLength(1);
    expect(s.results[0]?.winner).toBe("p1");
    expect(s.results[0]?.amount).toBe(20);
    expect(chips(s)).toBe(10000);
  });
  it("only two players can show, paying one chaal", () => {
    expect(() => act(start(), "p0", "show")).toThrow("ILLEGAL_ACTION");
    const s = act(start(2), "p0", "show");
    expect(s.pot).toBe(30);
    expect(s.status).toBe("REVIEW");
    expect(s.undo).toBeNull();
    expect(() => act(s, "p0", "undo")).toThrow("ILLEGAL_ACTION");
    expect(chips(s)).toBe(10000);
  });
  it("only host can announce/confirm winner and correction conserves chips", () => {
    let s = act(start(2), "p0", "show");
    expect(() => act(s, "p1", "propose", { target: "p1" })).toThrow("NOT_HOST");
    expect(() => act(s, "p1", "confirm")).toThrow("NOT_HOST");
    s = act(s, "p0", "propose", { target: "p1" });
    s = act(s, "p0", "confirm");
    expect(s.pot).toBe(0);
    expect(s.players[1]?.balance).toBe(5020);
    expect(chips(s)).toBe(10000);
    const again = act(s, "p0", "confirm");
    expect(again.results.length).toBe(1);
    s = act(s, "p0", "correct", { target: "p0" });
    expect(chips(s)).toBe(10000);
    expect(s.results[0]?.winner).toBe("p0");
  });
  it("host can directly confirm winner with target even if host folded", () => {
    let s = start(3);
    s = act(s, "p0", "pack");
    s = act(s, "p1", "show");
    expect(() => act(s, "p1", "confirm", { target: "p1" })).toThrow("NOT_HOST");
    s = act(s, "p0", "confirm", { target: "p2" });
    expect(s.status).toBe("COMPLETED");
    expect(s.results[0]?.winner).toBe("p2");
    expect(chips(s)).toBe(15000);
  });
  it("undo restores balances and pot exactly without copying events or results into undo", () => {
    const s = start();
    s.results.push({
      round: 0,
      winner: "p0",
      amount: 10,
      previous: 4990,
      balance: 5000,
      duration: 100,
    });
    let t = act(s, "p0", "bet", { amount: 20 });
    expect(t.undo).not.toBeNull();
    expect("events" in t.undo!).toBe(false);
    expect("results" in t.undo!).toBe(false);
    t = act(t, "p0", "undo");
    expect(t.pot).toBe(s.pot);
    expect(t.players.map((p) => p.balance)).toEqual(s.players.map((p) => p.balance));
    expect(t.results).toHaveLength(1);
    expect(t.events.at(-1)?.type).toBe("undo");
  });
  it("opens sideshow from 1st chaal, auto-forwards rejection with 3 players, and supports up to 5 further requests with >3 players", () => {
    let s3 = start(3);
    expect(() => act(s3, "p0", "sideshow", { target: "p1" })).toThrow("ILLEGAL_ACTION");
    s3 = act(s3, "p0", "seen");
    expect(canSideshow(s3, "p0")).toBe(true);
    s3 = act(s3, "p0", "sideshow", { target: "p1" });
    expect(s3.sideshow?.target).toBe("p1");
    // In a 3-player group, rejection auto-forwards to the remaining 3rd player
    s3 = act(s3, "p1", "respond", { accept: false });
    expect(s3.sideshow?.status).toBe("PENDING");
    expect(s3.sideshow?.target).toBe("p2");
    s3 = act(s3, "p2", "respond", { accept: false });
    expect(s3.sideshow).toBe(null);
    expect(canSideshow(s3, "p0")).toBe(false);

    // With >3 active players, rejection prompts requester again and disables declined players (up to 5 further requests)
    let s7 = start(7);
    s7 = act(s7, "p0", "seen");
    s7 = act(s7, "p0", "sideshow", { target: "p1" });
    s7 = act(s7, "p1", "respond", { accept: false });
    expect(s7.sideshow).toBeNull();
    expect(s7.sideshowRechoose).toBe(true);
    expect(s7.sideshowDeclined).toEqual(["p1"]);
    expect(() => act(s7, "p0", "sideshow", { target: "p1" })).toThrow("ILLEGAL_ACTION");

    for (const nextTarget of ["p2", "p3", "p4", "p5", "p6"] as const) {
      s7 = act(s7, "p0", "sideshow", { target: nextTarget });
      expect(s7.sideshow?.target).toBe(nextTarget);
      s7 = act(s7, nextTarget, "respond", { accept: false });
    }
    expect(s7.sideshowRequestsCount).toBe(6);
    expect(s7.sideshowUsedThisTurn).toBe(true);
    expect(canSideshow(s7, "p0")).toBe(false);
  });
  it("accepted sideshow tie folds requester by default", () => {
    let s = start();
    s = act(s, "p0", "seen");
    s = act(s, "p3", "seen");
    s = act(s, "p0", "sideshow");
    s = act(s, "p3", "respond", { accept: true });
    s = act(s, "p0", "sideshow-result");
    expect(s.players[0]?.status).toBe("FOLDED");
    expect(chips(s)).toBe(20000);
  });
  it("pause and kick require host", () => {
    expect(() => act(start(), "p1", "pause")).toThrow("NOT_HOST");
    expect(() => act(start(), "p1", "kick", { target: "p2" })).toThrow("NOT_HOST");
    const s = act(start(), "p0", "pause");
    expect(getLegalBets(s, "p0")).toEqual([]);
  });
  it("next round carries balances and boot", () => {
    let s = act(start(2), "p0", "pack");
    expect(s.status).toBe("COMPLETED");
    s = act(s, "p0", "next");
    expect(s.round).toBe(2);
    expect(s.status).toBe("BOOTING");
    expect(s.pot).toBe(0);
    s = payAllBoots(s);
    expect(s.status).toBe("ACTIVE");
    expect(s.pot).toBe(20);
    expect(chips(s)).toBe(10000);
  });
  it("short show pays remaining seven chips and conserves the pot", () => {
    const s = start(2);
    const p = s.players[0];
    const other = s.players[1];
    if (!p || !other) throw new Error("fixture");
    other.balance += p.balance - 7;
    p.balance = 7;
    const t = act(s, "p0", "show");
    expect(t.players[0]?.balance).toBe(0);
    expect(t.pot).toBe(27);
    expect(chips(t)).toBe(10000);
  });
  it("undo never rolls sequence or turn fencing backwards", () => {
    let s = start();
    s = act(s, "p0", "bet", { amount: 10 });
    s = act(s, "p1", "bet", { amount: 10 });
    const sequence = s.sequence;
    const turnNumber = s.turnNumber;
    const before = structuredClone(s);
    const t = act(s, "p0", "undo");
    expect(t.sequence).toBe(sequence + 1);
    expect(t.turnNumber).toBe(turnNumber + 1);
    expect(s).toEqual(before);
  });
  it("cannot resurrect a folded player mid-round", () => {
    const s = act(start(), "p0", "pack");
    expect(() => act(s, "p0", "rejoin", { target: "p0" })).toThrow("ILLEGAL_ACTION");
  });
  it("rejects unsafe balances and contributions", () => {
    const s = start();
    const p = s.players[0];
    if (!p) throw new Error("fixture");
    p.contribution = 10.5;
    expect(() => act(s, "p0", "pack")).toThrow("VALIDATION_ERROR");
    p.contribution = 10;
    p.balance = Number.MAX_SAFE_INTEGER;
    expect(() => act(s, "p0", "pack")).toThrow("VALIDATION_ERROR");
  });
  it("does not authorize a forged actor via a duplicate id", () => {
    const s = start();
    const action = { type: "bet" as const, actionId: "duplicate-auth", amount: 10 };
    const t = applyAction(s, "p0", action, 1000);
    expect(() => applyAction(t, "forged", action, 1000)).toThrow("INVALID_SESSION");
  });
  it("timeout is deterministic, immutable and conserves chips when autoPackDisconnected is enabled", () => {
    const s = start();
    s.settings.autoPackDisconnected = true;
    const before = structuredClone(s);
    const t = expireRound(s, 61001);
    expect(t.players[0]?.status).toBe("FOLDED");
    expect(t.turn).toBe("p1");
    expect(t.sequence).toBe(s.sequence + 1);
    expect(t.events.at(-1)?.actor).toBe("SYSTEM");
    expect(chips(t)).toBe(20000);
    expect(s).toEqual(before);
    expect(expireRound(s, 61001)).toEqual(t);
    expect(expireRound(t, 61001)).toBe(t);
  });
  it("does not expire early, paused, connected or disabled turns", () => {
    const s = start();
    expect(expireRound(s, 100000)).toBe(s);
    s.settings.autoPackDisconnected = true;
    expect(expireRound(s, 60000)).toBe(s);
    s.paused = true;
    expect(expireRound(s, 70000)).toBe(s);
    s.paused = false;
    const p = s.players[0];
    if (!p) throw new Error("fixture");
    p.lastSeen = 65000;
    expect(expireRound(s, 70000)).toBe(s);
  });
  it("sideshow timeout is recorded and cannot be requested again that turn", () => {
    let s = start();
    s = act(s, "p0", "seen");
    s = act(s, "p3", "seen");
    s = act(s, "p0", "sideshow");
    const t = expireRound(s, 31000);
    expect(t.sideshow).toBeNull();
    expect(t.turn).toBe("p0");
    expect(t.deadline).toBe(91000);
    expect(t.events.at(-1)?.type).toBe("sideshow-timeout");
    expect(canSideshow(t, "p0")).toBe(false);
    expect(expireRound(t, 31000)).toBe(t);
  });
  it("pause blocks response and freezes pending expiry", () => {
    let s = start();
    s = act(s, "p0", "seen");
    s = act(s, "p3", "seen");
    s = act(s, "p0", "sideshow");
    s = act(s, "p0", "pause");
    expect(() => act(s, "p3", "respond", { accept: true })).toThrow("ILLEGAL_ACTION");
    expect(expireRound(s, 40000)).toBe(s);
    const t = act(s, "p0", "resume");
    expect(t.sideshow?.deadline).toBe(31000);
  });
  it("leaving a pending sideshow clears its target", () => {
    let s = start();
    s = act(s, "p0", "seen");
    s = act(s, "p3", "seen");
    s = act(s, "p0", "sideshow");
    s = act(s, "p3", "leave");
    expect(s.sideshow).toBeNull();
    expect(s.players[3]?.removed).toBe(true);
    expect(chips(s)).toBe(20000);
  });
  it("cannot fold the very last active player without leaving a winner", () => {
    const s = act(start(2), "p0", "show");
    expect(s.status).toBe("REVIEW");
    const settled = act(s, "p1", "leave");
    expect(settled.status).toBe("COMPLETED");
    expect(settled.pot).toBe(0);
    expect(settled.results[0]?.winner).toBe("p0");
    expect(chips(settled)).toBe(10000);
  });
  it("accepted comparison timeout advances instead of leaving a stuck turn", () => {
    let s = start();
    s = act(s, "p0", "seen");
    s = act(s, "p3", "seen");
    s = act(s, "p0", "sideshow");
    s = act(s, "p3", "respond", { accept: true });
    const t = expireRound(s, 121000, "trusted-timeout-id");
    expect(t.sideshow).toBeNull();
    expect(t.turn).toBe("p1");
    expect(t.turnNumber).toBe(2);
    expect(t.events.at(-1)?.id).toBe("trusted-timeout-id");
    expect(chips(t)).toBe(20000);
  });
  it("host can declare tie at showdown and split the pot evenly while conserving chips", () => {
    let s = act(start(2), "p0", "show");
    expect(s.status).toBe("REVIEW");
    expect(s.pot).toBe(30);
    expect(() => act(s, "p1", "tie")).toThrow("NOT_HOST");
    s = act(s, "p0", "tie");
    expect(s.status).toBe("COMPLETED");
    expect(s.pot).toBe(0);
    expect(s.players[0]?.balance).toBe(4995);
    expect(s.players[1]?.balance).toBe(5005);
    expect(s.results[0]?.winners).toEqual(["p0", "p1"]);
    expect(s.results[0]?.payouts).toEqual({ p0: 15, p1: 15 });
    expect(chips(s)).toBe(10000);
  });
  it("conserves chips throughout 100 randomized legal rounds", () => {
    for (let run = 0; run < 100; run++) {
      let s = start();
      for (let i = 0; i < 30 && s.status === "ACTIVE"; i++) {
        const bets = getLegalBets(s, s.turn);
        const bet = bets[(run + i) % bets.length];
        s = bet && i % 4 !== 3 ? act(s, s.turn, "bet", { amount: bet }) : act(s, s.turn, "pack");
        expect(chips(s)).toBe(20000);
        expect(s.players.every((p) => p.balance >= 0)).toBe(true);
      }
      while (s.status === "ACTIVE") s = act(s, s.turn, "pack");
      if (s.status === "REVIEW") s = act(s, "p0", "confirm");
      expect(s.status).toBe("COMPLETED");
      expect(chips(s)).toBe(20000);
    }
  });
});

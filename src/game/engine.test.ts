import { describe, it, expect } from "vitest";
import { applyAction, expireRound, newPlayer, newRoom, getLegalBets, chips, active, canSideshow } from "./engine";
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
const start = (n = 4) => act(lobby(n), "p0", "start");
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
  it("collects equal boot and conserves chips", () => {
    const s = start();
    expect(s.pot).toBe(40);
    expect(s.players.map((p) => p.balance)).toEqual([4990, 4990, 4990, 4990]);
    expect(chips(s)).toBe(20000);
  });
  it("blind bets are 1x / 2x and seen bets are 2x / 4x", () => {
    let s = start();
    expect(getLegalBets(s, "p0")).toEqual([10, 20]);
    s = act(s, "p0", "seen");
    expect(getLegalBets(s, "p0")).toEqual([20, 40]);
    s = act(s, "p0", "bet", { amount: 40 });
    expect(s.stake).toBe(20);
    expect(s.pot).toBe(80);
  });
  it("filters stake cap and insufficient balance", () => {
    const s = start();
    s.stake = 1000;
    expect(getLegalBets(s, "p0")).toEqual([1000]);
    const p = s.players[0];
    if (p) p.balance = 9;
    expect(getLegalBets(s, "p0")).toEqual([]);
  });
  it("rejects fractional, negative, forged and out-of-turn bets", () => {
    const s = start();
    expect(() => act(s, "p1", "bet", { amount: 10 })).toThrow("NOT_YOUR_TURN");
    for (const amount of [-1, 10.5, 30])
      expect(() => act(s, "p0", "bet", { amount })).toThrow("ILLEGAL_ACTION");
    expect(() => act(s, "forged", "pack")).toThrow("INVALID_SESSION");
  });
  it("action ids are idempotent", () => {
    const s = start();
    const a = { type: "bet" as const, actionId: "same", amount: 10 };
    const t = applyAction(s, "p0", a, 1000);
    expect(applyAction(t, "p0", a, 2000)).toEqual(t);
  });
  it("fold retains boot and proposes the last player", () => {
    let s = start(2);
    s = act(s, "p0", "pack");
    expect(s.pot).toBe(20);
    expect(s.proposal).toBe("p1");
    expect(s.status).toBe("REVIEW");
  });
  it("only two players can show, paying one chaal", () => {
    expect(() => act(start(), "p0", "show")).toThrow("ILLEGAL_ACTION");
    const s = act(start(2), "p0", "show");
    expect(s.pot).toBe(30);
    expect(s.status).toBe("REVIEW");
  });
  it("settles exactly once and correction conserves chips", () => {
    let s = act(start(2), "p0", "show");
    s = act(s, "p1", "propose", { target: "p1" });
    expect(() => act(s, "p1", "confirm")).toThrow("NOT_HOST");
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
  it("undo restores balances and pot exactly", () => {
    const s = start();
    let t = act(s, "p0", "bet", { amount: 20 });
    t = act(t, "p0", "undo");
    expect(t.pot).toBe(s.pot);
    expect(t.players.map((p) => p.balance)).toEqual(s.players.map((p) => p.balance));
    expect(t.events.at(-1)?.type).toBe("undo");
  });
  it("sideshow requires previous seen player; decline continues turn", () => {
    let s = start();
    expect(() => act(s, "p0", "sideshow")).toThrow("ILLEGAL_ACTION");
    s = act(s, "p0", "seen");
    s = act(s, "p3", "seen");
    s = act(s, "p0", "sideshow");
    expect(s.sideshow?.target).toBe("p3");
    s = act(s, "p3", "respond", { accept: false });
    expect(s.sideshow).toBe(null);
    expect(s.turn).toBe("p0");
    expect(canSideshow(s, "p0")).toBe(false);
    expect(() => act(s, "p0", "sideshow")).toThrow("ILLEGAL_ACTION");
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
    s = act(s, "p0", "confirm");
    s = act(s, "p0", "next");
    expect(s.round).toBe(2);
    expect(s.pot).toBe(20);
    expect(chips(s)).toBe(10000);
  });
  it("short show pays remaining seven chips and conserves the pot", () => {
    const s = start(2); const p = s.players[0]; const other = s.players[1];
    if (!p || !other) throw new Error("fixture"); other.balance += p.balance - 7; p.balance = 7;
    const t = act(s, "p0", "show");
    expect(t.players[0]?.balance).toBe(0); expect(t.pot).toBe(27); expect(chips(t)).toBe(10000);
  });
  it("undo never rolls sequence or turn fencing backwards", () => {
    let s = start(); s = act(s, "p0", "bet", { amount: 10 }); s = act(s, "p1", "bet", { amount: 10 });
    const sequence = s.sequence; const turnNumber = s.turnNumber; const before = structuredClone(s);
    const t = act(s, "p0", "undo");
    expect(t.sequence).toBe(sequence + 1); expect(t.turnNumber).toBe(turnNumber + 1); expect(s).toEqual(before);
  });
  it("cannot resurrect a folded player mid-round", () => {
    const s = act(start(), "p0", "pack"); expect(() => act(s, "p0", "rejoin", { target: "p0" })).toThrow("ILLEGAL_ACTION");
  });
  it("rejects unsafe balances and contributions", () => {
    const s = start(); const p = s.players[0]; if (!p) throw new Error("fixture"); p.contribution = 10.5;
    expect(() => act(s, "p0", "pack")).toThrow("VALIDATION_ERROR"); p.contribution = 10; p.balance = Number.MAX_SAFE_INTEGER;
    expect(() => act(s, "p0", "pack")).toThrow("VALIDATION_ERROR");
  });
  it("does not authorize a forged actor via a duplicate id", () => {
    const s = start(); const action = { type: "bet" as const, actionId: "duplicate-auth", amount: 10 };
    const t = applyAction(s, "p0", action, 1000); expect(() => applyAction(t, "forged", action, 1000)).toThrow("INVALID_SESSION");
  });
  it("timeout is deterministic, immutable and conserves chips", () => {
    const s = start(); const before = structuredClone(s); const t = expireRound(s, 61001);
    expect(t.players[0]?.status).toBe("FOLDED"); expect(t.turn).toBe("p1"); expect(t.sequence).toBe(s.sequence + 1);
    expect(t.events.at(-1)?.actor).toBe("SYSTEM"); expect(chips(t)).toBe(20000); expect(s).toEqual(before);
    expect(expireRound(s, 61001)).toEqual(t); expect(expireRound(t, 61001)).toBe(t);
  });
  it("does not expire early, paused, connected or disabled turns", () => {
    const s = start(); expect(expireRound(s, 60000)).toBe(s);
    s.paused = true; expect(expireRound(s, 70000)).toBe(s); s.paused = false;
    const p = s.players[0]; if (!p) throw new Error("fixture"); p.lastSeen = 65000; expect(expireRound(s, 70000)).toBe(s);
    s.settings.autoPackDisconnected = false; expect(expireRound(s, 100000)).toBe(s);
  });
  it("sideshow timeout is recorded and cannot be requested again that turn", () => {
    let s = start(); s = act(s, "p0", "seen"); s = act(s, "p3", "seen"); s = act(s, "p0", "sideshow");
    const t = expireRound(s, 31000); expect(t.sideshow).toBeNull(); expect(t.turn).toBe("p0");
    expect(t.deadline).toBe(91000); expect(t.events.at(-1)?.type).toBe("sideshow-timeout");
    expect(canSideshow(t, "p0")).toBe(false); expect(expireRound(t, 31000)).toBe(t);
  });
  it("pause blocks response and freezes pending expiry", () => {
    let s = start(); s = act(s, "p0", "seen"); s = act(s, "p3", "seen"); s = act(s, "p0", "sideshow"); s = act(s, "p0", "pause");
    expect(() => act(s, "p3", "respond", { accept: true })).toThrow("ILLEGAL_ACTION"); expect(expireRound(s, 40000)).toBe(s);
    const t = act(s, "p0", "resume"); expect(t.sideshow?.deadline).toBe(31000);
  });
  it("leaving a pending sideshow clears its target", () => {
    let s = start(); s = act(s, "p0", "seen"); s = act(s, "p3", "seen"); s = act(s, "p0", "sideshow"); s = act(s, "p3", "leave");
    expect(s.sideshow).toBeNull(); expect(s.players[3]?.removed).toBe(true); expect(chips(s)).toBe(20000);
  });
  it("cannot remove the last pending winner before settling chips", () => {
    const s = act(start(2), "p0", "pack");
    expect(() => act(s, "p1", "leave")).toThrow("ILLEGAL_ACTION");
    expect(() => act(s, "p0", "kick", { target: "p1" })).toThrow("ILLEGAL_ACTION");
    expect(s.proposal).toBe("p1"); expect(s.pot).toBe(20);
  });
  it("accepted comparison timeout advances instead of leaving a stuck turn", () => {
    let s = start(); s = act(s, "p0", "seen"); s = act(s, "p3", "seen"); s = act(s, "p0", "sideshow"); s = act(s, "p3", "respond", { accept: true });
    const t = expireRound(s, 121000, "trusted-timeout-id");
    expect(t.sideshow).toBeNull(); expect(t.turn).toBe("p1"); expect(t.turnNumber).toBe(2);
    expect(t.events.at(-1)?.id).toBe("trusted-timeout-id"); expect(chips(t)).toBe(20000);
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
      s = act(s, "p0", "confirm");
      expect(chips(s)).toBe(20000);
    }
  });
});

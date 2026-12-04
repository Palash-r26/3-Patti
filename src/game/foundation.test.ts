import { describe, expect, it } from "vitest";
import type { RoundState } from "./types.js";
import { isMoney, isPositiveMoney, splitPot } from "./money.js";
import { activePlayers, findPlayer, isActive, neighbourActive } from "./turn.js";
import {
  betMultipliers,
  stakeAfterBet,
  formulaBets,
  getLegalBets,
  fullShowCost,
  checkSideshowRequest,
  checkShow,
} from "./betting.js";
function round(): RoundState {
  return {
    roundNumber: 1,
    settings: {
      boot: 10,
      maxStake: 1000,
      blindEnabled: true,
      sideshowEnabled: true,
      showEnabled: true,
      tieRule: "requesterLoses",
    },
    hostId: "a",
    players: [
      { id: "a", seat: 0, balance: 90, status: "SEEN", contribution: 10 },
      { id: "b", seat: 1, balance: 90, status: "BLIND", contribution: 10 },
      { id: "c", seat: 2, balance: 90, status: "SEEN", contribution: 10 },
    ],
    pot: 30,
    currentStake: 10,
    phase: "BETTING",
    paused: false,
    turnPlayerId: "a",
    turnNumber: 1,
    sideshow: null,
    sideshowUsedThisTurn: false,
    showRequestedBy: null,
    proposal: null,
    settlement: null,
    processedActionIds: [],
    sequence: 1,
  };
}
describe("integer money", () => {
  it.each([0, 1, Number.MAX_SAFE_INTEGER])("accepts whole nonnegative rupees %s", (n) =>
    expect(isMoney(n)).toBe(true),
  );
  it.each([-1, 0.5, NaN, Infinity, Number.MAX_SAFE_INTEGER + 1, "10", null, undefined])(
    "rejects invalid money %s",
    (n) => expect(isMoney(n)).toBe(false),
  );
  it("positive money excludes zero", () => {
    expect(isPositiveMoney(0)).toBe(false);
    expect(isPositiveMoney(1)).toBe(true);
  });
  it("awards all remainder to the first winner", () => expect(splitPot(10, 3)).toEqual([4, 3, 3]));
  it("splits zero and single-winner pots", () => {
    expect(splitPot(0, 2)).toEqual([0, 0]);
    expect(splitPot(10, 1)).toEqual([10]);
  });
  it.each([
    [10, 0],
    [10, -1],
    [10, 1.5],
    [-1, 2],
    [1.5, 2],
  ])("rejects invalid split %s / %s", (total, count) =>
    expect(() => splitPot(total, count)).toThrow("VALIDATION_ERROR"),
  );
});
describe("circular seat order", () => {
  it("only blind and seen players are active", () => {
    const s = round();
    const p = s.players[0];
    if (!p) throw new Error("fixture");
    expect(isActive(p)).toBe(true);
    p.status = "FOLDED";
    expect(isActive(p)).toBe(false);
    p.status = "OUT";
    expect(isActive(p)).toBe(false);
    p.status = "BLIND";
    expect(isActive(p)).toBe(true);
  });
  it("sorts active seats without mutating input", () => {
    const s = round();
    s.players.reverse();
    expect(activePlayers(s).map((p) => p.id)).toEqual(["a", "b", "c"]);
    expect(s.players.map((p) => p.id)).toEqual(["c", "b", "a"]);
  });
  it("wraps forward and backward", () => {
    const s = round();
    expect(neighbourActive(s, "a", -1)?.id).toBe("c");
    expect(neighbourActive(s, "c", 1)?.id).toBe("a");
  });
  it("navigates from folded seats and skips out seats", () => {
    const s = round();
    const a = s.players[0];
    const b = s.players[1];
    if (!a || !b) throw new Error("fixture");
    a.status = "FOLDED";
    b.status = "OUT";
    expect(neighbourActive(s, "a", 1)?.id).toBe("c");
    expect(neighbourActive(s, "a", -1)?.id).toBe("c");
  });
  it("never selects self or a seat for an unknown player", () => {
    const s = round();
    s.players = s.players.slice(0, 1);
    expect(neighbourActive(s, "a", 1)).toBeUndefined();
    expect(neighbourActive(s, "missing", -1)).toBeUndefined();
    expect(findPlayer(s, "missing")).toBeUndefined();
  });
});
describe("shared betting", () => {
  it("blind uses 1/2 and seen uses 2/4 multipliers", () => {
    expect(betMultipliers("BLIND")).toEqual([1, 2]);
    expect(betMultipliers("SEEN")).toEqual([2, 4]);
  });
  it("seen stake is half the paid amount", () => {
    expect(stakeAfterBet("BLIND", 20)).toBe(20);
    expect(stakeAfterBet("SEEN", 40)).toBe(20);
  });
  it("formula ignores turn, pause and balance", () => {
    const s = round();
    s.paused = true;
    s.turnPlayerId = "b";
    const p = s.players[0];
    if (!p) throw new Error("fixture");
    p.balance = 0;
    expect(formulaBets(s, p)).toEqual([20, 40]);
    expect(getLegalBets(s, "a")).toEqual([]);
  });
  it("cap applies to normalized stake, not seen payment", () => {
    const s = round();
    s.currentStake = 1000;
    const p = s.players[0];
    if (!p) throw new Error("fixture");
    p.balance = 10000;
    expect(formulaBets(s, p)).toEqual([2000]);
    expect(getLegalBets(s, "a")).toEqual([2000]);
  });
  it("filters unaffordable bets", () => {
    const s = round();
    const p = s.players[0];
    if (!p) throw new Error("fixture");
    p.balance = 25;
    expect(getLegalBets(s, "a")).toEqual([20]);
  });
  it.each(["SIDESHOW_PENDING", "SIDESHOW_COMPARE", "AWAITING_WINNER", "COMPLETED"] as const)(
    "blocks bets in %s",
    (phase) => {
      const s = round();
      s.phase = phase;
      expect(getLegalBets(s, "a")).toEqual([]);
    },
  );
  it("rejects missing, folded, paused and out-of-turn players", () => {
    const s = round();
    expect(getLegalBets(s, "missing")).toEqual([]);
    expect(getLegalBets(s, "b")).toEqual([]);
    s.paused = true;
    expect(getLegalBets(s, "a")).toEqual([]);
    s.paused = false;
    const p = s.players[0];
    if (!p) throw new Error("fixture");
    p.status = "FOLDED";
    expect(getLegalBets(s, "a")).toEqual([]);
  });
  it("rejects overflowing formula amounts", () => {
    const s = round();
    s.currentStake = Number.MAX_SAFE_INTEGER;
    s.settings.maxStake = Number.MAX_SAFE_INTEGER;
    const p = s.players[0];
    if (!p) throw new Error("fixture");
    expect(formulaBets(s, p)).toEqual([]);
  });
});
describe("sideshow prerequisites", () => {
  it("selects nearest previous active seen player", () =>
    expect(checkSideshowRequest(round(), "a")).toEqual({ ok: true, value: { targetId: "c" } }));
  it("unknown player is illegal", () =>
    expect(checkSideshowRequest(round(), "missing")).toMatchObject({
      ok: false,
      code: "ILLEGAL_ACTION",
    }));
  it("requires the current turn", () =>
    expect(checkSideshowRequest(round(), "c")).toMatchObject({ ok: false, code: "NOT_YOUR_TURN" }));
  it("requires enabled sideshows", () => {
    const s = round();
    s.settings.sideshowEnabled = false;
    expect(checkSideshowRequest(s, "a").ok).toBe(false);
  });
  it("requires betting phase", () => {
    const s = round();
    s.phase = "SIDESHOW_PENDING";
    expect(checkSideshowRequest(s, "a").ok).toBe(false);
  });
  it("requires a seen requester", () => {
    const s = round();
    const p = s.players[0];
    if (!p) throw new Error("fixture");
    p.status = "BLIND";
    expect(checkSideshowRequest(s, "a").ok).toBe(false);
  });
  it("requires three active players", () => {
    const s = round();
    s.players.pop();
    expect(checkSideshowRequest(s, "a").ok).toBe(false);
  });
  it("prevents repeat requests within a turn", () => {
    const s = round();
    s.sideshowUsedThisTurn = true;
    expect(checkSideshowRequest(s, "a").ok).toBe(false);
  });
  it("allows targeting any active player (including blind) from first chaal and blocks declined players", () => {
    const s = round();
    const p = s.players[2];
    if (!p) throw new Error("fixture");
    p.status = "BLIND";
    expect(checkSideshowRequest(s, "a", "b")).toEqual({ ok: true, value: { targetId: "b" } });
    s.sideshowDeclined = ["b"];
    expect(checkSideshowRequest(s, "a", "b").ok).toBe(false);
    expect(checkSideshowRequest(s, "a", "c")).toEqual({ ok: true, value: { targetId: "c" } });
    s.sideshowRequestsCount = 6;
    expect(checkSideshowRequest(s, "a", "c").ok).toBe(false);
  });
  it("blocks sideshows while paused", () => {
    const s = round();
    s.paused = true;
    expect(checkSideshowRequest(s, "a").ok).toBe(false);
  });
});
describe("show prerequisites and short shows", () => {
  const two = () => {
    const s = round();
    s.players.pop();
    return s;
  };
  it("charges 1x blind and 2x seen stake", () => {
    const s = two();
    const a = s.players[0];
    const b = s.players[1];
    if (!a || !b) throw new Error("fixture");
    expect(fullShowCost(s, a)).toBe(20);
    expect(fullShowCost(s, b)).toBe(10);
  });
  it("requires exactly two active players", () => expect(checkShow(round(), "a").ok).toBe(false));
  it("requires enabled shows", () => {
    const s = two();
    s.settings.showEnabled = false;
    expect(checkShow(s, "a").ok).toBe(false);
  });
  it("requires betting phase", () => {
    const s = two();
    s.phase = "AWAITING_WINNER";
    expect(checkShow(s, "a").ok).toBe(false);
  });
  it("requires the current turn", () =>
    expect(checkShow(two(), "b")).toMatchObject({ ok: false, code: "NOT_YOUR_TURN" }));
  it("requires a known active player", () => expect(checkShow(two(), "missing").ok).toBe(false));
  it("blocks a paused show", () => {
    const s = two();
    s.paused = true;
    expect(checkShow(s, "a").ok).toBe(false);
  });
  it("full show costs twenty for a seen player at stake ten", () =>
    expect(checkShow(two(), "a")).toEqual({ ok: true, value: { cost: 20, short: false } }));
  it("short show uses the entire remaining balance", () => {
    const s = two();
    const p = s.players[0];
    if (!p) throw new Error("fixture");
    p.balance = 7;
    expect(checkShow(s, "a")).toEqual({ ok: true, value: { cost: 7, short: true } });
  });
  it("zero balance still allows a zero-cost short show", () => {
    const s = two();
    const p = s.players[0];
    if (!p) throw new Error("fixture");
    p.balance = 0;
    expect(checkShow(s, "a")).toEqual({ ok: true, value: { cost: 0, short: true } });
  });
});

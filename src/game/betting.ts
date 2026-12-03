import type { PlayerState, PlayerStatus, RoundState } from "./types.js";
import { isMoney, isPositiveMoney } from "./money.js";
import { activePlayers, findPlayer, isActive, neighbourActive } from "./turn.js";
export function betMultipliers(status: PlayerStatus): [number, number] {
  return status === "BLIND" ? [1, 2] : [2, 4];
}
export function stakeAfterBet(status: PlayerStatus, amount: number): number {
  return status === "BLIND" ? amount : amount / 2;
}
export function formulaBets(s: RoundState, p: PlayerState): number[] {
  if (!isActive(p) || !isPositiveMoney(s.currentStake) || !isPositiveMoney(s.settings.maxStake))
    return [];
  return betMultipliers(p.status)
    .map((m) => m * s.currentStake)
    .filter(
      (amount) => isPositiveMoney(amount) && stakeAfterBet(p.status, amount) <= s.settings.maxStake,
    );
}
export const CHAAL_PRESETS = [
  10, 20, 30, 40, 50, 60, 70, 80, 90, 100, 150, 200, 250, 300, 400, 500,
] as const;

export function getLegalBets(s: RoundState, playerId: string): number[] {
  const p = findPlayer(s, playerId);
  if (!p || s.paused || s.phase !== "BETTING" || s.turnPlayerId !== playerId || !isMoney(p.balance))
    return [];
  return formulaBets(s, p).filter((amount) => amount <= p.balance);
}

export function getChaalOptions(s: RoundState, playerId: string): number[] {
  const p = findPlayer(s, playerId);
  if (
    !p ||
    !isActive(p) ||
    s.paused ||
    s.phase !== "BETTING" ||
    s.turnPlayerId !== playerId ||
    !isMoney(p.balance) ||
    !isPositiveMoney(s.currentStake) ||
    !isPositiveMoney(s.settings.maxStake)
  ) {
    return [];
  }
  const minBet = (p.status === "BLIND" ? 1 : 2) * s.currentStake;
  const formula = formulaBets(s, p).filter((amount) => amount <= p.balance);
  const presets = CHAAL_PRESETS.filter(
    (amount) =>
      amount >= minBet &&
      amount <= p.balance &&
      (p.status === "BLIND" || amount % 2 === 0) &&
      stakeAfterBet(p.status, amount) <= s.settings.maxStake,
  );
  return Array.from(new Set([...formula, ...presets])).sort((a, b) => a - b);
}

export function isLegalBetAmount(s: RoundState, playerId: string, amount: number): boolean {
  if (!isPositiveMoney(amount)) return false;
  if (getChaalOptions(s, playerId).includes(amount)) return true;
  const p = findPlayer(s, playerId);
  if (
    !p ||
    !isActive(p) ||
    s.paused ||
    s.phase !== "BETTING" ||
    s.turnPlayerId !== playerId ||
    !isMoney(p.balance) ||
    !isPositiveMoney(s.currentStake) ||
    !isPositiveMoney(s.settings.maxStake)
  ) {
    return false;
  }
  const minBet = (p.status === "BLIND" ? 1 : 2) * s.currentStake;
  return (
    amount >= minBet &&
    amount <= p.balance &&
    ((amount - minBet) % 10 === 0 || amount % 10 === 0 || amount >= 500) &&
    (p.status === "BLIND" || amount % 2 === 0) &&
    stakeAfterBet(p.status, amount) <= s.settings.maxStake
  );
}
export function fullShowCost(s: RoundState, p: PlayerState): number {
  return (p.status === "BLIND" ? 1 : 2) * s.currentStake;
}
export type Check<T> =
  { ok: true; value: T } | { ok: false; code: "NOT_YOUR_TURN" | "ILLEGAL_ACTION"; message: string };
function illegal(message: string): Check<never> {
  return { ok: false, code: "ILLEGAL_ACTION", message };
}
export function checkSideshowRequest(s: RoundState, playerId: string): Check<{ targetId: string }> {
  const p = findPlayer(s, playerId);
  if (!p) return illegal("Unknown player");
  if (!s.settings.sideshowEnabled) return illegal("Sideshow is disabled");
  if (s.paused || s.phase !== "BETTING") return illegal("Round is not betting");
  if (s.turnPlayerId !== playerId)
    return { ok: false, code: "NOT_YOUR_TURN", message: "Wait for your turn" };
  if (p.status !== "SEEN") return illegal("Only seen players may request a sideshow");
  if (activePlayers(s).length < 3) return illegal("Sideshow needs at least three active players");
  if (s.sideshowUsedThisTurn) return illegal("Sideshow already used this turn");
  const target = neighbourActive(s, playerId, -1);
  if (!target || target.status !== "SEEN") return illegal("Previous active player must be seen");
  return { ok: true, value: { targetId: target.id } };
}
export function checkShow(
  s: RoundState,
  playerId: string,
): Check<{ cost: number; short: boolean }> {
  const p = findPlayer(s, playerId);
  if (!p) return illegal("Unknown player");
  if (!s.settings.showEnabled) return illegal("Show is disabled");
  if (s.paused || s.phase !== "BETTING") return illegal("Round is not betting");
  if (s.turnPlayerId !== playerId)
    return { ok: false, code: "NOT_YOUR_TURN", message: "Wait for your turn" };
  if (!isActive(p) || activePlayers(s).length !== 2)
    return illegal("Show needs exactly two active players");
  const full = fullShowCost(s, p);
  if (!isPositiveMoney(full) || !isMoney(p.balance)) return illegal("Invalid show amount");
  const cost = Math.min(full, p.balance);
  return { ok: true, value: { cost, short: cost < full } };
}

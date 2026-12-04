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
export const MAX_FURTHER_SIDESHOWS = 5;

export function checkSideshowRequest(
  s: RoundState,
  playerId: string,
  targetId?: string,
): Check<{ targetId: string }> {
  const p = findPlayer(s, playerId);
  if (!p) return illegal("Unknown player");
  if (!s.settings.sideshowEnabled) return illegal("Sideshow is disabled");
  if (s.paused || s.phase !== "BETTING") return illegal("Round is not betting");
  if (s.turnPlayerId !== playerId)
    return { ok: false, code: "NOT_YOUR_TURN", message: "Wait for your turn" };
  if (p.status !== "SEEN") return illegal("Only seen players may request a sideshow");
  const contenders = activePlayers(s);
  if (contenders.length < 3) return illegal("Sideshow needs at least three active players");
  if (s.sideshowUsedThisTurn) return illegal("Sideshow limit reached for this turn");
  const requestsUsed = s.sideshowRequestsCount ?? 0;
  if (requestsUsed >= 1 + MAX_FURTHER_SIDESHOWS)
    return illegal("Sideshow limit reached for this turn");
  const declined = new Set(s.sideshowDeclined ?? []);
  const eligible = contenders.filter((q) => q.id !== playerId && !declined.has(q.id));
  if (eligible.length === 0) return illegal("No remaining players for sideshow");
  if (targetId) {
    const chosen = eligible.find((q) => q.id === targetId);
    if (!chosen) return illegal("Selected player already declined or is inactive");
    return { ok: true, value: { targetId: chosen.id } };
  }
  const previous = neighbourActive(s, playerId, -1);
  const fallback = previous && !declined.has(previous.id) ? previous : eligible[0];
  if (!fallback) return illegal("No remaining players for sideshow");
  return { ok: true, value: { targetId: fallback.id } };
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

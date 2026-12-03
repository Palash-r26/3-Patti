import type { PlayerState, RoundState } from "./types.js";
export function isActive(p: PlayerState): boolean {
  return p.status === "BLIND" || p.status === "SEEN";
}
export function activePlayers(s: RoundState): PlayerState[] {
  return s.players.filter(isActive).sort((a, b) => a.seat - b.seat);
}
export function findPlayer(s: RoundState, id: string): PlayerState | undefined {
  return s.players.find((p) => p.id === id);
}
export function neighbourActive(
  s: RoundState,
  fromId: string,
  step: 1 | -1,
): PlayerState | undefined {
  const players = [...s.players].sort((a, b) => a.seat - b.seat);
  const from = players.findIndex((p) => p.id === fromId);
  if (from < 0) return undefined;
  for (let distance = 1; distance < players.length; distance++) {
    const p = players[(from + step * distance + players.length) % players.length];
    if (p && isActive(p)) return p;
  }
  return undefined;
}

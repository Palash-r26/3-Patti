import type { State } from "./shared.js";
import { SYSTEM_ACTOR, type RoundState } from "./types.js";
/** Compatibility boundary for existing persisted room snapshots; array position is the stable seat. */
export function roundState(s: State): RoundState {
  const result =
    s.status === "COMPLETED" ? s.results.findLast((r) => r.round === s.round) : undefined;
  const proposer = s.events.findLast((e) => e.round === s.round && e.type === "propose")?.actor;
  return {
    roundNumber: s.round,
    settings: s.settings,
    hostId: s.host,
    players: s.players.map((p, seat) => ({
      id: p.id,
      seat,
      balance: p.balance,
      contribution: p.contribution,
      status: p.removed ? "OUT" : p.status === "ACTIVE" ? (p.seen ? "SEEN" : "BLIND") : p.status,
    })),
    pot: s.pot,
    currentStake: s.stake,
    phase:
      s.status === "BOOTING"
        ? "BOOTING"
        : s.status === "ACTIVE"
          ? s.sideshow
            ? s.sideshow.status === "PENDING"
              ? "SIDESHOW_PENDING"
              : "SIDESHOW_COMPARE"
            : "BETTING"
          : s.status === "REVIEW"
            ? "AWAITING_WINNER"
            : "COMPLETED",
    paused: s.paused,
    turnPlayerId: s.turn || null,
    turnNumber: s.turnNumber,
    sideshow: s.sideshow
      ? { requesterId: s.sideshow.requester, targetId: s.sideshow.target }
      : null,
    sideshowUsedThisTurn:
      s.sideshowUsedThisTurn ??
      s.events.some(
        (e) => e.round === s.round && e.turn === s.turnNumber && e.type === "sideshow-finish",
      ),
    sideshowDeclined: s.sideshowDeclined ?? [],
    sideshowRequestsCount: s.sideshowRequestsCount ?? 0,
    showRequestedBy: s.showRequester,
    proposal: s.proposal ? { proposedBy: proposer ?? SYSTEM_ACTOR, winnerIds: [s.proposal] } : null,
    settlement: result
      ? {
          winnerIds: result.winners?.length ? result.winners : [result.winner],
          payouts: result.payouts ?? { [result.winner]: result.amount },
          amount: result.amount,
        }
      : null,
    processedActionIds: s.events.map((e) => e.id),
    sequence: s.sequence,
  };
}

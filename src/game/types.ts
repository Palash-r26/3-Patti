/** Pure round contracts. Actors must be resolved by the server, never supplied by a client. */
export const SYSTEM_ACTOR = "SYSTEM" as const;
export type PlayerStatus = "BLIND" | "SEEN" | "FOLDED" | "OUT";
export type TieRule = "requesterLoses" | "split" | "hostDecides";
export type RoundPhase =
  "BOOTING" | "BETTING" | "SIDESHOW_PENDING" | "SIDESHOW_COMPARE" | "AWAITING_WINNER" | "COMPLETED";
export interface EngineSettings {
  boot: number;
  maxStake: number;
  blindEnabled: boolean;
  sideshowEnabled: boolean;
  showEnabled: boolean;
  tieRule: TieRule;
}
export interface PlayerState {
  id: string;
  seat: number;
  balance: number;
  status: PlayerStatus;
  contribution: number;
}
export interface PendingSideshow {
  requesterId: string;
  targetId: string;
}
export interface WinnerProposal {
  proposedBy: string;
  winnerIds: string[];
}
export interface SettlementRecord {
  winnerIds: string[];
  payouts: Record<string, number>;
  amount: number;
}
export interface RoundState {
  roundNumber: number;
  settings: EngineSettings;
  hostId: string;
  players: PlayerState[];
  pot: number;
  currentStake: number;
  phase: RoundPhase;
  paused: boolean;
  turnPlayerId: string | null;
  turnNumber: number;
  sideshow: PendingSideshow | null;
  sideshowUsedThisTurn: boolean;
  sideshowDeclined?: string[];
  sideshowRequestsCount?: number;
  showRequestedBy: string | null;
  proposal: WinnerProposal | null;
  settlement: SettlementRecord | null;
  processedActionIds: string[];
  sequence: number;
}
export type EngineErrorCode =
  | "VALIDATION_ERROR"
  | "UNKNOWN_PLAYER"
  | "NOT_YOUR_TURN"
  | "NOT_HOST"
  | "ILLEGAL_ACTION"
  | "INSUFFICIENT_BALANCE"
  | "DUPLICATE_ACTION"
  | "ROUND_PAUSED"
  | "ROUND_COMPLETED"
  | "STALE_TIMEOUT"
  | "NOT_ENOUGH_PLAYERS";
export interface EngineError {
  code: EngineErrorCode;
  message: string;
}
export type EngineEvent =
  | {
      type: "ROUND_STARTED";
      roundNumber: number;
      boot: number;
      pot: number;
      startingPlayerId: string;
      outPlayerIds: string[];
    }
  | { type: "MARKED_SEEN"; playerId: string }
  | {
      type: "BET_PLACED";
      playerId: string;
      amount: number;
      kind: "BLIND" | "CHAAL";
      newStake: number;
      pot: number;
    }
  | { type: "POT_UPDATED"; pot: number }
  | { type: "TURN_CHANGED"; playerId: string; turnNumber: number }
  | {
      type: "PLAYER_FOLDED";
      playerId: string;
      reason: "PACK" | "TIMEOUT" | "LEAVE" | "SIDESHOW_LOSS";
    }
  | { type: "SIDESHOW_REQUESTED"; requesterId: string; targetId: string }
  | { type: "SIDESHOW_RESPONDED"; targetId: string; accepted: boolean; timedOut: boolean }
  | { type: "SIDESHOW_RESOLVED"; requesterId: string; targetId: string; loserId: string | null }
  | { type: "SHOW_REQUESTED"; playerId: string; cost: number; short: boolean; pot: number }
  | { type: "WINNER_PROPOSED"; proposedBy: string; winnerIds: string[] }
  | { type: "WINNER_REJECTED" }
  | { type: "SETTLED"; winnerIds: string[]; payouts: Record<string, number>; amount: number }
  | { type: "WINNER_CORRECTED"; previousWinnerIds: string[]; winnerIds: string[] }
  | { type: "PAUSED" }
  | { type: "RESUMED" };
export type EngineResult =
  { ok: true; state: RoundState; events: EngineEvent[] } | { ok: false; error: EngineError };
export interface ActionBase {
  actionId: string;
  actorId: string;
}
export type Action = ActionBase &
  (
    | { type: "MARK_SEEN" }
    | { type: "BET"; amount: number }
    | { type: "PACK" }
    | { type: "LEAVE"; playerId: string }
    | { type: "TIMEOUT_AUTOPACK"; playerId: string; turnNumber: number }
    | { type: "SIDESHOW_REQUEST" }
    | { type: "SIDESHOW_RESPONSE"; accept: boolean }
    | { type: "SIDESHOW_TIMEOUT"; targetId: string }
    | { type: "SIDESHOW_RESULT"; outcome: "LOSER" | "TIE"; loserId?: string }
    | { type: "SHOW" }
    | { type: "PROPOSE_WINNER"; winnerIds: string[] }
    | { type: "CONFIRM_WINNER" }
    | { type: "REJECT_WINNER" }
    | { type: "CORRECT_WINNER"; winnerIds: string[] }
    | { type: "PAUSE" }
    | { type: "RESUME" }
  );
export type ActionType = Action["type"];

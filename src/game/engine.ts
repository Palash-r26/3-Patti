import {
  defaults,
  settingsSchema,
  MAX_SIDESHOW_FURTHER_REQUESTS,
  type State,
  type Player,
  type Action,
  type Settings,
} from "./shared";
import { getChaalOptions, isLegalBetAmount, checkSideshowRequest, checkShow } from "./betting.js";
import { neighbourActive } from "./turn.js";
import { isMoney, isPositiveMoney, splitPot } from "./money.js";
import { roundState } from "./round-state.js";
import { SYSTEM_ACTOR } from "./types.js";
export function newPlayer(id: string, name: string, settings: Settings, now: number): Player {
  return {
    id,
    name,
    balance: settings.startingBalance,
    ready: false,
    seen: false,
    status: "ACTIVE",
    contribution: 0,
    removed: false,
    joined: now,
    lastSeen: now,
  };
}
export function newRoom(
  code: string,
  name: string,
  player: Player,
  settings: Settings = defaults,
): State {
  return {
    code,
    name,
    host: player.id,
    settings,
    players: [player],
    status: "LOBBY",
    round: 0,
    pot: 0,
    stake: settings.boot,
    turn: "",
    turnNumber: 0,
    deadline: 0,
    started: 0,
    paused: false,
    sideshowUsedThisTurn: false,
    sideshowDeclined: [],
    sideshowRequestsCount: 0,
    sideshowRechoose: false,
    proposal: null,
    showRequester: null,
    sideshow: null,
    events: [],
    results: [],
    undo: null,
    sequence: 0,
  };
}
export const active = (s: State) => s.players.filter((p) => !p.removed && p.status === "ACTIVE");
export const chips = (s: State) => s.players.reduce((n, p) => n + p.balance, 0) + s.pot;
export function getLegalBets(s: State, id: string): number[] {
  return getChaalOptions(roundState(s), id);
}
export function isLegalBet(s: State, id: string, amount: number): boolean {
  return isLegalBetAmount(roundState(s), id, amount);
}
export function previousActive(s: State, id: string) {
  const previous = neighbourActive(roundState(s), id, -1);
  return s.players.find((p) => p.id === previous?.id);
}
export const canSideshow = (s: State, id: string, targetId?: string) =>
  checkSideshowRequest(roundState(s), id, targetId).ok;
export const showCheck = (s: State, id: string) => checkShow(roundState(s), id);
function fail(code: string): never {
  throw new Error(code);
}
function validateState(s: State) {
  if (
    !isMoney(s.pot) ||
    !isPositiveMoney(s.stake) ||
    !isMoney(chips(s)) ||
    !isMoney(s.sequence) ||
    !isMoney(s.turnNumber) ||
    new Set(s.players.map((p) => p.id)).size !== s.players.length ||
    s.players.some((p) => !isMoney(p.balance) || !isMoney(p.contribution))
  )
    fail("VALIDATION_ERROR");
  if (
    ["BOOTING", "ACTIVE", "REVIEW"].includes(s.status) &&
    s.players.reduce((total, p) => total + p.contribution, 0) !== s.pot
  )
    fail("CHIP_CONSERVATION");
}
function nextTurn(s: State, id: string, now: number) {
  const i = s.players.findIndex((p) => p.id === id);
  for (let k = 1; k <= s.players.length; k++) {
    const p = s.players[(i + k) % s.players.length];
    if (p && !p.removed && p.status === "ACTIVE") {
      s.turn = p.id;
      break;
    }
  }
  s.turnNumber++;
  s.sideshowUsedThisTurn = false;
  s.sideshowDeclined = [];
  s.sideshowRequestsCount = 0;
  s.sideshowRechoose = false;
  s.deadline = now + s.settings.turnTimerSeconds * 1000;
}
function settleWinner(s: State, winner: Player, now: number) {
  s.proposal = winner.id;
  const amount = s.pot;
  const previous = winner.balance;
  winner.balance += amount;
  s.pot = 0;
  s.sideshow = null;
  s.deadline = 0;
  s.status = "COMPLETED";
  s.results.push({
    round: s.round,
    winner: winner.id,
    amount,
    previous,
    balance: winner.balance,
    duration: now - s.started,
  });
  s.undo = null;
}

function settleSplit(s: State, winners: Player[], now: number) {
  const amount = s.pot;
  const shares = splitPot(amount, winners.length);
  const payouts: Record<string, number> = {};
  let firstPrev = 0;
  let firstBal = 0;
  winners.forEach((w, idx) => {
    const share = shares[idx] ?? 0;
    if (idx === 0) firstPrev = w.balance;
    w.balance += share;
    payouts[w.id] = share;
    if (idx === 0) firstBal = w.balance;
  });
  s.proposal = winners[0]?.id ?? null;
  s.pot = 0;
  s.sideshow = null;
  s.deadline = 0;
  s.status = "COMPLETED";
  s.results.push({
    round: s.round,
    winner: winners[0]?.id ?? "",
    winners: winners.map((w) => w.id),
    payouts,
    amount,
    previous: firstPrev,
    balance: firstBal,
    duration: now - s.started,
  });
  s.undo = null;
}

function fold(s: State, p: Player, now: number) {
  const wasBooting = s.status === "BOOTING";
  if (s.sideshow && [s.sideshow.requester, s.sideshow.target].includes(p.id)) {
    s.sideshow = null;
    s.deadline = now + s.settings.turnTimerSeconds * 1000;
  }
  p.status = "FOLDED";
  if (active(s).length === 0) fail("ILLEGAL_ACTION");
  if (s.proposal === p.id) s.proposal = null;
  if (active(s).length === 1) {
    const winner = active(s)[0];
    if (!winner) fail("ILLEGAL_ACTION");
    settleWinner(s, winner, now);
  } else {
    if (s.turn === p.id) nextTurn(s, p.id, now);
    if (wasBooting && active(s).every((q) => q.bootPaid)) {
      s.status = "ACTIVE";
      s.started = now;
      s.deadline = now + s.settings.turnTimerSeconds * 1000;
    }
  }
}
function bootRound(s: State, now: number, pick: string | undefined) {
  s.round++;
  s.pot = 0;
  s.stake = s.settings.boot;
  s.status = "BOOTING";
  s.proposal = null;
  s.showRequester = null;
  s.sideshow = null;
  s.sideshowUsedThisTurn = false;
  s.sideshowDeclined = [];
  s.sideshowRequestsCount = 0;
  s.sideshowRechoose = false;
  s.paused = false;
  s.started = now;
  s.turnNumber = 1;
  for (const p of s.players) {
    p.contribution = 0;
    p.seen = !s.settings.blindEnabled;
    p.bootPaid = false;
    p.status = p.removed || p.balance < s.settings.boot ? "OUT" : "ACTIVE";
  }
  if (active(s).length < 2) fail("INSUFFICIENT_BALANCE");
  s.turn = active(s).find((p) => p.id === pick)?.id ?? active(s)[0]?.id ?? "";
  s.deadline = 0;
}
export function applyAction(
  input: State,
  actor: string,
  a: Pick<Action, "type" | "actionId" | "amount" | "target" | "targets" | "accept" | "settings">,
  now: number,
): State {
  validateState(input);
  if (!a.actionId || !isMoney(now)) fail("VALIDATION_ERROR");
  if (!input.players.some((p) => p.id === actor && !p.removed)) fail("INVALID_SESSION");
  if (input.events.some((e) => e.id === a.actionId)) return input;
  const s = structuredClone(input);
  const p = s.players.find((p) => p.id === actor && !p.removed);
  if (!p) fail("INVALID_SESSION");
  const host = () => {
    if (s.host !== actor) fail("NOT_HOST");
  };
  const onTurn = () => {
    if (s.status !== "ACTIVE" || s.paused || s.sideshow) fail("ILLEGAL_ACTION");
    if (s.turn !== actor) fail("NOT_YOUR_TURN");
    if (p.status !== "ACTIVE") fail("ILLEGAL_ACTION");
  };
  const before = chips(s);
  const undoable = ["bet", "pack", "seen", "sideshow-result"];
  if (undoable.includes(a.type)) {
    const { undo: _u, events: _e, results: _r, ...snapshot } = structuredClone(input);
    s.undo = snapshot;
  }
  switch (a.type) {
    case "snapshot":
      return s;
    case "ready":
      if (s.status !== "LOBBY") fail("GAME_ALREADY_STARTED");
      p.ready = !p.ready;
      break;
    case "settings":
      host();
      if (s.status !== "LOBBY" || !a.settings) fail("GAME_ALREADY_STARTED");
      s.settings = settingsSchema.parse(a.settings);
      if (s.players.filter((p) => !p.removed).length > s.settings.maxPlayers) fail("ROOM_FULL");
      for (const q of s.players) q.balance = s.settings.startingBalance;
      break;
    case "start":
      host();
      if (s.status !== "LOBBY") fail("GAME_ALREADY_STARTED");
      if (
        s.players.filter((p) => !p.removed).length < s.settings.minPlayersToStart ||
        s.players.some((p) => !p.removed && !p.ready)
      )
        fail("ILLEGAL_ACTION");
      bootRound(s, now, a.target);
      break;
    case "boot":
      if (s.status !== "BOOTING" || p.status !== "ACTIVE" || p.bootPaid) fail("ILLEGAL_ACTION");
      if (p.balance < s.settings.boot) fail("INSUFFICIENT_BALANCE");
      p.balance -= s.settings.boot;
      p.contribution += s.settings.boot;
      s.pot += s.settings.boot;
      p.bootPaid = true;
      if (active(s).every((q) => q.bootPaid)) {
        s.status = "ACTIVE";
        s.started = now;
        s.deadline = now + s.settings.turnTimerSeconds * 1000;
      }
      break;
    case "next":
      host();
      if (s.status !== "COMPLETED") fail("ILLEGAL_ACTION");
      {
        const i = s.players.findIndex((p) => p.id === s.turn);
        const rotated = s.players
          .slice(i + 1)
          .concat(s.players.slice(0, i + 1))
          .find((p) => !p.removed && p.balance >= s.settings.boot);
        bootRound(s, now, rotated?.id);
      }
      break;
    case "seen":
      if (s.status !== "ACTIVE" || p.status !== "ACTIVE" || s.paused || s.sideshow || p.seen)
        fail("ILLEGAL_ACTION");
      p.seen = true;
      break;
    case "bet":
      onTurn();
      if (!a.amount || !isLegalBet(s, actor, a.amount)) fail("ILLEGAL_ACTION");
      p.balance -= a.amount;
      p.contribution += a.amount;
      s.pot += a.amount;
      s.stake = p.seen ? a.amount / 2 : a.amount;
      nextTurn(s, actor, now);
      break;
    case "pack":
      onTurn();
      fold(s, p, now);
      break;
    case "sideshow":
      onTurn();
      {
        const check = checkSideshowRequest(roundState(s), actor, a.target);
        if (!check.ok) fail(check.code);
        s.sideshowRechoose = false;
        s.sideshowRequestsCount = (s.sideshowRequestsCount ?? 0) + 1;
        s.sideshow = {
          requester: actor,
          target: check.value.targetId,
          status: "PENDING",
          deadline: now + 30000,
        };
      }
      break;
    case "respond":
      if (
        s.paused ||
        !s.sideshow ||
        s.sideshow.target !== actor ||
        s.sideshow.status !== "PENDING" ||
        typeof a.accept !== "boolean"
      )
        fail("ILLEGAL_ACTION");
      if (a.accept) {
        s.sideshowRechoose = false;
        s.sideshow.status = "ACCEPTED";
        s.sideshow.deadline = now + 120000;
      } else {
        const req = s.sideshow.requester;
        const declined = Array.from(new Set([...(s.sideshowDeclined ?? []), actor]));
        s.sideshowDeclined = declined;
        const contenders = active(s);
        const eligible = contenders.filter((q) => q.id !== req && !declined.includes(q.id));
        const used = s.sideshowRequestsCount ?? 1;
        const maxTotal = 1 + MAX_SIDESHOW_FURTHER_REQUESTS;
        if (contenders.length === 3 && eligible.length === 1 && used < maxTotal) {
          s.sideshowRequestsCount = used + 1;
          s.sideshowRechoose = false;
          s.sideshow = {
            requester: req,
            target: eligible[0]!.id,
            status: "PENDING",
            deadline: now + 30000,
          };
        } else if (contenders.length > 3 && eligible.length >= 1 && used < maxTotal) {
          s.sideshow = null;
          s.sideshowRechoose = true;
          s.deadline = now + s.settings.turnTimerSeconds * 1000;
        } else {
          s.sideshow = null;
          s.sideshowRechoose = false;
          s.sideshowUsedThisTurn = true;
          s.deadline = now + s.settings.turnTimerSeconds * 1000;
        }
      }
      break;
    case "sideshow-result":
      {
        const side = s.sideshow;
        if (
          s.paused ||
          !side ||
          side.status !== "ACCEPTED" ||
          (actor !== side.requester && actor !== s.host)
        )
          fail("ILLEGAL_ACTION");
        let loser = a.target;
        if (!loser) {
          if (s.settings.tieRule === "requesterLoses") loser = side.requester;
          else if (s.settings.tieRule === "split") {
            s.sideshow = null;
            nextTurn(s, side.requester, now);
            break;
          } else {
            host();
            fail("ILLEGAL_ACTION");
          }
        }
        if (loser !== side.target && loser !== side.requester) fail("ILLEGAL_ACTION");
        const q = s.players.find((p) => p.id === loser);
        if (!q) fail("ILLEGAL_ACTION");
        s.sideshow = null;
        fold(s, q, now);
        if (s.status === "ACTIVE" && s.turn === side.requester) nextTurn(s, side.requester, now);
      }
      break;
    case "show":
      onTurn();
      {
        const check = checkShow(roundState(s), actor);
        if (!check.ok) fail(check.code);
        const { cost } = check.value;
        p.balance -= cost;
        p.contribution += cost;
        s.pot += cost;
        s.status = "REVIEW";
        s.showRequester = actor;
        s.undo = null;
      }
      break;
    case "propose":
      host();
      if (s.status !== "REVIEW" || !active(s).some((q) => q.id === a.target))
        fail("ILLEGAL_ACTION");
      s.proposal = a.target ?? null;
      break;
    case "reject":
      host();
      if (s.status !== "REVIEW") fail("ILLEGAL_ACTION");
      s.proposal = null;
      break;
    case "confirm":
      host();
      if (s.status === "COMPLETED") return input;
      if (s.status !== "REVIEW") fail("ILLEGAL_ACTION");
      {
        const winnerId = a.target ?? s.proposal;
        if (!winnerId) fail("ILLEGAL_ACTION");
        const q = active(s).find((q) => q.id === winnerId);
        if (!q) fail("ILLEGAL_ACTION");
        settleWinner(s, q, now);
      }
      break;
    case "tie":
      host();
      if (s.status === "COMPLETED") return input;
      if (s.status !== "REVIEW") fail("ILLEGAL_ACTION");
      {
        const contenders = active(s);
        const ids = a.targets?.length
          ? Array.from(new Set(a.targets))
          : contenders.map((q) => q.id);
        if (ids.length < 2) fail("ILLEGAL_ACTION");
        const winners: Player[] = [];
        for (const id of ids) {
          const contender = contenders.find((q) => q.id === id);
          if (!contender) fail("ILLEGAL_ACTION");
          winners.push(contender);
        }
        settleSplit(s, winners, now);
      }
      break;
    case "correct":
      host();
      if (s.status !== "COMPLETED") fail("ILLEGAL_ACTION");
      {
        const result = s.results.at(-1);
        const old = s.players.find((p) => p.id === result?.winner);
        const winner = active(s).find((p) => p.id === a.target);
        if (!result || !old || !winner || old.balance < result.amount) fail("ILLEGAL_ACTION");
        old.balance -= result.amount;
        const previous = winner.balance;
        winner.balance += result.amount;
        result.winner = winner.id;
        result.previous = previous;
        result.balance = winner.balance;
        s.proposal = winner.id;
      }
      break;
    case "pause":
      host();
      if (s.status !== "ACTIVE") fail("ILLEGAL_ACTION");
      s.paused = true;
      break;
    case "resume":
      host();
      if (s.status !== "ACTIVE" || !s.paused) fail("ILLEGAL_ACTION");
      s.paused = false;
      s.deadline = now + s.settings.turnTimerSeconds * 1000;
      if (s.sideshow)
        s.sideshow.deadline = now + (s.sideshow.status === "PENDING" ? 30000 : 120000);
      break;
    case "undo":
      host();
      if (s.status !== "ACTIVE" || !s.undo) fail("ILLEGAL_ACTION");
      {
        const events = s.events;
        const results = s.results;
        const sequence = s.sequence;
        const turnNumber = s.turnNumber;
        const restored = s.undo;
        Object.assign(s, restored);
        s.events = events;
        s.results = results;
        s.sequence = sequence;
        s.turnNumber = turnNumber + 1;
        s.undo = null;
        s.deadline = now + s.settings.turnTimerSeconds * 1000;
      }
      break;
    case "kick":
      host();
      if (a.target === actor) fail("ILLEGAL_ACTION");
      {
        const q = s.players.find((q) => q.id === a.target);
        if (!q) fail("ILLEGAL_ACTION");
        if (["BOOTING", "ACTIVE", "REVIEW"].includes(s.status) && q.status === "ACTIVE")
          fold(s, q, now);
        q.removed = true;
      }
      break;
    case "leave":
      if (["BOOTING", "ACTIVE", "REVIEW"].includes(s.status) && p.status === "ACTIVE")
        fold(s, p, now);
      p.removed = true;
      if (actor === s.host)
        s.host =
          s.players.filter((q) => !q.removed).sort((a, b) => a.joined - b.joined)[0]?.id ?? "";
      break;
    case "close":
      host();
      if (["BOOTING", "ACTIVE", "REVIEW"].includes(s.status)) fail("ILLEGAL_ACTION");
      s.status = "CLOSED";
      break;
    case "lobby":
      host();
      if (s.status !== "COMPLETED") fail("ILLEGAL_ACTION");
      s.status = "LOBBY";
      for (const q of s.players) q.ready = false;
      break;
    case "rejoin":
      host();
      if (s.status !== "LOBBY") fail("ILLEGAL_ACTION");
      {
        const q = s.players.find((q) => q.id === a.target);
        if (!q || q.balance < s.settings.boot || q.removed) fail("INSUFFICIENT_BALANCE");
        q.status = "ACTIVE";
      }
      break;
    default:
      fail("ILLEGAL_ACTION");
  }
  if (!["settings"].includes(a.type) && chips(s) !== before) fail("CHIP_CONSERVATION");
  if (
    s.players.some((p) => !Number.isSafeInteger(p.balance) || p.balance < 0) ||
    !Number.isSafeInteger(s.pot)
  )
    fail("CHIP_CONSERVATION");
  s.events.push({
    id: a.actionId,
    at: now,
    actor,
    type: a.type,
    amount: a.amount ?? 0,
    round: s.round,
    turn: s.turnNumber,
  });
  s.sequence++;
  validateState(s);
  return s;
}

/** Trusted clock transition; not a client action. Caller must persist it through the same locked RPC. */
export function expireRound(input: State, now: number, actionId?: string): State {
  validateState(input);
  if (!isMoney(now)) fail("VALIDATION_ERROR");
  if (input.status !== "ACTIVE" || input.paused) return input;
  const side = input.sideshow;
  const turn = input.players.find((p) => p.id === input.turn);
  const sideExpired = side && now >= side.deadline;
  const turnExpired =
    !side &&
    input.settings.autoPackDisconnected &&
    turn &&
    now >= input.deadline &&
    now - turn.lastSeen > 15000;
  if (!sideExpired && !turnExpired) return input;
  const s = structuredClone(input);
  const id =
    actionId ??
    `timeout:${s.round}:${s.turnNumber}:${side ? `${side.status}:${side.deadline}` : s.deadline}`;
  if (s.events.some((e) => e.id === id)) return input;
  if (sideExpired && side) {
    s.sideshow = null;
    s.sideshowUsedThisTurn = true;
    if (side.status === "ACCEPTED") nextTurn(s, side.requester, now);
    else s.deadline = now + s.settings.turnTimerSeconds * 1000;
  } else {
    const player = s.players.find((p) => p.id === s.turn && p.status === "ACTIVE" && !p.removed);
    if (!player) fail("STALE_TIMEOUT");
    fold(s, player, now);
  }
  s.undo = null;
  s.events.push({
    id,
    at: now,
    actor: SYSTEM_ACTOR,
    type: side ? "sideshow-timeout" : "timeout-pack",
    amount: 0,
    round: s.round,
    turn: input.turnNumber,
  });
  s.sequence++;
  validateState(s);
  return s;
}

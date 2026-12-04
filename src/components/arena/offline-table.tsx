import { useState, useEffect, useMemo, type CSSProperties } from "react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogTitle, DialogDescription } from "@/components/ui/dialog";
import {
  ChevronLeft,
  WifiOff,
  RotateCcw,
  Users,
  Plus,
  Minus,
  ArrowRight,
  Eye,
  EyeOff,
  Coins,
  Flag,
  Spade,
  Trophy,
  Scale,
  Check,
  Undo2,
  ShieldCheck,
  Volume2,
  VolumeX,
} from "lucide-react";
import { toast } from "sonner";
import {
  newPlayer,
  newRoom,
  applyAction,
  getLegalBets,
  isLegalBet,
  active,
  canSideshow,
  showCheck,
} from "@/game/engine";
import { splitPot } from "@/game/money";
import { CHAAL_PRESETS } from "@/game/betting";
import {
  defaults,
  MAX_SIDESHOW_FURTHER_REQUESTS,
  settingsSchema,
  rupees,
  type Action,
  type Settings,
  type State,
} from "@/game/shared";
import { Shell, Avatar, friendly } from "./shell";
import { CHIP_TONES, getCornerPosition, pickRandomIndex, playTableCue } from "./table-layout";
import tableUrl from "@/assets/image.jpg";

const STORAGE_KEY = "arena-offline-table-v1";
const DEFAULT_NAMES = [
  "Player 1",
  "Player 2",
  "Player 3",
  "Player 4",
  "Player 5",
  "Player 6",
  "Player 7",
  "Player 8",
];

type OfflineModal = "bet" | "sideshow" | "pack" | "tie" | "player" | "reset" | null;

function createOfflineTable(arenaName: string, playerNames: string[], settings: Settings): State {
  const now = Date.now();
  const hostId = crypto.randomUUID();
  const hostPlayer = {
    ...newPlayer(hostId, playerNames[0]!, settings, now),
    ready: true,
  };
  let s = newRoom("OFFLINE", arenaName, hostPlayer, settings);
  for (const name of playerNames.slice(1)) {
    s.players.push({
      ...newPlayer(crypto.randomUUID(), name, settings, now),
      ready: true,
    });
  }
  const starter = s.players[pickRandomIndex(s.players.length)];
  s = applyAction(
    s,
    hostId,
    {
      type: "start",
      actionId: crypto.randomUUID(),
      ...(starter ? { target: starter.id } : {}),
    },
    now,
  );
  return s;
}

export function OfflineTable() {
  const [table, setTable] = useState<State | null>(null);
  const [hydrated, setHydrated] = useState(false);

  // Setup state
  const [arenaName, setArenaName] = useState("Patti House");
  const [names, setNames] = useState<string[]>(DEFAULT_NAMES.slice(0, 4));
  const [settings, setSettings] = useState<Settings>(() => ({
    ...defaults,
    maxPlayers: 8,
    minPlayersToStart: 2,
  }));
  const [setupError, setSetupError] = useState("");

  // Active table UI state
  const [modal, setModal] = useState<OfflineModal>(null);
  const [selectedId, setSelectedId] = useState("");
  const [tiedTargets, setTiedTargets] = useState<string[]>([]);
  const [includeBase, setIncludeBase] = useState(true);
  const [baseLocked, setBaseLocked] = useState(false);
  const [selectedChips, setSelectedChips] = useState<number[]>([]);
  const [showCustomChaal, setShowCustomChaal] = useState(false);
  const [customChaalInput, setCustomChaalInput] = useState("");
  const [sound, setSound] = useState(false);

  useEffect(() => {
    setSound(localStorage.getItem("arena-sound") === "true");
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw) as State;
        if (parsed && Array.isArray(parsed.players) && parsed.code === "OFFLINE") {
          setTable(parsed);
        }
      }
    } catch {
      /* ignore corrupt storage */
    } finally {
      setHydrated(true);
    }
  }, []);

  const persist = (next: State | null) => {
    setTable(next);
    if (!next) localStorage.removeItem(STORAGE_KEY);
    else localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
  };

  const toggleSound = () => {
    const v = !sound;
    setSound(v);
    localStorage.setItem("arena-sound", String(v));
  };

  const currentActorId = table?.status === "ACTIVE" ? table.turn : (table?.host ?? "");
  const legal = useMemo(
    () => (table && table.status === "ACTIVE" ? getLegalBets(table, table.turn) : []),
    [table],
  );
  const activePlayers = useMemo(() => (table ? active(table) : []), [table]);
  const visiblePlayers = useMemo(
    () => (table ? table.players.filter((p) => !p.removed) : []),
    [table],
  );

  const dispatch = (
    type: Action["type"],
    actor: string,
    extra: Partial<Pick<Action, "amount" | "target" | "targets" | "accept">> = {},
  ) => {
    if (!table) return;
    try {
      const next = applyAction(
        table,
        actor,
        {
          type,
          actionId: crypto.randomUUID(),
          ...extra,
        },
        Date.now(),
      );
      persist(next);
      playTableCue(type === "bet" ? 440 : 640);
      if (type === "respond" && !extra.accept && next.sideshowRechoose) {
        const declined = new Set(next.sideshowDeclined ?? []);
        const firstEligible = active(next).find((q) => q.id !== next.turn && !declined.has(q.id));
        setSelectedId(firstEligible?.id ?? "");
        setModal("sideshow");
        const decliner = next.players.find((p) => p.id === actor)?.name ?? "Player";
        toast(`${decliner} rejected sideshow — select another player.`);
        return;
      }
      setModal(null);
      if (type === "respond" && !extra.accept && next.sideshow?.status === "PENDING") {
        const decliner = next.players.find((p) => p.id === actor)?.name ?? "Player";
        const fwd = next.players.find((p) => p.id === next.sideshow?.target)?.name ?? "Player";
        toast(`${decliner} rejected — auto-forwarded to ${fwd}`);
      }
      if (type === "tie" || (type === "confirm" && next.status === "COMPLETED")) {
        const res = next.results.at(-1);
        const ids = res?.winners?.length ? res.winners : res ? [res.winner] : [];
        const label = ids
          .map((id) => next.players.find((p) => p.id === id)?.name)
          .filter(Boolean)
          .join(" & ");
        toast.success(
          ids.length > 1
            ? `Tie · ${label} split ${rupees(res?.amount ?? 0)}!`
            : `${label} won ${rupees(res?.amount ?? 0)}!`,
        );
      }
    } catch (e) {
      toast.error(friendly(e instanceof Error ? e.message : "Action could not be completed."));
    }
  };

  const dispatchAllBoots = () => {
    if (!table || table.status !== "BOOTING") return;
    try {
      let current = table;
      for (const p of active(current)) {
        if (!p.bootPaid) {
          current = applyAction(
            current,
            p.id,
            { type: "boot", actionId: crypto.randomUUID() },
            Date.now(),
          );
        }
      }
      persist(current);
      playTableCue(640);
      toast.success(`All boots placed · Pot ${rupees(current.pot)}!`);
    } catch (e) {
      toast.error(friendly(e instanceof Error ? e.message : "Could not collect all boots."));
    }
  };

  const openModal = (m: OfflineModal, focusPlayerId = "") => {
    if (m === "sideshow" && table) {
      const declined = new Set(table.sideshowDeclined ?? []);
      const firstEligible = active(table).find((p) => p.id !== table.turn && !declined.has(p.id));
      setSelectedId(firstEligible?.id ?? "");
    } else {
      setSelectedId(focusPlayerId);
    }
    setTiedTargets(m === "tie" && table ? active(table).map((p) => p.id) : []);
    setIncludeBase(true);
    setBaseLocked(false);
    setSelectedChips([]);
    setShowCustomChaal(false);
    setCustomChaalInput("");
    setModal(m);
  };

  if (!hydrated) {
    return (
      <Shell arenaName="Patti House">
        <main className="container-arena page" />
      </Shell>
    );
  }

  // SETUP SCREEN
  if (!table) {
    const startOfflineTable = (e: React.FormEvent) => {
      e.preventDefault();
      setSetupError("");
      const trimmedArena = arenaName.trim();
      if (trimmedArena.length < 2) {
        setSetupError("Arena name is required (at least 2 characters).");
        return;
      }
      const trimmedNames = names.map((n) => n.trim());
      if (trimmedNames.some((n) => n.length < 1)) {
        setSetupError("Every player must have a name.");
        return;
      }
      if (new Set(trimmedNames.map((n) => n.toLowerCase())).size !== trimmedNames.length) {
        setSetupError("Player names must be unique.");
        return;
      }
      const parsed = settingsSchema.safeParse({
        ...settings,
        maxPlayers: Math.max(2, trimmedNames.length),
        minPlayersToStart: 2,
      });
      if (!parsed.success) {
        setSetupError(parsed.error.issues[0]?.message ?? "Check table stakes.");
        return;
      }
      const initial = createOfflineTable(trimmedArena, trimmedNames, parsed.data);
      persist(initial);
    };

    return (
      <Shell arenaName={arenaName.trim() || "Patti House"}>
        <main className="container-arena page">
          <div className="lobby-top-bar">
            <Button variant="outline" size="icon" className="back-btn" asChild>
              <a href="/" aria-label="Back">
                <ChevronLeft size={18} />
              </a>
            </Button>
            <div>
              <h1 className="page-title m-0">OFFLINE CENTER TABLE</h1>
              <p className="rules-sub">
                One shared phone in the center of the table · Zero internet needed.
              </p>
            </div>
          </div>

          <form onSubmit={startOfflineTable} className="offline-setup-grid mt-5">
            <section className="offline-setup-card">
              <div className="flex items-center justify-between gap-3 flex-wrap">
                <h2 className="m-0 text-2xl">
                  PLAYERS{" "}
                  <span className="text-muted-foreground text-base">({names.length}/8)</span>
                </h2>
                <div className="flex items-center gap-2">
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    aria-label="Remove player"
                    disabled={names.length <= 2}
                    onClick={() => setNames((prev) => prev.slice(0, -1))}
                  >
                    <Minus size={14} />
                  </Button>
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    aria-label="Add player"
                    disabled={names.length >= 8}
                    onClick={() =>
                      setNames((prev) => [
                        ...prev,
                        DEFAULT_NAMES[prev.length] ?? `Player ${prev.length + 1}`,
                      ])
                    }
                  >
                    <Plus size={14} /> Add Seat
                  </Button>
                </div>
              </div>

              <label>
                <span>
                  Arena name <span className="text-[var(--primary)]">*</span>
                </span>
                <input
                  value={arenaName}
                  onChange={(e) => setArenaName(e.target.value)}
                  maxLength={40}
                  required
                  placeholder="Patti House"
                />
              </label>

              <div className="field-grid">
                {names.map((playerName, idx) => (
                  <label key={idx}>
                    <span>
                      Seat {idx + 1} <span className="text-[var(--primary)]">*</span>
                    </span>
                    <input
                      value={playerName}
                      onChange={(e) =>
                        setNames((prev) =>
                          prev.map((item, j) => (j === idx ? e.target.value : item)),
                        )
                      }
                      maxLength={24}
                      required
                      placeholder={`Player ${idx + 1}`}
                    />
                  </label>
                ))}
              </div>
            </section>

            <section className="offline-setup-card">
              <h2 className="m-0 text-2xl">TABLE STAKES</h2>
              <div className="field-grid">
                <label>
                  Starting chips (₹)
                  <input
                    type="number"
                    min={100}
                    max={1000000}
                    required
                    value={settings.startingBalance}
                    onChange={(e) =>
                      setSettings((s) => ({ ...s, startingBalance: Number(e.target.value) }))
                    }
                  />
                </label>
                <label>
                  Boot (₹)
                  <input
                    type="number"
                    min={1}
                    max={10000}
                    required
                    value={settings.boot}
                    onChange={(e) => setSettings((s) => ({ ...s, boot: Number(e.target.value) }))}
                  />
                </label>
                <label className="field-full">
                  Max stake (₹)
                  <input
                    type="number"
                    min={1}
                    max={100000}
                    required
                    value={settings.maxStake}
                    onChange={(e) =>
                      setSettings((s) => ({ ...s, maxStake: Number(e.target.value) }))
                    }
                  />
                </label>
              </div>
              <div className="notice">
                <ShieldCheck size={16} className="text-gold inline mr-2" />
                Put this phone in the center. First player is chosen randomly; each round rotates
                automatically and saves right on this device.
              </div>
              {setupError && (
                <p role="alert" className="error">
                  {setupError}
                </p>
              )}
              <Button type="submit" className="w-full hero-button">
                START CENTER TABLE <ArrowRight />
              </Button>
            </section>
          </form>
        </main>
      </Shell>
    );
  }

  // LIVE / COMPLETED CENTER TABLE VIEW
  const turnPlayer = table.players.find((p) => p.id === table.turn);
  const side = table.sideshow;
  const result = table.results.at(-1);
  const selectedPlayer = visiblePlayers.find((p) => p.id === selectedId);
  const baseBet = legal[0] ?? 0;
  const chipsSum = selectedChips.reduce((sum, n) => sum + n, 0);
  const customChaalValue =
    showCustomChaal && customChaalInput.length > 0 ? Number(customChaalInput) : 0;
  const totalChaal = showCustomChaal ? customChaalValue : (includeBase ? baseBet : 0) + chipsSum;
  const toggleChaalChip = (n: number) => {
    setShowCustomChaal(false);
    setCustomChaalInput("");
    if (!baseLocked && baseBet <= 500) {
      setIncludeBase(false);
    }
    setSelectedChips((prev) =>
      prev.includes(n) ? prev.filter((item) => item !== n) : [...prev, n],
    );
  };
  const exceedsBalance = totalChaal > (turnPlayer?.balance ?? 0);
  const exceedsMaxStake = Boolean(
    turnPlayer && (turnPlayer.seen ? totalChaal / 2 : totalChaal) > table.settings.maxStake,
  );
  const chaalValid = Boolean(turnPlayer && isLegalBet(table, turnPlayer.id, totalChaal));

  return (
    <Shell footer={false} arenaName={table.name}>
      <main className="container-arena page arena-page">
        {table.status === "COMPLETED" && result ? (
          <div className="result">
            <div className="result-top-bar">
              <Button variant="outline" size="icon" className="back-btn back-btn-sm" asChild>
                <a href="/" aria-label="Back">
                  <ChevronLeft size={15} />
                </a>
              </Button>
              <div className="round-banner arena-pill">
                ROUND {String(table.round).padStart(2, "0")} · SETTLED
              </div>
              <Button
                variant="outline"
                size="sm"
                className="host-btn"
                onClick={() => openModal("reset")}
              >
                <RotateCcw size={13} /> New table
              </Button>
            </div>
            {(() => {
              const winnerIds = result.winners?.length ? result.winners : [result.winner];
              const isTie = winnerIds.length > 1;
              const payouts = result.payouts ?? { [result.winner]: result.amount };
              return (
                <>
                  <section className="result-hero-card">
                    <div className="result-trophy-ring">
                      {isTie ? (
                        <Scale size={30} className="text-gold" />
                      ) : (
                        <Trophy size={30} className="text-gold" />
                      )}
                    </div>
                    <h1 className="result-winner-title">
                      {isTie
                        ? "IT’S A TIE · POT SPLIT"
                        : `${table.players.find((p) => p.id === result.winner)?.name.toUpperCase()} WINS`}
                    </h1>
                    <div className="chip-stack mt-3 mb-2">
                      {CHIP_TONES.slice(0, 5).map((tone) => (
                        <div className={`chip-pile ${tone}`} key={tone} />
                      ))}
                    </div>
                    <div className="pot-total result-pot-total">{rupees(result.amount)}</div>
                    <div className="result-meta-pill">
                      {isTie ? (
                        <span>
                          {winnerIds
                            .map((id) => {
                              const n = table.players.find((p) => p.id === id)?.name ?? "Player";
                              return `${n} +${rupees(payouts[id] ?? 0)}`;
                            })
                            .join(" · ")}
                        </span>
                      ) : (
                        <span>
                          {rupees(result.previous)} →{" "}
                          <strong className="text-gold">{rupees(result.balance)}</strong>
                        </span>
                      )}
                    </div>
                  </section>
                  <div className="player-list text-left mt-4">
                    {visiblePlayers.map((p) => {
                      const isWinner = winnerIds.includes(p.id);
                      const share = payouts[p.id] ?? 0;
                      return (
                        <div className={`player-row ${isWinner ? "is-winner" : ""}`} key={p.id}>
                          <Avatar name={p.name} />
                          <div className="player-meta">
                            <strong>{p.name}</strong>
                            <small>
                              {isWinner
                                ? isTie
                                  ? `TIED · +${rupees(share)}`
                                  : "ROUND WINNER"
                                : p.balance < table.settings.boot
                                  ? "NEEDS CHIPS"
                                  : "READY"}
                            </small>
                          </div>
                          <strong className={isWinner ? "text-gold text-base" : ""}>
                            {rupees(p.balance)}
                          </strong>
                        </div>
                      );
                    })}
                  </div>
                </>
              );
            })()}
            <Button
              className="w-full hero-button mt-5"
              onClick={() => dispatch("next", table.host)}
            >
              NEXT ROUND <ArrowRight />
            </Button>
          </div>
        ) : (
          <>
            <div className="arena-live-top">
              <span className="arena-room-label">
                <Button variant="outline" size="icon" className="back-btn back-btn-sm" asChild>
                  <a href="/" aria-label="Back">
                    <ChevronLeft size={15} />
                  </a>
                </Button>
                <span className="room-code-chip">
                  <WifiOff size={11} className="text-gold" />
                  <strong>CENTER TABLE</strong>
                </span>
              </span>
              <div className="arena-live-right">
                <span className="role-pill">ROUND {String(table.round).padStart(2, "0")}</span>
                {table.status === "ACTIVE" && table.undo && (
                  <Button
                    size="sm"
                    variant="outline"
                    className="sound-toggle h-7 px-2 text-xs gap-1"
                    onClick={() => dispatch("undo", table.host)}
                    title="Undo last action"
                  >
                    <Undo2 size={12} /> Undo
                  </Button>
                )}
                <Button
                  size="sm"
                  variant="outline"
                  className="sound-toggle h-7 px-2 text-xs gap-1"
                  onClick={() => openModal("reset")}
                  title="New Offline Table"
                >
                  <RotateCcw size={12} />
                </Button>
                <Button
                  size="icon"
                  variant="outline"
                  className="sound-toggle"
                  onClick={toggleSound}
                  aria-label={sound ? "Mute sounds" : "Enable sounds"}
                >
                  {sound ? <Volume2 size={14} /> : <VolumeX size={14} />}
                </Button>
              </div>
            </div>

            <div className="arena-status-row">
              <div className="round-banner arena-pill">
                ROUND {String(table.round).padStart(2, "0")}
              </div>
              <div className="turn-banner arena-pill is-local">
                <span>
                  {table.status === "BOOTING"
                    ? `MANDATORY BOOT · ${rupees(table.settings.boot)}`
                    : table.status === "REVIEW"
                      ? "SHOWDOWN · CHOOSE WINNER"
                      : side
                        ? "SIDESHOW"
                        : turnPlayer
                          ? `${turnPlayer.name.toUpperCase()}’S CHANCE · ${rupees(turnPlayer.balance)}`
                          : "CENTER TABLE"}
                </span>
              </div>
            </div>

            <div className="arena-board arena-stage">
              <img
                className="arena-backdrop arena-table-art"
                src={tableUrl}
                alt="Teen Patti table"
              />
              <div className="pot pot-bet">
                <div className="pot-total">{rupees(table.pot)}</div>
                <div className="chip-stack" key={table.pot}>
                  {(() => {
                    const basePot = Math.max(
                      1,
                      table.settings.boot * Math.max(2, visiblePlayers.length),
                    );
                    const ratio = Math.max(1, Math.floor(table.pot / basePot));
                    const count =
                      table.pot <= 0
                        ? 0
                        : Math.min(CHIP_TONES.length, 2 + Math.floor(Math.log2(ratio + 1)));
                    return CHIP_TONES.slice(0, count).map((tone, idx) => (
                      <div
                        className={`chip-pile ${tone}`}
                        key={tone}
                        data-tier={Math.min(3, Math.floor((idx + ratio) / 2))}
                      />
                    ));
                  })()}
                </div>
                <div className="pot-label">
                  BOOT {rupees(table.settings.boot)} · BLIND {rupees(table.stake)} · SEEN{" "}
                  {rupees(table.stake * 2)}
                </div>
              </div>
              {visiblePlayers.map((p, i) => {
                const [leftPct, topPct] = getCornerPosition(i, visiblePlayers.length);
                const style = {
                  "--seat-x": `${leftPct}%`,
                  "--seat-y": `${topPct}%`,
                  left: `${leftPct}%`,
                  top: `${topPct}%`,
                } as CSSProperties;
                const statusLabel =
                  table.status === "BOOTING" && p.status === "ACTIVE"
                    ? p.bootPaid
                      ? "BOOTED"
                      : `BOOT ${rupees(table.settings.boot)}`
                    : p.status === "FOLDED"
                      ? "PACK"
                      : p.status === "OUT"
                        ? "OUT"
                        : p.seen
                          ? "SEEN"
                          : "BLIND";
                const badgeClass =
                  table.status === "BOOTING" && p.status === "ACTIVE"
                    ? p.bootPaid
                      ? "ready"
                      : "blind"
                    : p.status === "FOLDED"
                      ? "pack"
                      : p.status === "OUT"
                        ? "out"
                        : p.seen
                          ? "seen"
                          : "blind";
                return (
                  <button
                    type="button"
                    key={p.id}
                    style={style}
                    onClick={() => openModal("player", p.id)}
                    className={`seat seat-circle ${p.id === table.turn && table.status === "ACTIVE" ? "turn" : ""} ${p.status !== "ACTIVE" ? "folded" : ""}`}
                  >
                    <span className={`badge ${badgeClass} seat-status-pill`}>{statusLabel}</span>
                    <span className="seat-orb">
                      <Avatar name={p.name} />
                    </span>
                    <strong className="seat-name seat-orb-name">{p.name}</strong>
                  </button>
                );
              })}
            </div>

            {table.status === "REVIEW" && (
              <section className="notice winner-panel text-center">
                <h2 className="text-3xl mb-2">SHOWDOWN · WHO WON THE POT?</h2>
                <div className="flex flex-wrap justify-center gap-3 mt-4">
                  {activePlayers.map((p) => (
                    <Button
                      key={p.id}
                      className="host-confirm-btn"
                      onClick={() => dispatch("confirm", table.host, { target: p.id })}
                    >
                      <Trophy /> {p.name} WINS · {rupees(table.pot)}
                    </Button>
                  ))}
                  {activePlayers.length >= 2 && (
                    <Button className="host-btn" variant="outline" onClick={() => openModal("tie")}>
                      <Scale size={15} /> TIE · SPLIT POT
                    </Button>
                  )}
                </div>
              </section>
            )}

            {side?.status === "PENDING" && (
              <section className="notice text-center">
                <h2 className="text-2xl">
                  {table.players.find((p) => p.id === side.requester)?.name} asked{" "}
                  {table.players.find((p) => p.id === side.target)?.name} for a Sideshow
                </h2>
                <div className="flex justify-center gap-3 mt-4">
                  <Button onClick={() => dispatch("respond", side.target, { accept: true })}>
                    Accept Compare
                  </Button>
                  <Button
                    variant="outline"
                    onClick={() => dispatch("respond", side.target, { accept: false })}
                  >
                    Decline
                  </Button>
                </div>
              </section>
            )}

            {side?.status === "ACCEPTED" && (
              <section className="notice text-center">
                <h2 className="text-2xl mb-4">COMPARE PHYSICAL CARDS · WHO PACKS?</h2>
                <div className="flex flex-wrap justify-center gap-3">
                  {[side.requester, side.target].map((id) => (
                    <Button
                      key={id}
                      variant="outline"
                      onClick={() => dispatch("sideshow-result", table.host, { target: id })}
                    >
                      {table.players.find((p) => p.id === id)?.name} loses
                    </Button>
                  ))}
                </div>
              </section>
            )}

            {table.status === "ACTIVE" && turnPlayer && !side && (
              <div className="arena-actions-wrap">
                <div className="arena-actions-stack">
                  <Button
                    variant="arena"
                    data-tone="red"
                    className="chaal-primary-btn"
                    disabled={!legal.length}
                    onClick={() => openModal("bet")}
                  >
                    <Coins />
                    <span>
                      CHAAL · {turnPlayer.name.toUpperCase()} ({rupees(legal[0] ?? 0)}+)
                    </span>
                  </Button>
                  <div className="arena-actions">
                    <Button
                      variant="arena"
                      data-tone={turnPlayer.seen ? "seen" : "default"}
                      disabled={turnPlayer.seen}
                      onClick={() => dispatch("seen", turnPlayer.id)}
                    >
                      {turnPlayer.seen ? <Eye /> : <EyeOff />}
                      {turnPlayer.seen ? "SEEN" : "UNBLIND"}
                    </Button>
                    <Button
                      variant="arena"
                      data-tone="blue"
                      disabled={!canSideshow(table, turnPlayer.id)}
                      onClick={() => openModal("sideshow")}
                    >
                      <Users />
                      SIDESHOW
                    </Button>
                    <Button variant="arena" data-tone="pack" onClick={() => openModal("pack")}>
                      <Flag />
                      PACK
                    </Button>
                    <Button
                      variant="arena"
                      data-tone="show"
                      disabled={!showCheck(table, turnPlayer.id).ok}
                      onClick={() => dispatch("show", turnPlayer.id)}
                    >
                      <Spade />
                      SHOW
                    </Button>
                  </div>
                </div>
              </div>
            )}
          </>
        )}
      </main>

      <Dialog
        open={modal !== null}
        onOpenChange={(v) => {
          if (!v) setModal(null);
        }}
      >
        <DialogContent className="glass-dialog max-h-[85vh] overflow-y-auto">
          <DialogTitle>
            {modal === "player" && selectedPlayer
              ? selectedPlayer.name
              : modal === "bet" && turnPlayer
                ? `CHAAL · ${turnPlayer.name.toUpperCase()}`
                : modal === "sideshow"
                  ? "REQUEST SIDESHOW"
                  : modal === "pack" && turnPlayer
                    ? `PACK ${turnPlayer.name.toUpperCase()}?`
                    : modal === "tie"
                      ? "DECLARE TIE & SPLIT POT"
                      : "START A NEW OFFLINE TABLE?"}
          </DialogTitle>
          <DialogDescription>
            {modal === "player" && selectedPlayer
              ? `Balance: ${rupees(selectedPlayer.balance)} · In pot: ${rupees(selectedPlayer.contribution)}`
              : modal === "bet" && turnPlayer
                ? `Balance: ${rupees(turnPlayer.balance)} · Stake: ${rupees(table.stake)} · ${turnPlayer.seen ? "SEEN" : "BLIND"}.`
                : modal === "sideshow" && turnPlayer
                  ? (table.sideshowDeclined?.length ?? 0) > 0
                    ? `Previous request rejected. Pick another player for ${turnPlayer.name} (${Math.max(0, MAX_SIDESHOW_FURTHER_REQUESTS - Math.max(0, (table.sideshowRequestsCount ?? 1) - 1))} further requests left).`
                    : `Choose who ${turnPlayer.name} wants to compare physical cards with.`
                  : modal === "pack" && turnPlayer
                    ? `${turnPlayer.name}'s hand folds and chips already placed remain in the pot.`
                    : modal === "tie"
                      ? `Split ${rupees(table.pot)} equally among the tied players.`
                      : "This clears the current offline session and returns to player setup."}
          </DialogDescription>

          {modal === "sideshow" && turnPlayer && (
            <label>
              Send sideshow request to
              <select
                aria-label="Sideshow target player"
                value={selectedId}
                onChange={(e) => setSelectedId(e.target.value)}
              >
                <option value="">Choose a player</option>
                {activePlayers
                  .filter((p) => p.id !== turnPlayer.id)
                  .map((p) => {
                    const rejected = (table.sideshowDeclined ?? []).includes(p.id);
                    return (
                      <option value={p.id} key={p.id} disabled={rejected}>
                        {p.name}
                        {rejected ? " (Rejected)" : p.seen ? " (Seen)" : " (Blind)"}
                      </option>
                    );
                  })}
              </select>
            </label>
          )}

          {modal === "bet" && turnPlayer && (
            <div className="chaal-picker">
              <div className="chaal-chip-toggles" role="group" aria-label="Select chaal amount">
                {baseBet > 0 && (
                  <button
                    type="button"
                    aria-pressed={!showCustomChaal && includeBase}
                    className={`chaal-chip-pill chaal-base-pill ${!showCustomChaal && includeBase ? "is-selected" : ""}`}
                    onClick={() => {
                      setShowCustomChaal(false);
                      setCustomChaalInput("");
                      setBaseLocked(true);
                      setIncludeBase((v) => !v);
                    }}
                  >
                    Match {rupees(baseBet)}
                  </button>
                )}
                {CHAAL_PRESETS.map((n) => {
                  const activeChip = !showCustomChaal && selectedChips.includes(n);
                  const canAdd = activeChip || n <= (turnPlayer?.balance ?? 0);
                  return (
                    <button
                      type="button"
                      key={n}
                      aria-pressed={activeChip}
                      disabled={!canAdd}
                      className={`chaal-chip-pill ${activeChip ? "is-selected" : ""}`}
                      onClick={() => toggleChaalChip(n)}
                    >
                      {rupees(n)}
                    </button>
                  );
                })}
                <button
                  type="button"
                  aria-pressed={showCustomChaal}
                  className={`chaal-chip-pill ${showCustomChaal ? "is-selected" : ""}`}
                  onClick={() => {
                    setShowCustomChaal((v) => {
                      if (v) {
                        setCustomChaalInput("");
                        setIncludeBase(true);
                        setBaseLocked(false);
                        setSelectedChips([]);
                      } else {
                        setIncludeBase(false);
                        setBaseLocked(false);
                        setSelectedChips([]);
                      }
                      return !v;
                    });
                  }}
                >
                  Other
                </button>
              </div>
              {showCustomChaal && (
                <div className="chaal-custom-box">
                  <label>
                    Custom Chaal amount (numbers only)
                    <input
                      type="text"
                      inputMode="numeric"
                      pattern="[0-9]*"
                      placeholder={`Enter exact amount (min ${rupees(baseBet)})`}
                      value={customChaalInput}
                      onChange={(e) => setCustomChaalInput(e.target.value.replace(/[^0-9]/g, ""))}
                    />
                  </label>
                </div>
              )}
              <div className="chaal-selected-note">
                <div className="flex items-center justify-between gap-2">
                  <span>
                    Chaal selected:{" "}
                    <strong className={chaalValid ? "text-gold" : "text-primary"}>
                      {rupees(totalChaal)}
                    </strong>
                    {selectedChips.length > 0 && !showCustomChaal && (
                      <small className="ml-2 text-muted-foreground">
                        (
                        {[...(includeBase && baseBet > 0 ? [baseBet] : []), ...selectedChips]
                          .map((n) => rupees(n))
                          .join(" + ")}
                        )
                      </small>
                    )}
                  </span>
                  {(selectedChips.length > 0 || showCustomChaal || !includeBase) && (
                    <Button
                      type="button"
                      variant="ghost"
                      size="sm"
                      className="h-7 px-2 text-xs"
                      onClick={() => {
                        setIncludeBase(true);
                        setBaseLocked(false);
                        setSelectedChips([]);
                        setShowCustomChaal(false);
                        setCustomChaalInput("");
                      }}
                    >
                      Reset
                    </Button>
                  )}
                </div>
                {!chaalValid && totalChaal > 0 && (
                  <small className="block text-primary mt-1">
                    {exceedsBalance
                      ? `Cannot exceed balance (${rupees(turnPlayer.balance)}).`
                      : exceedsMaxStake
                        ? `Exceeds max stake (${rupees(table.settings.maxStake)}).`
                        : turnPlayer.seen && totalChaal % 2 !== 0
                          ? "Seen bets must be even."
                          : `Minimum Chaal is ${rupees(baseBet)}.`}
                  </small>
                )}
              </div>
            </div>
          )}

          {modal === "tie" && (
            <div className="grid gap-3">
              <div className="chaal-chip-toggles" role="group" aria-label="Select tied players">
                {activePlayers.map((p) => {
                  const selected = tiedTargets.includes(p.id);
                  return (
                    <button
                      type="button"
                      key={p.id}
                      aria-pressed={selected}
                      className={`chaal-chip-pill ${selected ? "is-selected" : ""}`}
                      onClick={() =>
                        setTiedTargets((prev) =>
                          prev.includes(p.id) ? prev.filter((id) => id !== p.id) : [...prev, p.id],
                        )
                      }
                    >
                      {p.name}
                    </button>
                  );
                })}
              </div>
              {tiedTargets.length >= 2 && (
                <div className="chaal-selected-note">
                  <span>
                    Split payout:{" "}
                    <strong className="text-gold">
                      {(() => {
                        const shares = splitPot(table.pot, tiedTargets.length);
                        return tiedTargets
                          .map((id, idx) => {
                            const n = table.players.find((p) => p.id === id)?.name ?? "Player";
                            return `${n} +${rupees(shares[idx] ?? 0)}`;
                          })
                          .join(" · ");
                      })()}
                    </strong>
                  </span>
                </div>
              )}
            </div>
          )}

          {modal === "player" ? (
            <div className="flex justify-end mt-3">
              <Button className="w-full" variant="outline" onClick={() => setModal(null)}>
                Close
              </Button>
            </div>
          ) : (
            <div className="flex gap-3 mt-3">
              <Button variant="outline" onClick={() => setModal(null)}>
                Cancel
              </Button>
              <Button
                className="flex-1"
                disabled={
                  (modal === "bet" && !chaalValid) ||
                  (modal === "sideshow" && !selectedId) ||
                  (modal === "tie" && tiedTargets.length < 2)
                }
                onClick={() => {
                  if (modal === "bet" && turnPlayer)
                    dispatch("bet", turnPlayer.id, { amount: totalChaal });
                  else if (modal === "sideshow" && turnPlayer)
                    dispatch("sideshow", turnPlayer.id, { target: selectedId });
                  else if (modal === "pack" && turnPlayer) dispatch("pack", turnPlayer.id);
                  else if (modal === "tie") dispatch("tie", table.host, { targets: tiedTargets });
                  else if (modal === "reset") {
                    persist(null);
                    setModal(null);
                  }
                }}
              >
                {modal === "bet"
                  ? `Place Chaal ${rupees(totalChaal)}`
                  : modal === "sideshow"
                    ? "Send Sideshow Request"
                    : modal === "tie"
                      ? `Split ${rupees(table.pot)} · Tie`
                      : "Confirm"}{" "}
                <Check />
              </Button>
            </div>
          )}
        </DialogContent>
      </Dialog>

      <Dialog open={table.status === "BOOTING" && modal === null} onOpenChange={() => undefined}>
        <DialogContent className="glass-dialog max-h-[85vh] overflow-y-auto [&>button]:hidden">
          <DialogTitle>
            MANDATORY BASE BOOT · ROUND {String(table.round).padStart(2, "0")}
          </DialogTitle>
          <DialogDescription>
            Each player must place the mandatory base boot before Turn 1 starts.
          </DialogDescription>
          <div className="boot-modal-banner">
            <span>MANDATORY BASE BOOT</span>
            <strong className="text-gold">{rupees(table.settings.boot)}</strong>
            <small>
              {activePlayers.filter((p) => p.bootPaid).length}/{activePlayers.length} players placed
              boot
            </small>
          </div>
          <div className="grid gap-2 mt-1">
            {activePlayers.map((p) => (
              <div className="boot-player-row" key={p.id}>
                <div>
                  <strong className="text-sm">{p.name}</strong>
                  <small className="block text-xs text-muted-foreground">
                    Balance: {rupees(p.balance)}
                  </small>
                </div>
                {p.bootPaid ? (
                  <span className="badge ready">PAID {rupees(table.settings.boot)}</span>
                ) : (
                  <Button size="sm" variant="outline" onClick={() => dispatch("boot", p.id)}>
                    Place Boot · {rupees(table.settings.boot)}
                  </Button>
                )}
              </div>
            ))}
          </div>
          {activePlayers.some((p) => !p.bootPaid) && (
            <Button className="w-full hero-button mt-3" onClick={dispatchAllBoots}>
              PLACE ALL BOOTS ({activePlayers.filter((p) => !p.bootPaid).length} ×{" "}
              {rupees(table.settings.boot)}) <Check />
            </Button>
          )}
        </DialogContent>
      </Dialog>
    </Shell>
  );
}

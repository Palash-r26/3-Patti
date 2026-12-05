import { useState, useEffect, useMemo, useRef, type CSSProperties } from "react";
import { QRCodeSVG } from "qrcode.react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogTitle, DialogDescription } from "@/components/ui/dialog";
import {
  ArrowRight,
  Copy,
  Share2,
  Crown,
  Check,
  Users,
  LogOut,
  ChevronLeft,
  Flag,
  Eye,
  Coins,
  BookOpen,
  Trophy,
  Pause,
  Play,
  Trash2,
  History,
  Settings,
  Hourglass,
  EyeOff,
  Spade,
  ShieldCheck,
  Volume2,
  VolumeX,
  Scale,
} from "lucide-react";
import { toast } from "sonner";
import { useRoom, useRoomHistory } from "@/game/use-room";
import { getLegalBets, isLegalBet, active, canSideshow, showCheck } from "@/game/engine";
import { splitPot } from "@/game/money";
import { CHAAL_PRESETS } from "@/game/betting";
import {
  getRoomRedirect,
  MAX_SIDESHOW_FURTHER_REQUESTS,
  rupees,
  type Action,
  type Event,
  type State,
} from "@/game/shared";
import { SYSTEM_ACTOR } from "@/game/types";
import { Shell, Avatar, ArenaLoader } from "./shell";
import { SettingsFields } from "./entry-form";
import { CHIP_TONES, getCornerPosition, pickRandomIndex } from "./table-layout";
import tableUrl from "@/assets/image.jpg";

type Modal =
  | "bet"
  | "sideshow"
  | "pack"
  | "settings"
  | "winner"
  | "tie"
  | "correct"
  | "kick"
  | "close"
  | "leave"
  | "player"
  | null;
export function RoomScreen({ code, view }: { code: string; view: "lobby" | "game" | "history" }) {
  const { state: s, playerId, error, pending, connected, clockOffset = 0, send } = useRoom(code);
  const historyEvents = useRoomHistory(code, view === "history", s?.sequence);
  const [sound, setSound] = useState(false);
  const [modal, setModal] = useState<Modal>(null);
  const [target, setTarget] = useState("");
  const dismissedSideshowRef = useRef("");
  const [tiedTargets, setTiedTargets] = useState<string[]>([]);
  const [includeBase, setIncludeBase] = useState(true);
  const [baseLocked, setBaseLocked] = useState(false);
  const [selectedChips, setSelectedChips] = useState<number[]>([]);
  const [showCustomChaal, setShowCustomChaal] = useState(false);
  const [customChaalInput, setCustomChaalInput] = useState("");
  const [now, setNow] = useState(0);
  const [draft, setDraft] = useState<State["settings"] | null>(null);
  useEffect(() => {
    setSound(localStorage.getItem("arena-sound") === "true");
    setNow(Date.now());
    const timer = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(timer);
  }, []);
  const status = s?.status;
  useEffect(() => {
    const redirectPath = getRoomRedirect(view, status, code);
    if (redirectPath) window.location.replace(redirectPath);
  }, [status, view, code]);
  useEffect(() => {
    if (
      status &&
      status !== "ACTIVE" &&
      (modal === "bet" || modal === "pack" || modal === "sideshow")
    ) {
      setModal(null);
    }
  }, [status, modal]);
  const sideshowRechooseKey = s ? `${s.round}:${s.turnNumber}:${s.sideshowRequestsCount ?? 0}` : "";
  const shouldPromptNextSideshow = Boolean(
    s &&
    s.status === "ACTIVE" &&
    !s.paused &&
    !s.sideshow &&
    s.turn === playerId &&
    s.sideshowRechoose &&
    canSideshow(s, playerId),
  );
  useEffect(() => {
    if (
      shouldPromptNextSideshow &&
      modal === null &&
      dismissedSideshowRef.current !== sideshowRechooseKey &&
      s
    ) {
      const declined = new Set(s.sideshowDeclined ?? []);
      const firstEligible = active(s).find((p) => p.id !== playerId && !declined.has(p.id));
      setTarget(firstEligible?.id ?? "");
      setModal("sideshow");
    }
  }, [shouldPromptNextSideshow, modal, sideshowRechooseKey, s, playerId]);
  const visible = useMemo(() => (s ? s.players.filter((p) => !p.removed) : []), [s]);
  const legal = useMemo(() => (s ? getLegalBets(s, playerId) : []), [s, playerId]);
  const choosePlayers = useMemo(() => (s ? active(s) : []), [s]);
  if (!s)
    return (
      <Shell>
        <main className="container-arena page">
          {error ? (
            <>
              <h1 className="page-title">YOUR ARENA</h1>
              <p className="page-subtitle">{error}</p>
              <Button asChild>
                <a href={`/join-room?code=${code}`}>
                  Join room <ArrowRight />
                </a>
              </Button>
            </>
          ) : (
            <div className="loader-page-wrap">
              <ArenaLoader label="Taking your seat…" loop />
            </div>
          )}
        </main>
      </Shell>
    );
  const serverNow = now > 0 ? now + clockOffset : 0;
  const me = s.players.find((p) => p.id === playerId);
  const host = s.host === playerId;
  const myTurn = s.turn === playerId && s.status === "ACTIVE" && !s.paused && !s.sideshow;
  const turn = s.players.find((p) => p.id === s.turn);
  const side = s.sideshow;
  const result = s.results.at(-1);
  const hostName = s.players.find((p) => p.id === s.host)?.name ?? "Host";
  const selectedPlayer = modal === "player" ? visible.find((p) => p.id === target) : undefined;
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
  const exceedsBalance = totalChaal > (me?.balance ?? 0);
  const exceedsMaxStake = Boolean(
    me && (me.seen ? totalChaal / 2 : totalChaal) > s.settings.maxStake,
  );
  const chaalValid = isLegalBet(s, playerId, totalChaal);
  const perform = async (
    type: Action["type"],
    extra: Partial<Pick<Action, "amount" | "target" | "targets" | "accept" | "settings">> = {},
  ) => {
    const ok = await send(type, extra);
    setModal(null);
    if (type === "leave" && ok) {
      localStorage.removeItem(`arena-session-${code}`);
      if (localStorage.getItem("arena-last-room") === code) {
        localStorage.removeItem("arena-last-room");
      }
      window.location.assign("/");
    }
  };
  const share = async () => {
    const url = `${window.location.origin}/join-room?code=${code}`;
    try {
      if (navigator.share)
        await navigator.share({ title: s.name, text: `Join my Teen Patti Arena: ${code}`, url });
      else {
        await navigator.clipboard.writeText(url);
        toast.success("Invite link copied");
      }
    } catch {
      toast("Sharing cancelled");
    }
  };
  const open = (m: Modal) => {
    if (m === "sideshow" && s) {
      const declined = new Set(s.sideshowDeclined ?? []);
      const firstEligible = active(s).find((p) => p.id !== playerId && !declined.has(p.id));
      setTarget(firstEligible?.id ?? "");
    } else {
      setTarget("");
    }
    setTiedTargets(m === "tie" && s ? active(s).map((p) => p.id) : []);
    setIncludeBase(true);
    setBaseLocked(false);
    setSelectedChips([]);
    setShowCustomChaal(false);
    setCustomChaalInput("");
    setDraft(s.settings);
    setModal(m);
  };
  const liveGame = view === "game" && ["BOOTING", "ACTIVE", "REVIEW"].includes(s.status);
  const toggleSound = () => {
    const v = !sound;
    setSound(v);
    localStorage.setItem("arena-sound", String(v));
  };
  return (
    <Shell footer={view !== "game"} arenaName={s.name}>
      {!connected && (
        <div className="offline-banner">
          Reconnecting to your arena… Actions wait for confirmation.
        </div>
      )}
      <main className={`container-arena page ${liveGame ? "arena-page" : ""}`}>
        {view === "history" ? (
          <>
            <Button variant="outline" size="icon" className="back-btn mb-3" asChild>
              <a href={`/game/${code}`} aria-label="Back">
                <ChevronLeft size={18} />
              </a>
            </Button>
            <h1 className="page-title">ARENA HISTORY</h1>
            <p className="page-subtitle">
              {s.name} · {code} · {s.results.length} settled rounds
            </p>
            {s.results.map((r) => {
              const ids = r.winners?.length ? r.winners : [r.winner];
              const names = ids
                .map((id) => s.players.find((p) => p.id === id)?.name)
                .filter(Boolean)
                .join(" & ");
              return (
                <div className="player-row mb-3" key={r.round}>
                  <Trophy className="text-gold" />
                  <div className="player-meta">
                    <strong>
                      Round {r.round} · {ids.length > 1 ? `Tie (${names})` : names}
                    </strong>
                    <small>{Math.round(r.duration / 1000)} seconds</small>
                  </div>
                  <strong className="text-gold">{rupees(r.amount)}</strong>
                </div>
              );
            })}
            <EventList s={s} events={historyEvents ?? s.events} />
          </>
        ) : s.status === "CLOSED" ? (
          <div className="result">
            <div className="result-top-bar">
              <Button variant="outline" size="icon" className="back-btn" asChild>
                <a href="/" aria-label="Back">
                  <ChevronLeft size={18} />
                </a>
              </Button>
            </div>
            <h1>ARENA CLOSED</h1>
            <p className="page-subtitle">This game night has ended.</p>
          </div>
        ) : s.status === "LOBBY" ? (
          <div className="lobby-shell">
            <div className="lobby-top-bar">
              <Button variant="outline" size="icon" className="back-btn" asChild>
                <a href="/" aria-label="Back">
                  <ChevronLeft size={18} />
                </a>
              </Button>
              <div className="min-w-0 flex-1">
                <h1 className="page-title truncate">{s.name.toUpperCase()}</h1>
              </div>
              <span className="lobby-seat-pill">
                <Users size={13} />
                {visible.length}/{s.settings.maxPlayers}
              </span>
            </div>

            <section className="lobby-share-hero" aria-label="Share room invite">
              <div className="lobby-share-main">
                <span className="mini-title text-gold font-bold tracking-wider">
                  SHARE &amp; INVITE FRIENDS
                </span>
                <div className="lobby-code-row">
                  <div className="room-code">{code}</div>
                  <div className="lobby-share-actions">
                    <Button className="rules-cta-btn h-9 px-4" onClick={share} type="button">
                      <Share2 size={15} /> Invite friends
                    </Button>
                    <Button
                      variant="outline"
                      className="h-9"
                      onClick={() => {
                        void navigator.clipboard.writeText(code);
                        toast.success("Room code copied");
                      }}
                      type="button"
                    >
                      <Copy size={15} /> Copy code
                    </Button>
                  </div>
                </div>
                <div className="lobby-meta-chips">
                  <span>
                    Chips <strong>{rupees(s.settings.startingBalance)}</strong>
                  </span>
                  <span>
                    Boot <strong>{rupees(s.settings.boot)}</strong>
                  </span>
                  <span>
                    Max stake <strong>{rupees(s.settings.maxStake)}</strong>
                  </span>
                </div>
              </div>
              <div className="lobby-share-qr">
                <div className="qr lobby-qr-box">
                  <QRCodeSVG
                    value={
                      typeof window === "undefined"
                        ? code
                        : `${window.location.origin}/join-room?code=${code}`
                    }
                    size={104}
                  />
                </div>
                <small>Scan to join</small>
              </div>
            </section>

            <section className="lobby-waiting-card" aria-label="Waiting for players">
              <div className="lobby-waiting-head">
                <div className="flex items-center gap-2.5 flex-wrap">
                  <h2>
                    WAITING FOR PLAYERS{" "}
                    <span className="text-muted-foreground text-lg">
                      ({visible.length}/{s.settings.maxPlayers})
                    </span>
                  </h2>
                </div>
                <span
                  className={`lobby-wait-pill ${
                    visible.length >= s.settings.minPlayersToStart && visible.every((p) => p.ready)
                      ? "is-ready"
                      : ""
                  }`}
                >
                  <span className="status-dot" />
                  {visible.length < s.settings.minPlayersToStart
                    ? `Need ${s.settings.minPlayersToStart - visible.length} more`
                    : visible.every((p) => p.ready)
                      ? "All players ready"
                      : "Waiting for ready"}
                </span>
              </div>

              <div className="lobby-lineup-grid">
                {visible.map((p) => {
                  const isOnline = serverNow - p.lastSeen < 15000;
                  return (
                    <div className="player-row" key={p.id}>
                      <Avatar name={p.name} />
                      <div className="player-meta">
                        <strong>
                          {p.name}
                          {p.id === playerId && <span className="you-chip">YOU</span>}{" "}
                          {p.id === s.host && <Crown size={13} className="inline text-gold" />}
                        </strong>
                        <small>
                          <span className={`status-dot ${isOnline ? "" : "is-offline"}`} />
                          {isOnline ? "Connected" : "Offline"} · {rupees(p.balance)}
                        </small>
                      </div>
                      <span className={`badge ${p.ready ? "ready" : ""}`}>
                        {p.ready ? "READY" : "WAITING"}
                      </span>
                      {host && p.id !== playerId && (
                        <Button
                          size="icon"
                          variant="outline"
                          aria-label={`Remove ${p.name}`}
                          onClick={() => {
                            setTarget(p.id);
                            setModal("kick");
                          }}
                        >
                          <Trash2 size={14} />
                        </Button>
                      )}
                    </div>
                  );
                })}
              </div>

              <div className="lobby-cta-stack">
                <Button
                  className="w-full hero-button"
                  variant={me?.ready ? "secondary" : "default"}
                  onClick={() => send("ready")}
                  disabled={pending || !connected}
                >
                  {me?.ready ? (
                    <>
                      <Check /> YOU’RE READY
                    </>
                  ) : (
                    <>
                      I’M READY <Check />
                    </>
                  )}
                </Button>

                {host && (
                  <>
                    <Button
                      className="w-full hero-button"
                      disabled={
                        pending ||
                        !connected ||
                        visible.length < s.settings.minPlayersToStart ||
                        visible.some((p) => !p.ready)
                      }
                      onClick={() => {
                        const first = visible[pickRandomIndex(visible.length)]?.id;
                        void send("start", first ? { target: first } : {});
                      }}
                    >
                      START GAME <ArrowRight />
                    </Button>
                    <div className="host-tools">
                      <Button
                        className="host-btn"
                        variant="outline"
                        onClick={() => open("settings")}
                      >
                        <Settings /> House rules
                      </Button>
                      <Button className="host-btn" variant="outline" onClick={() => open("close")}>
                        Close room
                      </Button>
                    </div>
                  </>
                )}

                <div className="arena-links">
                  <Button variant="outline" className="util-btn" asChild>
                    <a href={`/history/${code}`}>
                      <History size={16} /> Game History
                    </a>
                  </Button>
                  <Button
                    variant="outline"
                    className="util-btn util-btn-leave"
                    onClick={() => open("leave")}
                  >
                    <LogOut size={16} /> Leave Room
                  </Button>
                </div>
              </div>
            </section>
          </div>
        ) : s.status === "COMPLETED" && result ? (
          <div className="result">
            <div className="result-top-bar">
              <Button variant="outline" size="icon" className="back-btn back-btn-sm" asChild>
                <a href="/" aria-label="Back">
                  <ChevronLeft size={16} />
                </a>
              </Button>
              <div className="round-banner arena-pill">
                ROUND {String(s.round).padStart(2, "0")} · SETTLED
              </div>
              <span className="result-time-chip">
                {Math.max(1, Math.round(result.duration / 1000))}s
              </span>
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
                        : `${s.players.find((p) => p.id === result.winner)?.name.toUpperCase()} WINS`}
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
                              const n = s.players.find((p) => p.id === id)?.name ?? "Player";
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
                    {visible.map((p) => {
                      const isWinner = winnerIds.includes(p.id);
                      const share = payouts[p.id] ?? 0;
                      return (
                        <div className={`player-row ${isWinner ? "is-winner" : ""}`} key={p.id}>
                          <Avatar name={p.name} />
                          <div className="player-meta">
                            <strong>
                              {p.name}
                              {p.id === playerId && <span className="you-chip">YOU</span>}{" "}
                              {p.id === s.host && <Crown size={13} className="inline text-gold" />}
                            </strong>
                            <small>
                              {isWinner
                                ? isTie
                                  ? `TIED · +${rupees(share)}`
                                  : "ROUND WINNER"
                                : "SETTLED"}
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
            {host && (
              <>
                <Button
                  className="w-full hero-button mt-5"
                  onClick={() => send("next")}
                  disabled={pending}
                >
                  NEXT ROUND <ArrowRight />
                </Button>
                <div className="host-tools justify-center">
                  <Button className="host-btn" variant="outline" onClick={() => send("lobby")}>
                    Return to lobby
                  </Button>
                </div>
              </>
            )}
            <div className="arena-links justify-center mt-4">
              <Button variant="outline" className="util-btn" asChild>
                <a href={`/history/${code}`}>
                  <History size={16} /> Game History
                </a>
              </Button>
              <Button
                variant="outline"
                className="util-btn util-btn-leave"
                onClick={() => open("leave")}
              >
                <LogOut size={16} /> Leave Room
              </Button>
            </div>
            <div className="text-left mt-6">
              <EventList s={s} roundOnly />
            </div>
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
                  <strong>{code}</strong>
                  <Button
                    size="sm"
                    variant="ghost"
                    className="copy-code-btn"
                    aria-label="Copy room code"
                    onClick={() => {
                      void navigator.clipboard.writeText(code);
                      toast.success("Code copied");
                    }}
                  >
                    <Copy size={11} />
                  </Button>
                </span>
              </span>
              <div className="arena-live-right">
                {me && (
                  <span className="role-pill" title={host ? `HOST · ${me.name}` : me.name}>
                    {host && <Crown size={10} className="text-gold shrink-0" />}
                    <span className="truncate">{host ? `HOST · ${me.name}` : me.name}</span>
                  </span>
                )}
                <span
                  className={`live-badge ${connected ? "" : "is-reconnecting"}`}
                  title={connected ? "Live" : "Reconnecting"}
                >
                  {connected ? "LIVE" : "RETRY"}
                </span>
                <Button
                  variant="outline"
                  size="icon"
                  className="compact-icon-btn"
                  aria-label={sound ? "Mute sound" : "Enable sound"}
                  onClick={toggleSound}
                >
                  {sound ? <Volume2 size={13} /> : <VolumeX size={13} />}
                </Button>
              </div>
            </div>
            <div className="arena-status-row">
              <div className="round-banner arena-pill">
                ROUND {String(s.round).padStart(2, "0")}
              </div>
              <div className={`turn-banner arena-pill ${myTurn ? "is-local" : "is-waiting"}`}>
                {!myTurn && (s.status === "ACTIVE" || s.status === "BOOTING") && !s.paused && (
                  <Hourglass size={13} className="inline shrink-0" />
                )}
                <span>
                  {s.status === "BOOTING"
                    ? `MANDATORY BOOT · ${rupees(s.settings.boot)}`
                    : s.paused
                      ? "ARENA PAUSED"
                      : s.status === "REVIEW"
                        ? host
                          ? "HOST · ANNOUNCE WINNER"
                          : "WAITING FOR HOST"
                        : side
                          ? "SIDESHOW"
                          : myTurn
                            ? "YOUR CHANCE"
                            : `WAITING FOR ${turn?.name.toUpperCase() ?? "PLAYER"}’S ACTION`}
                </span>
              </div>
            </div>
            <div className="arena-board arena-stage">
              <img
                className="arena-backdrop arena-table-art"
                src={tableUrl}
                alt="Gold-rimmed crimson Teen Patti table"
              />
              <div className="pot pot-bet">
                <div className="pot-total">{rupees(s.pot)}</div>
                <div className="chip-stack" key={s.pot}>
                  {(() => {
                    const basePot = Math.max(1, s.settings.boot * Math.max(2, visible.length));
                    const ratio = Math.max(1, Math.floor(s.pot / basePot));
                    const count =
                      s.pot <= 0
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
                  BOOT {rupees(s.settings.boot)} · BLIND {rupees(s.stake)} · SEEN{" "}
                  {rupees(s.stake * 2)}
                </div>
              </div>
              {visible.map((p) => {
                const localIndex = Math.max(
                  0,
                  visible.findIndex((q) => q.id === playerId),
                );
                const i = (visible.indexOf(p) - localIndex + visible.length) % visible.length;
                const [leftPct, topPct] = getCornerPosition(i, visible.length);
                const style = {
                  "--seat-x": `${leftPct}%`,
                  "--seat-y": `${topPct}%`,
                  left: `${leftPct}%`,
                  top: `${topPct}%`,
                } as CSSProperties;
                const isOnline = serverNow - p.lastSeen < 15000;
                const statusLabel =
                  s.status === "BOOTING" && p.status === "ACTIVE"
                    ? p.bootPaid
                      ? "BOOTED"
                      : `BOOT ${rupees(s.settings.boot)}`
                    : p.status === "FOLDED"
                      ? "PACK"
                      : p.status === "OUT"
                        ? "OUT"
                        : p.seen
                          ? "SEEN"
                          : "BLIND";
                const badgeClass =
                  s.status === "BOOTING" && p.status === "ACTIVE"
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
                    aria-label={`${p.name} (${statusLabel}) · View details`}
                    onClick={() => {
                      setTarget(p.id);
                      setModal("player");
                    }}
                    className={`seat seat-circle ${p.id === s.turn && s.status === "ACTIVE" ? "turn" : ""} ${p.status !== "ACTIVE" ? "folded" : ""} ${p.id === playerId ? "local" : ""}`}
                  >
                    <span className={`badge ${badgeClass} seat-status-pill`}>{statusLabel}</span>
                    <span className="seat-orb">
                      <Avatar name={p.name} />
                      <span
                        className={`seat-dot orb-dot ${isOnline ? "" : "is-offline"}`}
                        title={isOnline ? "Online" : "Offline"}
                      />
                      {p.id === s.host && (
                        <span className="orb-crown" title="Host">
                          <Crown size={11} />
                        </span>
                      )}
                    </span>
                    <strong className="seat-name seat-orb-name">
                      {p.id === playerId ? `You (${p.name})` : p.name}
                    </strong>
                  </button>
                );
              })}
            </div>
            {s.status === "REVIEW" && (
              <section className="notice winner-panel text-center">
                <h2 className="text-3xl mb-2">
                  {s.proposal
                    ? `${s.players.find((p) => p.id === s.proposal)?.name} WON THIS ROUND?`
                    : "WHO WON THIS ROUND?"}
                </h2>
                {host ? (
                  <>
                    <div className="flex flex-wrap justify-center gap-3 mt-4">
                      {s.proposal ? (
                        <>
                          <Button
                            className="host-confirm-btn"
                            onClick={() => send("confirm")}
                            disabled={pending}
                          >
                            <Trophy /> CONFIRM WINNER · {rupees(s.pot)}
                          </Button>
                          <Button
                            className="host-btn"
                            variant="outline"
                            onClick={() => open("winner")}
                            disabled={pending}
                          >
                            ANNOUNCE WINNER
                          </Button>
                          {choosePlayers.length >= 2 && (
                            <Button
                              className="host-btn"
                              variant="outline"
                              onClick={() => open("tie")}
                              disabled={pending}
                            >
                              <Scale size={15} /> TIE · SPLIT POT
                            </Button>
                          )}
                        </>
                      ) : (
                        <>
                          <Button
                            className="host-confirm-btn"
                            onClick={() => open("winner")}
                            disabled={pending}
                          >
                            <Trophy /> ANNOUNCE WINNER · {rupees(s.pot)}
                          </Button>
                          {choosePlayers.length >= 2 && (
                            <Button
                              className="host-btn host-btn-gold"
                              variant="outline"
                              onClick={() => open("tie")}
                              disabled={pending}
                            >
                              <Scale size={15} /> TIE · SPLIT POT
                            </Button>
                          )}
                        </>
                      )}
                    </div>
                    <p className="text-muted-foreground text-xs mt-3">
                      Only you (the host) can announce and confirm the round winner. Everyone in the
                      room will be notified immediately.
                    </p>
                  </>
                ) : (
                  <p className="text-muted-foreground text-sm mt-2">
                    Waiting for <strong>{hostName}</strong> (Host) to announce &amp; confirm the
                    winner…
                  </p>
                )}
              </section>
            )}
            {side?.target === playerId && side.status === "PENDING" && (
              <section className="notice text-center">
                <h2 className="text-2xl">
                  {s.players.find((p) => p.id === side.requester)?.name} requested a sideshow
                </h2>
                <p className="text-sm text-muted-foreground mt-1">
                  Compare physical cards privately and choose whether to accept.
                </p>
                <div className="flex justify-center gap-3 mt-4">
                  <Button onClick={() => send("respond", { accept: true })} disabled={pending}>
                    Accept
                  </Button>
                  <Button
                    variant="outline"
                    onClick={() => send("respond", { accept: false })}
                    disabled={pending}
                  >
                    Decline
                  </Button>
                </div>
              </section>
            )}
            {side?.status === "ACCEPTED" && (side.requester === playerId || host) && (
              <section className="notice">
                <h2 className="text-2xl mb-4">COMPARE PHYSICAL CARDS · WHO PACKS?</h2>
                <div className="flex flex-wrap gap-3">
                  {[side.requester, side.target].map((id) => (
                    <Button
                      key={id}
                      variant="outline"
                      onClick={() => send("sideshow-result", { target: id })}
                      disabled={pending}
                    >
                      {s.players.find((p) => p.id === id)?.name} loses
                    </Button>
                  ))}
                  {s.settings.tieRule !== "hostDecides" && (
                    <Button
                      variant="secondary"
                      onClick={() => send("sideshow-result")}
                      disabled={pending}
                    >
                      Tie
                    </Button>
                  )}
                </div>
              </section>
            )}
            {host && (
              <div className="host-tools">
                <span className="mini-title self-center mr-1 flex items-center gap-1 text-gold font-bold">
                  <Crown size={14} /> HOST CONTROLS
                </span>
                <Button
                  className="host-btn"
                  variant="outline"
                  onClick={() => send(s.paused ? "resume" : "pause")}
                  disabled={pending || s.status !== "ACTIVE"}
                >
                  {s.paused ? <Play size={15} /> : <Pause size={15} />}
                  {s.paused ? "Resume game" : "Pause game"}
                </Button>
                {s.status === "REVIEW" && (
                  <>
                    <Button
                      className="host-btn host-btn-gold"
                      variant="outline"
                      onClick={() => open("winner")}
                      disabled={pending}
                    >
                      <Trophy size={15} /> Announce winner
                    </Button>
                    {choosePlayers.length >= 2 && (
                      <Button
                        className="host-btn"
                        variant="outline"
                        onClick={() => open("tie")}
                        disabled={pending}
                      >
                        <Scale size={15} /> Tie · Split pot
                      </Button>
                    )}
                  </>
                )}
              </div>
            )}
            <div className="arena-links">
              <Button variant="outline" className="util-btn" asChild>
                <a href={`/history/${code}`}>
                  <History size={16} /> Game History
                </a>
              </Button>
              <Button
                variant="outline"
                className="util-btn util-btn-leave"
                onClick={() => open("leave")}
              >
                <LogOut size={16} /> Leave Room
              </Button>
            </div>
          </>
        )}
        {error && (
          <p className="error" role="alert">
            {error}
          </p>
        )}
      </main>
      {view === "game" && s.status === "ACTIVE" && (
        <div className="arena-actions-wrap">
          {myTurn ? (
            <div className="arena-actions-stack">
              <Button
                variant="arena"
                data-tone="red"
                className="chaal-primary-btn"
                aria-label="CHAAL"
                title="Open Chaal amount dropdown"
                disabled={pending || !connected || !legal.length}
                onClick={() => open("bet")}
              >
                <Coins />
                <span>CHAAL · PLACE BET</span>
              </Button>
              <div className="arena-actions">
                <Button
                  variant="arena"
                  data-tone={me?.seen ? "seen" : "default"}
                  aria-label={me?.seen ? "Cards seen" : "Unblind cards"}
                  title={
                    me?.seen
                      ? "Seen is active for this round"
                      : "Click to unblind and mark your cards as SEEN"
                  }
                  disabled={pending || !connected || me?.status !== "ACTIVE" || me.seen}
                  onClick={() => send("seen")}
                >
                  {me?.seen ? <Eye /> : <EyeOff />}
                  {me?.seen ? "SEEN" : "UNBLIND"}
                </Button>
                <Button
                  variant="arena"
                  data-tone="blue"
                  title="Choose a player to request a sideshow comparison"
                  disabled={pending || !connected || !canSideshow(s, playerId)}
                  onClick={() => open("sideshow")}
                >
                  <Users />
                  SIDESHOW
                </Button>
                <Button
                  variant="arena"
                  data-tone="pack"
                  title="Pack your hand; contributions stay in the pot"
                  disabled={pending || !connected}
                  onClick={() => open("pack")}
                >
                  <Flag />
                  PACK
                </Button>
                <Button
                  variant="arena"
                  data-tone="show"
                  title="Only available with two active players"
                  disabled={pending || !connected || !showCheck(s, playerId).ok}
                  onClick={() => send("show")}
                >
                  <Spade />
                  SHOW
                </Button>
              </div>
            </div>
          ) : (
            <div className="waiting-action-bar">
              <Hourglass size={16} />
              <span>
                {s.paused
                  ? "Arena paused by host."
                  : side
                    ? "Waiting for sideshow comparison…"
                    : `Waiting for ${turn?.name ?? "other player"}’s action…`}
              </span>
            </div>
          )}
          <div className="arena-disclaimer">
            <ShieldCheck size={13} />
            {pending
              ? "Saving action…"
              : myTurn
                ? "Tap Unblind, Chaal, Pack, or Show."
                : "Your action buttons will appear on your chance."}
            <Button size="icon" variant="outline" asChild>
              <a href="/rules" aria-label="Rules" target="_blank" rel="noreferrer">
                <BookOpen />
              </a>
            </Button>
          </div>
        </div>
      )}
      <Dialog
        open={modal !== null}
        onOpenChange={(v) => {
          if (!v) {
            if (modal === "sideshow" && s?.sideshowRechoose) {
              dismissedSideshowRef.current = sideshowRechooseKey;
            }
            setModal(null);
          }
        }}
      >
        <DialogContent className="glass-dialog max-h-[85vh] overflow-y-auto">
          <DialogTitle>
            {modal === "player" && selectedPlayer
              ? selectedPlayer.id === playerId
                ? `You (${selectedPlayer.name})`
                : selectedPlayer.name
              : modal === "bet"
                ? "SELECT YOUR CHAAL"
                : modal === "sideshow"
                  ? "REQUEST SIDESHOW"
                  : modal === "pack"
                    ? "PACK YOUR HAND?"
                    : modal === "settings"
                      ? "HOUSE RULES"
                      : modal === "winner"
                        ? "ANNOUNCE THE WINNER"
                        : modal === "tie"
                          ? "DECLARE TIE & SPLIT POT"
                          : modal === "correct"
                            ? "CORRECT THE WINNER"
                            : modal === "kick"
                              ? "REMOVE PLAYER?"
                              : modal === "close"
                                ? "CLOSE THIS ARENA?"
                                : "LEAVE THE ARENA?"}
          </DialogTitle>
          <DialogDescription>
            {modal === "player" && selectedPlayer
              ? `${selectedPlayer.id === s.host ? "Room Host" : "Player"} · ${
                  serverNow - selectedPlayer.lastSeen < 15000 ? "Online" : "Offline"
                }`
              : modal === "bet"
                ? `Balance: ${rupees(me?.balance ?? 0)} · Current stake: ${rupees(s.stake)} · Playing ${me?.seen ? "SEEN" : "BLIND"}.`
                : modal === "sideshow"
                  ? (s.sideshowDeclined?.length ?? 0) > 0
                    ? `Previous sideshow declined. Pick another player (${Math.max(0, MAX_SIDESHOW_FURTHER_REQUESTS - Math.max(0, (s.sideshowRequestsCount ?? 1) - 1))} further requests left).`
                    : "Choose any active player to request a sideshow comparison."
                  : modal === "pack"
                    ? "Your status changes to PACK and contributions stay in the pot."
                    : modal === "tie"
                      ? `Split ${rupees(s.pot)} equally among the tied players below.`
                      : modal === "winner" || modal === "correct"
                        ? `The full pot ${rupees(modal === "correct" ? (result?.amount ?? 0) : s.pot)} goes to the selected player and everyone will be notified.`
                        : modal === "settings"
                          ? "Settings lock when the game starts."
                          : "This action updates the room for everyone."}
          </DialogDescription>
          {modal === "player" && selectedPlayer && (
            <div className="player-detail-sheet">
              <div className="detail-grid">
                <div className="detail-card">
                  <span>Balance</span>
                  <strong className="text-gold">{rupees(selectedPlayer.balance)}</strong>
                </div>
                <div className="detail-card">
                  <span>In Pot</span>
                  <strong>{rupees(selectedPlayer.contribution)}</strong>
                </div>
                <div className="detail-card">
                  <span>Card Status</span>
                  <strong>
                    {selectedPlayer.status === "FOLDED"
                      ? "PACK"
                      : selectedPlayer.status === "OUT"
                        ? "OUT"
                        : selectedPlayer.seen
                          ? "SEEN"
                          : "BLIND"}
                  </strong>
                </div>
                <div className="detail-card">
                  <span>Turn Status</span>
                  <strong>
                    {selectedPlayer.status !== "ACTIVE"
                      ? selectedPlayer.status === "FOLDED"
                        ? "Packed"
                        : "Sitting out"
                      : s.turn === selectedPlayer.id && s.status === "ACTIVE"
                        ? "Their Chance"
                        : "Waiting"}
                  </strong>
                </div>
              </div>
            </div>
          )}
          {modal === "bet" && (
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
                  const canAdd = activeChip || n <= (me?.balance ?? 0);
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
                      aria-label="Custom chaal amount"
                      placeholder={`Enter exact amount (min ${rupees(baseBet)})`}
                      value={customChaalInput}
                      onChange={(e) => {
                        setCustomChaalInput(e.target.value.replace(/[^0-9]/g, ""));
                      }}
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
                      ? `Cannot exceed your balance (${rupees(me?.balance ?? 0)}).`
                      : exceedsMaxStake
                        ? `Exceeds room max stake (${rupees(s.settings.maxStake)}).`
                        : me?.seen && totalChaal % 2 !== 0
                          ? "Seen bets must be an even number."
                          : `Minimum Chaal is ${rupees(baseBet)}.`}
                  </small>
                )}
              </div>
            </div>
          )}
          {modal === "sideshow" && (
            <label>
              Send sideshow request to
              <select
                aria-label="Sideshow target player"
                value={target}
                onChange={(e) => setTarget(e.target.value)}
              >
                <option value="">Choose a player</option>
                {choosePlayers
                  .filter((p) => p.id !== playerId)
                  .map((p) => {
                    const rejected = (s.sideshowDeclined ?? []).includes(p.id);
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
          {(modal === "winner" || modal === "correct") && (
            <label>
              Winning player
              <select value={target} onChange={(e) => setTarget(e.target.value)}>
                <option value="">Choose a player</option>
                {choosePlayers.map((p) => (
                  <option value={p.id} key={p.id}>
                    {p.name}
                  </option>
                ))}
              </select>
            </label>
          )}
          {modal === "tie" && (
            <div className="grid gap-3">
              <div className="chaal-chip-toggles" role="group" aria-label="Select tied players">
                {choosePlayers.map((p) => {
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
              <div className="chaal-selected-note">
                {tiedTargets.length >= 2 ? (
                  (() => {
                    const shares = splitPot(s.pot, tiedTargets.length);
                    return (
                      <span>
                        Split payout:{" "}
                        <strong className="text-gold">
                          {tiedTargets
                            .map((id, idx) => {
                              const name = s.players.find((p) => p.id === id)?.name ?? "Player";
                              return `${name} +${rupees(shares[idx] ?? 0)}`;
                            })
                            .join(" · ")}
                        </strong>
                      </span>
                    );
                  })()
                ) : (
                  <small className="text-primary">Select at least 2 tied players to split.</small>
                )}
              </div>
            </div>
          )}
          {modal === "settings" && draft && <SettingsFields value={draft} onChange={setDraft} />}
          {modal === "player" ? (
            <div className="flex justify-end mt-3">
              <Button className="w-full" variant="outline" onClick={() => setModal(null)}>
                Close
              </Button>
            </div>
          ) : (
            <div className="flex gap-3 mt-3">
              <Button
                variant="outline"
                onClick={() => {
                  if (modal === "sideshow" && s?.sideshowRechoose) {
                    dismissedSideshowRef.current = sideshowRechooseKey;
                  }
                  setModal(null);
                }}
                disabled={pending}
              >
                Cancel
              </Button>
              <Button
                className="flex-1"
                disabled={
                  pending ||
                  !connected ||
                  (modal === "bet" && !chaalValid) ||
                  (modal === "sideshow" && !target) ||
                  (modal === "tie" && tiedTargets.length < 2) ||
                  ((modal === "winner" || modal === "correct") && !target)
                }
                onClick={() => {
                  if (modal === "bet") void perform("bet", { amount: totalChaal });
                  else if (modal === "sideshow") void perform("sideshow", { target });
                  else if (modal === "pack") void perform("pack");
                  else if (modal === "settings" && draft)
                    void perform("settings", { settings: draft });
                  else if (modal === "winner") void perform("confirm", { target });
                  else if (modal === "tie") void perform("tie", { targets: tiedTargets });
                  else if (modal === "correct") void perform("correct", { target });
                  else if (modal === "kick") void perform("kick", { target });
                  else if (modal === "close") void perform("close");
                  else if (modal === "leave") void perform("leave");
                }}
              >
                {pending
                  ? "Confirming…"
                  : modal === "winner"
                    ? "Announce & Confirm Winner"
                    : modal === "sideshow"
                      ? "Send Sideshow Request"
                      : modal === "tie"
                        ? `Split ${rupees(s.pot)} · Tie`
                        : modal === "bet"
                          ? `Place Chaal ${rupees(totalChaal)}`
                          : "Confirm"}{" "}
                <Check />
              </Button>
            </div>
          )}
        </DialogContent>
      </Dialog>
      <Dialog
        open={s.status === "BOOTING" && me?.status === "ACTIVE" && modal === null}
        onOpenChange={() => undefined}
      >
        <DialogContent hideCloseButton className="glass-dialog max-h-[85vh] overflow-y-auto">
          <DialogTitle>MANDATORY BASE BOOT · ROUND {String(s.round).padStart(2, "0")}</DialogTitle>
          <DialogDescription>
            Every seated player must place the mandatory base boot before this match starts.
          </DialogDescription>
          <div className="boot-modal-banner">
            <span>MANDATORY BASE BOOT</span>
            <strong className="text-gold">{rupees(s.settings.boot)}</strong>
            <small>
              {choosePlayers.filter((p) => p.bootPaid).length}/{choosePlayers.length} players placed
              boot
            </small>
          </div>
          {!me?.bootPaid ? (
            <Button
              className="w-full hero-button mt-2"
              disabled={pending || !connected}
              onClick={() => void send("boot")}
            >
              {pending ? "Placing…" : `PLACE IT · ${rupees(s.settings.boot)}`} <Check />
            </Button>
          ) : (
            <p className="text-center text-xs text-muted-foreground mt-2">
              Your mandatory base boot ({rupees(s.settings.boot)}) is in the pot. Waiting for other
              players…
            </p>
          )}
          <div className="grid gap-2 mt-2">
            {choosePlayers.map((p) => (
              <div className="boot-player-row" key={p.id}>
                <span className="font-semibold text-sm">
                  {p.id === playerId ? `You (${p.name})` : p.name}
                </span>
                {p.bootPaid ? (
                  <span className="badge ready">PAID {rupees(s.settings.boot)}</span>
                ) : p.id === playerId ? (
                  <Button
                    size="sm"
                    disabled={pending || !connected}
                    onClick={() => void send("boot")}
                  >
                    Place it · {rupees(s.settings.boot)}
                  </Button>
                ) : (
                  <span className="badge">PENDING</span>
                )}
              </div>
            ))}
          </div>
        </DialogContent>
      </Dialog>
    </Shell>
  );
}
function EventList({
  s,
  roundOnly = false,
  events: sourceEvents,
}: {
  s: State;
  roundOnly?: boolean;
  events?: Event[];
}) {
  const events = (sourceEvents ?? s.events).filter((e) => !roundOnly || e.round === s.round);
  return (
    <div>
      {!events.length && <p className="page-subtitle">The story starts with your first round.</p>}
      {events
        .slice()
        .reverse()
        .map((e) => (
          <div className="event-row" key={e.id}>
            <time>
              {new Date(e.at).toLocaleTimeString("en-GB", { hour: "2-digit", minute: "2-digit" })}
            </time>
            <span>
              <strong>
                {e.actor === SYSTEM_ACTOR
                  ? "System"
                  : (s.players.find((p) => p.id === e.actor)?.name ?? "Host")}
              </strong>{" "}
              · {e.type.replaceAll("-", " ")}{" "}
              {e.amount > 0 && <strong className="text-gold">{rupees(e.amount)}</strong>}{" "}
              <span className="text-muted-foreground">
                · {e.round > 0 ? `Round ${e.round}` : "Lobby"}
              </span>
            </span>
          </div>
        ))}
    </div>
  );
}

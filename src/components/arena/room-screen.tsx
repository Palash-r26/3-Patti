import { useState, useEffect, type CSSProperties } from "react";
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
  Undo2,
  Trash2,
  History,
  Settings,
  Clock,
  EyeOff,
  Spade,
  ShieldCheck,
  Volume2,
  VolumeX,
} from "lucide-react";
import { toast } from "sonner";
import { useRoom } from "@/game/use-room";
import { getLegalBets, active, canSideshow, showCheck } from "@/game/engine";
import { rupees, type Action, type State } from "@/game/shared";
import { Shell, Avatar } from "./shell";
import { SettingsFields } from "./entry-form";
import ringArt from "@/assets/ring.asset.json";

type Modal = "bet" | "pack" | "settings" | "winner" | "correct" | "kick" | "close" | "leave" | null;
export function RoomScreen({ code, view }: { code: string; view: "lobby" | "game" | "history" }) {
  const { state: s, playerId, error, pending, connected, send } = useRoom(code);
  const [sound, setSound] = useState(false);
  const [modal, setModal] = useState<Modal>(null);
  const [target, setTarget] = useState("");
  const [amount, setAmount] = useState(0);
  const [now, setNow] = useState(0);
  const [draft, setDraft] = useState<State["settings"] | null>(null);
  useEffect(() => {
    setSound(localStorage.getItem("arena-sound") === "true");
    setNow(Date.now());
    const timer = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(timer);
  }, []);
  useEffect(() => {
    if (s && view === "lobby" && ["ACTIVE", "REVIEW", "COMPLETED"].includes(s.status))
      window.location.replace(`/game/${code}`);
  }, [s?.status, view, code]);
  if (!s)
    return (
      <Shell>
        <main className="container-arena page">
          <h1 className="page-title">{error ? "YOUR ARENA" : "TAKING YOUR SEAT…"}</h1>
          <p className="page-subtitle">{error || "Connecting to your room."}</p>
          {error && (
            <Button asChild>
              <a href={`/join-room?code=${code}`}>
                Join room <ArrowRight />
              </a>
            </Button>
          )}
        </main>
      </Shell>
    );
  const me = s.players.find((p) => p.id === playerId);
  const host = s.host === playerId;
  const myTurn = s.turn === playerId && s.status === "ACTIVE" && !s.paused && !s.sideshow;
  const legal = getLegalBets(s, playerId);
  const turn = s.players.find((p) => p.id === s.turn);
  const visible = s.players.filter((p) => !p.removed);
  const side = s.sideshow;
  const result = s.results.at(-1);
  const perform = async (
    type: Action["type"],
    extra: Partial<Pick<Action, "amount" | "target" | "accept" | "settings">> = {},
  ) => {
    await send(type, extra);
    setModal(null);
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
    setTarget("");
    setAmount(legal[0] ?? 0);
    setDraft(s.settings);
    setModal(m);
  };
  const choosePlayers = active(s);
  const liveGame = view === "game" && ["ACTIVE", "REVIEW"].includes(s.status);
  const toggleSound = () => {
    const v = !sound;
    setSound(v);
    localStorage.setItem("arena-sound", String(v));
  };
  return (
    <Shell footer={view !== "game"}>
      {!connected && (
        <div className="offline-banner">
          Reconnecting to your arena… Actions wait for confirmation.
        </div>
      )}
      <main className={`container-arena page ${liveGame ? "arena-page" : ""}`}>
        {view === "history" ? (
          <>
            <Button variant="ghost" asChild>
              <a href={`/game/${code}`}>
                <ChevronLeft /> Back to arena
              </a>
            </Button>
            <div className="eyebrow mt-6">THE NIGHT, ON RECORD</div>
            <h1 className="page-title">ARENA HISTORY</h1>
            <p className="page-subtitle">
              {s.name} · {code} · {s.results.length} settled rounds
            </p>
            {s.results.map((r) => (
              <div className="player-row mb-3" key={r.round}>
                <Trophy className="text-gold" />
                <div className="player-meta">
                  <strong>
                    Round {r.round} · {s.players.find((p) => p.id === r.winner)?.name}
                  </strong>
                  <small>{Math.round(r.duration / 1000)} seconds</small>
                </div>
                <strong className="text-gold">{rupees(r.amount)}</strong>
              </div>
            ))}
            <EventList s={s} />
          </>
        ) : s.status === "CLOSED" ? (
          <div className="result">
            <h1>ARENA CLOSED</h1>
            <p className="page-subtitle">This game night has ended.</p>
            <Button asChild>
              <a href="/">Back home</a>
            </Button>
          </div>
        ) : s.status === "LOBBY" ? (
          <>
            <div className="eyebrow">THE PRE-GAME</div>
            <h1 className="page-title">{s.name.toUpperCase()}</h1>
            <p className="page-subtitle">Bring your deck. Your arena is ready.</p>
            <div className="form-layout">
              <section>
                <div className="section-heading">
                  <h2>
                    THE LINEUP{" "}
                    <span className="text-muted-foreground text-lg">
                      {visible.length}/{s.settings.maxPlayers}
                    </span>
                  </h2>
                  <span className="mini-title">
                    <Users size={14} className="inline mr-2" />
                    Waiting for players
                  </span>
                </div>
                <div className="player-list">
                  {visible.map((p) => (
                    <div className="player-row" key={p.id}>
                      <Avatar name={p.name} />
                      <div className="player-meta">
                        <strong>
                          {p.name}{" "}
                          {p.id === playerId && (
                            <span className="text-muted-foreground text-xs">(you)</span>
                          )}{" "}
                          {p.id === s.host && <Crown size={13} className="inline text-gold" />}
                        </strong>
                        <small>
                          <span className="status-dot" />
                          {now - p.lastSeen < 15000 ? "Connected" : "Disconnected"} ·{" "}
                          {rupees(p.balance)}
                        </small>
                      </div>
                      <span className={`badge ${p.ready ? "ready" : ""}`}>
                        {p.ready ? "READY" : "NOT READY"}
                      </span>
                      {host && p.id !== playerId && (
                        <Button
                          size="icon"
                          variant="ghost"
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
                  ))}
                </div>
                <Button
                  className="w-full mt-5 hero-button"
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
                    <div className="host-tools">
                      <Button variant="outline" onClick={() => open("settings")}>
                        <Settings /> House rules
                      </Button>
                      <Button variant="ghost" onClick={() => open("close")}>
                        Close room
                      </Button>
                    </div>
                    {s.settings.startingPlayer === "hostPick" && (
                      <label>
                        Starting player
                        <select value={target} onChange={(e) => setTarget(e.target.value)}>
                          <option value="">Choose first player</option>
                          {visible.map((p) => (
                            <option value={p.id} key={p.id}>
                              {p.name}
                            </option>
                          ))}
                        </select>
                      </label>
                    )}
                    <Button
                      className="w-full hero-button mt-4"
                      disabled={
                        pending ||
                        !connected ||
                        visible.length < s.settings.minPlayersToStart ||
                        visible.some((p) => !p.ready) ||
                        (s.settings.startingPlayer === "hostPick" && !target)
                      }
                      onClick={() => {
                        const first =
                          s.settings.startingPlayer === "random"
                            ? visible[
                                (crypto.getRandomValues(new Uint32Array(1))[0] ?? 0) %
                                  visible.length
                              ]?.id
                            : target;
                        void send("start", first ? { target: first } : {});
                      }}
                    >
                      START GAME <ArrowRight />
                    </Button>
                  </>
                )}
              </section>
              <aside className="summary">
                <div className="mini-title">YOUR ROOM CODE</div>
                <div className="room-code">{code}</div>
                <div className="flex gap-2">
                  <Button
                    variant="outline"
                    onClick={() => {
                      void navigator.clipboard.writeText(code);
                      toast.success("Room code copied");
                    }}
                  >
                    <Copy /> Copy code
                  </Button>
                  <Button variant="outline" onClick={share}>
                    <Share2 /> Invite friends
                  </Button>
                </div>
                <div className="qr">
                  <QRCodeSVG
                    value={
                      typeof window === "undefined"
                        ? code
                        : `${window.location.origin}/join-room?code=${code}`
                    }
                    size={144}
                  />
                </div>
                <div className="summary-row">
                  <span>Starting chips</span>
                  <strong>{rupees(s.settings.startingBalance)}</strong>
                </div>
                <div className="summary-row">
                  <span>Boot / max stake</span>
                  <strong>
                    {rupees(s.settings.boot)} / {rupees(s.settings.maxStake)}
                  </strong>
                </div>
                <div className="summary-row">
                  <span>Turn timer</span>
                  <strong>{s.settings.turnTimerSeconds}s</strong>
                </div>
                <div className="notice mt-6">
                  Physical cards. Virtual chips. Everyone plays in the same room, each on their own
                  device.
                </div>
              </aside>
            </div>
          </>
        ) : s.status === "COMPLETED" && result ? (
          <div className="result">
            <Trophy size={48} className="mx-auto text-gold" />
            <div className="eyebrow justify-center mt-6">ROUND {s.round} · SETTLED</div>
            <h1>{s.players.find((p) => p.id === result.winner)?.name.toUpperCase()} WINS</h1>
            <p className="page-subtitle">The cards have spoken. The pot is yours.</p>
            <div className="chip-stack">
              <div className="chip-pile" />
              <div className="chip-pile" />
              <div className="chip-pile" />
            </div>
            <div className="pot-total">{rupees(result.amount)}</div>
            <p className="page-subtitle mt-4">
              {rupees(result.previous)} → {rupees(result.balance)} ·{" "}
              {Math.round(result.duration / 1000)} seconds
            </p>
            <div className="player-list text-left">
              {visible.map((p) => (
                <div className="player-row" key={p.id}>
                  <Avatar name={p.name} />
                  <div className="player-meta">
                    <strong>{p.name}</strong>
                    <small>{p.id === result.winner ? "WINNER" : "ROUND COMPLETE"}</small>
                  </div>
                  <strong>{rupees(p.balance)}</strong>
                </div>
              ))}
            </div>
            {host && (
              <>
                <Button
                  className="w-full hero-button mt-6"
                  onClick={() => send("next")}
                  disabled={pending}
                >
                  NEXT ROUND <ArrowRight />
                </Button>
                <div className="host-tools justify-center">
                  <Button variant="outline" onClick={() => send("lobby")}>
                    Return to lobby
                  </Button>
                  <Button variant="ghost" onClick={() => open("correct")}>
                    Correct winner
                  </Button>
                </div>
              </>
            )}
            <Button variant="outline" asChild>
              <a href={`/history/${code}`}>
                <History /> Game history
              </a>
            </Button>
            <div className="text-left mt-8">
              <EventList s={s} roundOnly />
            </div>
          </div>
        ) : (
          <>
            <div className="arena-live-top">
              <span className="arena-room-label">
                Room code <strong>{code}</strong>
                <Button
                  size="icon"
                  variant="ghost"
                  aria-label="Copy room code"
                  onClick={() => {
                    void navigator.clipboard.writeText(code);
                    toast.success("Code copied");
                  }}
                >
                  <Copy />
                </Button>
              </span>
              <span className="live-badge">{connected ? "LIVE" : "RECONNECTING"}</span>
              <Button
                variant="ghost"
                size="icon"
                aria-label={sound ? "Mute sound" : "Enable sound"}
                onClick={toggleSound}
              >
                {sound ? <Volume2 /> : <VolumeX />}
              </Button>
            </div>
            <div className="round-banner">ROUND {String(s.round).padStart(2, "0")}</div>
            <div className={`turn-banner ${myTurn ? "is-local" : ""}`}>
              {s.paused
                ? "ARENA PAUSED"
                : s.status === "REVIEW"
                  ? "SHOW YOUR CARDS"
                  : side
                    ? "SIDESHOW"
                    : myTurn
                      ? "YOUR TURN"
                      : `${turn?.name.toUpperCase()}’S TURN`}
            </div>
            <div className="arena-board arena-stage">
              <img
                className="arena-backdrop"
                src={ringArt.url}
                alt="Crimson boxing-ring arena with gold corners"
              />
              <div className="ring" />
              <div className="pot">
                <div className="pot-label">IN THE MIDDLE</div>
                <div className="pot-total">{rupees(s.pot)}</div>
                <div className="chip-stack" key={s.pot}>
                  <div className="chip-pile" />
                  <div className="chip-pile" />
                  <div className="chip-pile" />
                </div>
                <div className="pot-label">
                  {s.players.filter((p) => p.contribution > 0).length} CONTRIBUTORS · STAKE{" "}
                  {rupees(s.stake)}
                </div>
              </div>
              {visible.map((p) => {
                const localIndex = visible.findIndex((q) => q.id === playerId);
                const i = (visible.indexOf(p) - localIndex + visible.length) % visible.length;
                const angle = Math.PI / 2 + (i * 2 * Math.PI) / visible.length;
                const style = {
                  "--seat-x": `${50 + 34 * Math.cos(angle)}%`,
                  "--seat-y": `${50 + 33 * Math.sin(angle)}%`,
                  left: `${50 + 34 * Math.cos(angle)}%`,
                  top: `${50 + 33 * Math.sin(angle)}%`,
                } as CSSProperties;
                return (
                  <div
                    key={p.id}
                    style={style}
                    data-axis={Math.abs(Math.cos(angle)) < 0.15 ? "vertical" : "side"}
                    className={`seat ${p.id === s.turn && s.status === "ACTIVE" ? "turn" : ""} ${p.status !== "ACTIVE" ? "folded" : ""} ${p.id === playerId ? "local" : ""}`}
                  >
                    <Avatar name={p.name} />
                    <strong>
                      {p.id === playerId ? "You" : p.name}{" "}
                      {p.id === s.host && <Crown size={11} className="inline text-gold" />}
                    </strong>
                    <div className="balance">{rupees(p.balance)}</div>
                    <div className={`badge ${p.seen ? "seen" : "blind"}`}>
                      {p.status !== "ACTIVE"
                        ? p.status
                        : now - p.lastSeen > 15000
                          ? "DISCONNECTED"
                          : p.seen
                            ? "SEEN"
                            : "BLIND"}
                    </div>
                    <small>In pot: {rupees(p.contribution)}</small>
                  </div>
                );
              })}
            </div>
            <div className="arena-clock">
              <Clock />
              {s.paused
                ? "PAUSED"
                : s.status === "REVIEW"
                  ? "SHOW"
                  : `00:${String(Math.max(0, Math.ceil((s.deadline - now) / 1000))).padStart(2, "0")}`}
            </div>
            {s.status === "REVIEW" && (
              <section className="notice text-center">
                <h2 className="text-3xl mb-3">
                  {s.proposal
                    ? `${s.players.find((p) => p.id === s.proposal)?.name} is the proposed winner`
                    : "WHO HAS THE WINNING HAND?"}
                </h2>
                {host && s.proposal ? (
                  <div className="flex flex-wrap justify-center gap-3">
                    <Button onClick={() => send("confirm")} disabled={pending}>
                      CONFIRM WINNER · {rupees(s.pot)} <Trophy />
                    </Button>
                    <Button variant="outline" onClick={() => send("reject")} disabled={pending}>
                      Reject
                    </Button>
                  </div>
                ) : (
                  me?.status === "ACTIVE" && (
                    <Button onClick={() => open("winner")} disabled={pending}>
                      PROPOSE WINNER <Trophy />
                    </Button>
                  )
                )}
                <p className="text-muted-foreground text-xs mt-3">
                  Only the host confirms settlement. No cards are entered here.
                </p>
              </section>
            )}
            {side?.target === playerId && side.status === "PENDING" && (
              <section className="notice text-center">
                <h2 className="text-2xl">
                  {s.players.find((p) => p.id === side.requester)?.name} requested a sideshow
                </h2>
                <p>{Math.max(0, Math.ceil((side.deadline - now) / 1000))} seconds to respond</p>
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
                <span className="mini-title self-center mr-2">
                  <Crown size={13} className="inline" /> HOST
                </span>
                <Button
                  variant="ghost"
                  onClick={() => send(s.paused ? "resume" : "pause")}
                  disabled={pending || s.status !== "ACTIVE"}
                >
                  {s.paused ? <Play /> : <Pause />}
                  {s.paused ? "Resume" : "Pause"}
                </Button>
                <Button
                  variant="ghost"
                  onClick={() => send("undo")}
                  disabled={pending || !s.undo || s.status !== "ACTIVE"}
                >
                  <Undo2 /> Undo last action
                </Button>
              </div>
            )}
            <div className="flex justify-between arena-links">
              <Button variant="ghost" asChild>
                <a href={`/history/${code}`}>
                  <History /> History
                </a>
              </Button>
              <Button variant="ghost" onClick={() => open("leave")}>
                <LogOut /> Leave arena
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
          <div className="arena-actions">
            <Button
              variant="arena"
              data-tone={me?.seen ? "seen" : "default"}
              aria-label={me?.seen ? "Cards seen" : "I’ve seen my cards"}
              title={
                me?.seen
                  ? "Seen is irreversible for this round"
                  : "Mark your physical cards as seen"
              }
              disabled={pending || !connected || s.paused || !!s.sideshow || me?.status !== "ACTIVE" || me.seen}
              onClick={() => send("seen")}
            >
              {me?.seen ? <Eye /> : <EyeOff />}
              {me?.seen ? "SEEN" : "BLIND"}
            </Button>
            <Button
              variant="arena"
              data-tone="red"
              aria-label="BET"
              title="Place a legal chaal"
              disabled={pending || !myTurn || !connected || !legal.length}
              onClick={() => open("bet")}
            >
              <Coins />
              CHAAL
            </Button>
            <Button
              variant="arena"
              data-tone="blue"
              title="Compare with the previous seen player"
              disabled={
                pending ||
                !myTurn ||
                !connected ||
                !canSideshow(s, playerId)
              }
              onClick={() => send("sideshow")}
            >
              <Users />
              SIDESHOW
            </Button>
            <Button
              variant="arena"
              title="Fold; contributions stay in the pot"
              disabled={pending || !myTurn || !connected}
              onClick={() => open("pack")}
            >
              <Flag />
              PACK
            </Button>
            <Button
              variant="arena"
              data-tone="show"
              title="Only available with two active players"
              disabled={
                pending ||
                !myTurn ||
                !connected ||
                !showCheck(s, playerId).ok
              }
              onClick={() => send("show")}
            >
              <Spade />
              SHOW
            </Button>
          </div>
          {myTurn && legal.length > 0 && (
            <div className="bet-presets">
              <span className="bet-label">SELECT BET AMOUNT</span>
              {legal.map((n) => (
                <Button
                  variant="outline"
                  disabled={pending || !connected}
                  key={n}
                  onClick={() => {
                    setAmount(n);
                    setModal("bet");
                  }}
                >
                  {rupees(n)}
                </Button>
              ))}
            </div>
          )}
          <div className="arena-disclaimer">
            <ShieldCheck size={13} />
            {pending
              ? "Confirming your action…"
              : "Physical cards stay on the table · Virtual chips only"}
            <Button size="icon" variant="ghost" asChild>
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
          if (!v) setModal(null);
        }}
      >
        <DialogContent className="max-h-[85vh] overflow-y-auto">
          <DialogTitle>
            {modal === "bet"
              ? "PLACE YOUR CHAAL"
              : modal === "pack"
                ? "PACK YOUR HAND?"
                : modal === "settings"
                  ? "HOUSE RULES"
                  : modal === "winner" || modal === "correct"
                    ? "DECLARE THE WINNER"
                    : modal === "kick"
                      ? "REMOVE PLAYER?"
                      : modal === "close"
                        ? "CLOSE THIS ARENA?"
                        : "LEAVE THE ARENA?"}
          </DialogTitle>
          <DialogDescription>
            {modal === "bet"
              ? `Available balance: ${rupees(me?.balance ?? 0)}. Stake: ${rupees(s.stake)}.`
              : modal === "pack"
                ? "Your contributions stay in the pot. You’ll return next round."
                : modal === "winner" || modal === "correct"
                  ? `The full pot ${rupees(modal === "correct" ? (result?.amount ?? 0) : s.pot)} goes to the selected player.`
                  : modal === "settings"
                    ? "Settings lock when the game starts."
                    : "This action updates the room for everyone."}
          </DialogDescription>
          {modal === "bet" && (
            <div className="modal-options">
              {legal.map((n) => (
                <Button
                  variant={n === amount ? "default" : "outline"}
                  key={n}
                  onClick={() => setAmount(n)}
                >
                  {rupees(n)}
                </Button>
              ))}
            </div>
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
          {modal === "settings" && draft && <SettingsFields value={draft} onChange={setDraft} />}
          <div className="flex gap-3 mt-3">
            <Button variant="outline" onClick={() => setModal(null)} disabled={pending}>
              Cancel
            </Button>
            <Button
              className="flex-1"
              disabled={
                pending || !connected || ((modal === "winner" || modal === "correct") && !target)
              }
              onClick={() => {
                if (modal === "bet") void perform("bet", { amount });
                else if (modal === "pack") void perform("pack");
                else if (modal === "settings" && draft)
                  void perform("settings", { settings: draft });
                else if (modal === "winner") void perform("propose", { target });
                else if (modal === "correct") void perform("correct", { target });
                else if (modal === "kick") void perform("kick", { target });
                else if (modal === "close") void perform("close");
                else if (modal === "leave") void perform("leave");
              }}
            >
              {pending ? "Confirming…" : "Confirm"} <Check />
            </Button>
          </div>
        </DialogContent>
      </Dialog>
    </Shell>
  );
}
function EventList({ s, roundOnly = false }: { s: State; roundOnly?: boolean }) {
  const events = s.events.filter((e) => !roundOnly || e.round === s.round);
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
              <strong>{s.players.find((p) => p.id === e.actor)?.name ?? "Host"}</strong> ·{" "}
              {e.type.replaceAll("-", " ")}{" "}
              {e.amount > 0 && <strong className="text-gold">{rupees(e.amount)}</strong>}{" "}
              <span className="text-muted-foreground">· Round {e.round}</span>
            </span>
          </div>
        ))}
    </div>
  );
}

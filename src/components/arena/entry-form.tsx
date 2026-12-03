import { useState, useEffect } from "react";
import { useServerFn } from "@tanstack/react-start";
import { Button } from "@/components/ui/button";
import { Switch } from "@/components/ui/switch";
import { ArrowRight, ShieldCheck, Users, Coins, ChevronLeft } from "lucide-react";
import { defaults, settingsSchema, rupees, type Settings } from "@/game/shared";
import { enterRoom } from "@/game/rooms.functions";
import { Shell, friendly } from "./shell";
export function SettingsFields({
  value,
  onChange,
}: {
  value: Settings;
  onChange: (s: Settings) => void;
}) {
  const update = (key: keyof Settings, v: unknown) => onChange({ ...value, [key]: v });
  return (
    <>
      <div className="field-grid">
        {(
          [
            ["maxPlayers", "Maximum players", 2, 8],
            ["startingBalance", "Starting chips (₹)", 100, 1000000],
            ["boot", "Boot (₹)", 1, 10000],
            ["maxStake", "Maximum stake (₹)", 1, 100000],
            ["turnTimerSeconds", "Turn timer (seconds)", 15, 300],
            ["minPlayersToStart", "Minimum players", 2, 8],
          ] as const
        ).map(([key, label, min, max]) => (
          <label key={key}>
            {label}
            <input
              type="number"
              min={min}
              max={max}
              required
              value={value[key]}
              onChange={(e) => update(key, Number(e.target.value))}
            />
          </label>
        ))}
        <label>
          Tie rule
          <select value={value.tieRule} onChange={(e) => update("tieRule", e.target.value)}>
            <option value="requesterLoses">Requester loses</option>
            <option value="split">Split / no elimination</option>
            <option value="hostDecides">Host decides</option>
          </select>
        </label>
        <label>
          First turn
          <select
            value={value.startingPlayer}
            onChange={(e) => update("startingPlayer", e.target.value)}
          >
            <option value="random">Random player</option>
            <option value="hostPick">Host picks</option>
          </select>
        </label>
      </div>
      {(
        [
          ["blindEnabled", "Blind play", "Allow blind and seen betting."],
          ["sideshowEnabled", "Sideshow", "Compare physical cards privately."],
          ["showEnabled", "Show", "A final comparison with two players."],
          [
            "autoPackDisconnected",
            "Auto-pack disconnected players",
            "Pack an offline seat after their turn expires.",
          ],
        ] as const
      ).map(([key, label, description]) => (
        <div className="switch-row" key={key}>
          <span>
            {label}
            <small>{description}</small>
          </span>
          <Switch aria-label={label} checked={value[key]} onCheckedChange={(v) => update(key, v)} />
        </div>
      ))}
    </>
  );
}
export function EntryForm({ mode }: { mode: "create" | "join" }) {
  const rpc = useServerFn(enterRoom);
  const [name, setName] = useState("");
  const [roomName, setRoomName] = useState("Friday Night Arena");
  const [code, setCode] = useState("");
  const [settings, setSettings] = useState(defaults);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState("");
  useEffect(() => {
    setCode(new URLSearchParams(window.location.search).get("code")?.toUpperCase() ?? "");
    setName(localStorage.getItem("arena-name") ?? "");
  }, []);
  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (pending) return;
    const parsed = settingsSchema.safeParse(settings);
    if (!parsed.success) {
      setError(parsed.error.issues[0]?.message ?? "Check your room settings.");
      return;
    }
    setPending(true);
    setError("");
    try {
      const result = await rpc({
        data: {
          mode,
          name,
          roomName,
          settings: parsed.data,
          actionId: crypto.randomUUID(),
          ...(mode === "join" ? { code: code.trim().toUpperCase() } : {}),
        },
      });
      localStorage.setItem(`arena-session-${result.state.code}`, result.token);
      localStorage.setItem("arena-name", name);
      localStorage.setItem("arena-last-room", result.state.code);
      window.location.assign(`/room/${result.state.code}`);
    } catch (e) {
      setError(friendly(e instanceof Error ? e.message : "Unable to enter the arena."));
      setPending(false);
    }
  }
  return (
    <Shell>
      <main className="container-arena page">
        <Button variant="ghost" asChild>
          <a href="/">
            <ChevronLeft /> Back to arena
          </a>
        </Button>
        <div className={mode === "join" ? "join-form" : ""}>
          <div className="eyebrow">
            {mode === "create" ? "YOUR TABLE. YOUR RULES." : "YOUR SEAT IS WAITING."}
          </div>
          <h1 className="page-title">
            {mode === "create" ? "CREATE YOUR ARENA" : "JOIN THE ARENA"}
          </h1>
          <p className="page-subtitle">
            {mode === "create"
              ? "Set the stakes. Gather your friends. Bring your own cards."
              : "A room code and your name. That’s all you need."}
          </p>
          <form onSubmit={submit} className={mode === "create" ? "form-layout" : ""}>
            <div>
              <div className="field-grid">
                <label className={mode === "join" ? "field-full" : ""}>
                  Your display name
                  <input
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    minLength={2}
                    maxLength={24}
                    required
                    placeholder="What do your friends call you?"
                    autoComplete="nickname"
                  />
                </label>
                {mode === "create" ? (
                  <label>
                    Arena name
                    <input
                      value={roomName}
                      onChange={(e) => setRoomName(e.target.value)}
                      minLength={2}
                      maxLength={40}
                      required
                    />
                  </label>
                ) : (
                  <label className="field-full">
                    Room code
                    <input
                      value={code}
                      onChange={(e) => setCode(e.target.value.toUpperCase())}
                      maxLength={6}
                      minLength={6}
                      pattern="[ABCDEFGHJKLMNPQRSTUVWXYZ23456789]{6}"
                      required
                      placeholder="ABCDEF"
                      className="font-display text-3xl"
                      autoComplete="off"
                    />
                  </label>
                )}
              </div>
              {mode === "create" && (
                <section className="form-section mt-7">
                  <h2>THE HOUSE RULES</h2>
                  <SettingsFields value={settings} onChange={setSettings} />
                </section>
              )}
              {error && (
                <p role="alert" className="error">
                  {error}
                </p>
              )}
              <Button type="submit" disabled={pending} className="w-full hero-button mt-6">
                {pending ? "Preparing your seat…" : mode === "create" ? "CREATE ROOM" : "JOIN ROOM"}
                <ArrowRight />
              </Button>
            </div>
            {mode === "create" && (
              <aside className="summary">
                <div className="chip-stack mt-8">
                  <div className="chip-pile" />
                  <div className="chip-pile" />
                  <div className="chip-pile" />
                </div>
                <h2>YOUR GAME NIGHT, UPGRADED.</h2>
                <div className="summary-row">
                  <span>
                    <Users size={14} className="inline mr-2" />
                    Seats at the table
                  </span>
                  <strong>{settings.maxPlayers}</strong>
                </div>
                <div className="summary-row">
                  <span>
                    <Coins size={14} className="inline mr-2" />
                    Chips per player
                  </span>
                  <strong>{rupees(settings.startingBalance)}</strong>
                </div>
                <div className="summary-row">
                  <span>Opening boot</span>
                  <strong>{rupees(settings.boot)}</strong>
                </div>
                <div className="notice mt-8">
                  <ShieldCheck size={20} className="text-gold mb-2" />
                  No money changes hands here. These are virtual chips for your physical-card game.
                  The cards stay with you.
                </div>
              </aside>
            )}
          </form>
        </div>
      </main>
    </Shell>
  );
}

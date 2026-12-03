import { useEffect, useState, type ReactNode } from "react";
import { Button } from "@/components/ui/button";
import { Settings, Download, ShieldCheck, ArrowUpRight } from "lucide-react";
import { rupees } from "@/game/shared";
export function Shell({
  children,
  footer = true,
  arenaName,
}: {
  children: ReactNode;
  footer?: boolean;
  arenaName?: string | undefined;
}) {
  const brandTitle = arenaName?.trim() ? arenaName.trim().toUpperCase() : "PATTI HOUSE";
  const brandSub = arenaName?.trim() ? "TEEN PATTI ARENA" : "3 PATTI ARENA";
  const [online, setOnline] = useState(true);
  useEffect(() => {
    const sync = () => setOnline(navigator.onLine);
    sync();
    window.addEventListener("online", sync);
    window.addEventListener("offline", sync);
    const theme = localStorage.getItem("arena-theme") ?? "red";
    document.documentElement.dataset["theme"] = theme;
    return () => {
      window.removeEventListener("online", sync);
      window.removeEventListener("offline", sync);
    };
  }, []);
  return (
    <>
      <div className="nav-wrap">
        <header className="container-arena nav">
          <a className="brand" href="/">
            <span className="brand-mark">♠</span>
            <span className="brand-copy">
              <span className="brand-title">{brandTitle}</span>
              <small>{brandSub}</small>
            </span>
          </a>
          <nav className="nav-links">
            <a className="desktop-link" href="/#how-to-play">
              How to play
            </a>
            <a className="nav-pill" href="/rules">
              Rules
            </a>
            <Button variant="outline" size="icon" asChild>
              <a href="/settings" aria-label="Settings" title="Settings">
                <Settings />
              </a>
            </Button>
            <Button variant="outline" className="desktop-link" asChild>
              <a href="/install">
                <Download /> Install app
              </a>
            </Button>
          </nav>
        </header>
      </div>
      {!online && (
        <div className="offline-banner">
          You’re offline.{" "}
          <a href="/offline-table" className="underline font-semibold">
            Open 1-device Offline Table
          </a>{" "}
          or reconnect for multiplayer.
        </div>
      )}
      {children}
      {footer && (
        <div className="footer-wrap">
          <footer className="container-arena footer">
            <div className="footer-brand">
              <span className="brand">
                <span className="brand-mark brand-mark-sm">♠</span>
                <span>
                  TEEN PATTI<small>ARENA</small>
                </span>
              </span>
              <p className="footer-copy">
                Private table companion for your physical-card Teen Patti game.
              </p>
            </div>
            <nav className="footer-nav" aria-label="Footer navigation">
              <a href="/create-room">Create room</a>
              <a href="/join-room">Join room</a>
              <a href="/offline-table">Offline table</a>
              <a href="/rules">House rules</a>
              <a href="/settings">Settings</a>
              <a href="/install">Install app</a>
            </nav>
            <div className="footer-meta">
              <span className="footer-pill">
                <ShieldCheck size={14} /> Virtual chips only · No real money
              </span>
              <a className="footer-action" href="/create-room">
                Start game night <ArrowUpRight size={13} />
              </a>
            </div>
          </footer>
        </div>
      )}
    </>
  );
}
export function Avatar({ name }: { name: string }) {
  return (
    <span className="avatar">
      {name
        .split(" ")
        .map((s) => s[0])
        .slice(0, 2)
        .join("")
        .toUpperCase()}
    </span>
  );
}
export function Balance({ amount }: { amount: number }) {
  return <strong>{rupees(amount)}</strong>;
}
export function ArenaLoader({
  label = "Loading arena…",
  loop = false,
}: {
  label?: string;
  loop?: boolean;
}) {
  const [progress, setProgress] = useState(0);
  useEffect(() => {
    const start = performance.now();
    const duration = loop ? 1800 : 620;
    let raf = 0;
    const tick = (now: number) => {
      const elapsed = now - start;
      const raw = loop
        ? Math.min(96, Math.round((elapsed / duration) * 96))
        : Math.min(100, Math.round((elapsed / duration) * 100));
      setProgress(raw);
      if (raw < (loop ? 96 : 100)) {
        raf = requestAnimationFrame(tick);
      }
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [loop]);
  return (
    <div className="arena-loader" role="status" aria-live="polite">
      <div className="loader-stage">
        <span className="loader-orbit" aria-hidden="true" />
        <span className="loader-orbit is-inner" aria-hidden="true" />
        <div className="loader-cards" aria-hidden="true">
          <span className="loader-card is-left">♠</span>
          <span className="loader-card is-center">♥</span>
          <span className="loader-card is-right">♦</span>
        </div>
      </div>
      <div className="loader-progress" aria-label={`Loading ${progress} percent`}>
        <div className="loader-progress-track">
          <span className="loader-progress-fill" style={{ width: `${progress}%` }} />
        </div>
        <span className="loader-progress-num">{progress}%</span>
      </div>
      {label && <p className="loader-label">{label}</p>}
    </div>
  );
}
export const friendly = (message: string) =>
  ({
    ROOM_NOT_FOUND: "That room doesn’t exist. Double-check your six-character code.",
    ROOM_FULL: "This arena is full. Ask the host to open another seat.",
    GAME_ALREADY_STARTED:
      "This game has already started. Join after the host returns to the lobby.",
    NAME_TAKEN: "Someone in this room already has that name. Choose another.",
    INVALID_SESSION: "Your seat is no longer available. Join the room again.",
    NOT_HOST: "Only the host can do that.",
    NOT_YOUR_TURN: "It’s not your turn yet.",
    ILLEGAL_ACTION: "That action isn’t available right now.",
    INSUFFICIENT_BALANCE: "There aren’t enough chips for that action.",
    RATE_LIMITED: "A little too fast. Wait a moment and try again.",
  })[message] ?? message;

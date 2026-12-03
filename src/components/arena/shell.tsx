import { useEffect, useState, type ReactNode } from "react";
import { Button } from "@/components/ui/button";
import { Settings, Download, ShieldCheck, Spade, ArrowUpRight } from "lucide-react";
import { rupees } from "@/game/shared";
export function Shell({ children, footer = true }: { children: ReactNode; footer?: boolean }) {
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
      <header className="container-arena nav">
        <a className="brand" href="/">
          <span className="brand-mark">♠</span>
          <span>
            TEEN PATTI<small>ARENA</small>
          </span>
        </a>
        <nav className="nav-links">
          <a className="desktop-link" href="/#how-to-play">
            How to play
          </a>
          <a href="/rules">Rules</a>
          <Button variant="ghost" size="icon" asChild>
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
      {!online && (
        <div className="offline-banner">
          You’re offline. Multiplayer actions will resume when you reconnect.
        </div>
      )}
      {children}
      {footer && (
        <footer className="container-arena footer">
          <span>
            <Spade size={15} /> YOUR CARDS. YOUR FRIENDS. YOUR ARENA.
          </span>
          <span>
            <ShieldCheck size={14} /> Virtual chips only. No real money. No cards dealt.
          </span>
          <span>
            Made for your next game night <ArrowUpRight size={12} />
          </span>
        </footer>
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

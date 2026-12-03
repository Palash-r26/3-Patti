import { createFileRoute } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { Button } from "@/components/ui/button";
import { Shell } from "@/components/arena/shell";
import {
  Plus,
  ArrowRight,
  Users,
  ShieldCheck,
  Smartphone,
  Spade,
  ScanLine,
  Coins,
  ArrowUpRight,
  BookOpen,
  WifiOff,
  Check,
} from "lucide-react";
import arenaUrl from "@/assets/teen-patti-arena.jpg";
import { pageHead } from "@/game/shared";
export const Route = createFileRoute("/")({
  head: () => {
    const head = pageHead(
      "Teen Patti Arena",
      "Your Cards. Your Friends. Your Arena. A private multiplayer companion for physical-card Teen Patti with virtual chips.",
    );
    return {
      meta: [
        ...head.meta,
        { property: "og:image", content: arenaUrl },
        { name: "twitter:image", content: arenaUrl },
      ],
    };
  },
  component: Index,
});
function Index() {
  const [last, setLast] = useState("");
  useEffect(() => setLast(localStorage.getItem("arena-last-room") ?? ""), []);
  return (
    <Shell>
      <main>
        <section className="hero">
          <img
            className="hero-art"
            src={arenaUrl}
            alt="A red and blue boxing arena with virtual chips and face-down playing cards"
          />
          <div className="container-arena hero-content">
            <h1>
              TEEN PATTI<span>ARENA.</span>
            </h1>
            <p className="tagline">Your Cards. Your Friends. Your Arena.</p>
            <p className="hero-description">
              Bring your own physical deck. Track turns, chips, and the pot together.
            </p>
            <div className="hero-buttons max-w-[420px]">
              <Button className="hero-button" asChild>
                <a href="/create-room">
                  <Plus /> CREATE ROOM <ArrowRight />
                </a>
              </Button>
              <Button variant="outline" className="hero-button" asChild>
                <a href="/join-room">
                  <Users /> JOIN ROOM <ArrowRight />
                </a>
              </Button>
            </div>
            <div className="mt-3">
              <Button variant="outline" className="h-9 rounded-full px-4 text-xs" asChild>
                <a href="/offline-table">
                  <WifiOff size={13} /> OFFLINE CENTER TABLE (1 DEVICE)
                </a>
              </Button>
            </div>
            <div className="hero-note">
              <span>
                <Check size={12} /> NO ACCOUNTS
              </span>
              <span>
                <Check size={12} /> VIRTUAL CHIPS
              </span>
              <span>
                <Check size={12} /> REAL FRIENDS
              </span>
            </div>
            {last && (
              <a className="rejoin-link no-underline text-foreground" href={`/room/${last}`}>
                <span className="status-dot" />
                <span className="text-xs">
                  Return to your arena <strong className="text-gold">{last}</strong>
                </span>
                <ArrowRight size={14} />
              </a>
            )}
          </div>
          <div className="hero-number">PHYSICAL CARDS. DIGITAL ARENA. / EST. 2026</div>
        </section>
        <div className="container-arena strip">
          <div className="strip-item">
            <Users />
            <div>
              <strong>2–8 FRIENDS. ONE ARENA.</strong>
              <small>Same room. Each on their own device.</small>
            </div>
          </div>
          <div className="strip-item">
            <ShieldCheck />
            <div>
              <strong>ALL THE THRILL. NO REAL MONEY.</strong>
              <small>Virtual chips. Friendly stakes.</small>
            </div>
          </div>
          <div className="strip-item">
            <Smartphone />
            <div>
              <strong>YOUR GAME. IN YOUR POCKET.</strong>
              <small>Made for phones. Ready for game night.</small>
            </div>
          </div>
        </div>
        <section className="container-arena section" id="how-to-play">
          <div className="section-heading">
            <div>
              <h2>THE TABLE IS YOURS.</h2>
            </div>
            <Button className="rules-cta-btn" asChild>
              <a href="/rules">
                <BookOpen size={15} />
                <span>Learn the rules</span>
                <ArrowUpRight size={15} />
              </a>
            </Button>
          </div>
          <div className="step-grid">
            {[
              {
                n: "01",
                icon: ScanLine,
                title: "GATHER YOUR CREW.",
                text: "Create a private room. Share the code. Your friends take their seats.",
              },
              {
                n: "02",
                icon: Spade,
                title: "DEAL THE REAL CARDS.",
                text: "Your deck, your table. Keep your hand to yourself, just like it should be.",
              },
              {
                n: "03",
                icon: Coins,
                title: "LET THE ARENA KEEP SCORE.",
                text: "Bets, turns, chips and the pot. Every move stays in sync.",
              },
            ].map((step) => (
              <article className="step" key={step.n}>
                <span className="step-num">{step.n}</span>
                <step.icon size={27} />
                <h3>{step.title}</h3>
                <p>{step.text}</p>
              </article>
            ))}
          </div>
        </section>
      </main>
    </Shell>
  );
}

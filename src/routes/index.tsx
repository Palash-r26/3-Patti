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
  Check,
} from "lucide-react";
import arena from "@/assets/arena.asset.json";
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
        { property: "og:image", content: arena.url },
        { name: "twitter:image", content: arena.url },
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
            src={arena.url}
            alt="A red and blue boxing arena with virtual chips and face-down playing cards"
          />
          <div className="container-arena hero-content">
            <div className="eyebrow">GAME NIGHT HAS A NEW HOME</div>
            <h1>
              TEEN PATTI<span>ARENA.</span>
            </h1>
            <p className="tagline">Your Cards. Your Friends. Your Arena.</p>
            <p className="hero-description">
              The companion for your physical-card game.
              <br />
              Bring the deck. We’ll keep track of the action.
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
              <div className="eyebrow mb-3">LESS SETUP. MORE PLAY.</div>
              <h2>THE TABLE IS YOURS.</h2>
            </div>
            <Button variant="ghost" asChild>
              <a href="/rules">
                Learn the rules <ArrowUpRight />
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
                text: "Your deck, your table. Keep your hand to yourself — just like it should be.",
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

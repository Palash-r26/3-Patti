import { createFileRoute } from "@tanstack/react-router";
import { ChevronLeft, HelpCircle } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Shell } from "@/components/arena/shell";
import { pageHead } from "@/game/shared";

export const Route = createFileRoute("/rules")({
  head: () =>
    pageHead(
      "Rules & hand rankings",
      "Teen Patti hand rankings, betting examples, and common FAQs for your physical-card game.",
    ),
  component: Rules,
});

const ranks: { name: string; description: string; example: string; cards: string[] }[] = [
  {
    name: "TRAIL / TRIO",
    description: "Three cards of the same rank.",
    example: "e.g. A♠ A♥ A♦ is highest; 2♠ 2♥ 2♦ beats any Sequence.",
    cards: ["A♠", "A♥", "A♦"],
  },
  {
    name: "PURE SEQUENCE",
    description: "Three consecutive cards, same suit.",
    example: "e.g. A♠ K♠ Q♠ (#1), then A♥ 2♥ 3♥ (#2), down to 4♣ 3♣ 2♣.",
    cards: ["A♠", "K♠", "Q♠"],
  },
  {
    name: "SEQUENCE (RUN)",
    description: "Three consecutive cards, mixed suits.",
    example: "e.g. A♠ K♥ Q♦ beats K♠ Q♥ J♦. Note: K-A-2 is NOT a sequence.",
    cards: ["A♠", "K♥", "Q♦"],
  },
  {
    name: "COLOR (FLUSH)",
    description: "Three cards of the same suit, not in run.",
    example: "e.g. A♠ J♠ 8♠ beats K♥ Q♥ 9♥ (highest top card wins).",
    cards: ["A♠", "J♠", "8♠"],
  },
  {
    name: "PAIR",
    description: "Two cards of same rank + one kicker.",
    example: "e.g. K♠ K♥ 9♦ beats Q♠ Q♣ A♦ (pair rank first, then kicker).",
    cards: ["K♠", "K♥", "9♦"],
  },
  {
    name: "HIGH CARD",
    description: "None of the above; compare highest card.",
    example: "e.g. A♠ J♥ 8♦ beats A♣ 10♠ 9♥ on the second card (J > 10).",
    cards: ["A♠", "J♥", "8♦"],
  },
];

const rules: { title: string; text: string; example: string }[] = [
  {
    title: "THE DECK & DEAL",
    text: "Standard 52-card deck (no jokers). Every active player gets 3 physical cards face down. Card values rank A (high), K, Q, J, 10 … down to 2.",
    example: "e.g. In a High Card tie on Ace + Jack, your A♠-J♥-8♦ beats A♣-J♦-6♠.",
  },
  {
    title: "VALID SEQUENCES",
    text: "A-K-Q is the highest sequence, A-2-3 is second highest, followed by K-Q-J down to 4-3-2. K-A-2 never wraps around as a sequence.",
    example: "e.g. A♥-2♠-3♦ beats K♠-Q♥-J♦, whereas K♠-A♥-2♦ is only Ace High Card.",
  },
  {
    title: "BOOT & POT",
    text: "Every eligible player posts the room's boot at round start to seed the pot. Folded players forfeit chips already put into the pot.",
    example: "e.g. ₹10 boot with 5 seated players starts the pot at ₹50 immediately.",
  },
  {
    title: "BLIND & SEEN",
    text: "Players start Blind (if enabled). Tap “I've seen my cards” after looking at your physical hand. Seen status lasts for the rest of the round.",
    example: "e.g. Current stake ₹20 → Blind bets ₹20 or ₹40; Seen must bet ₹40 or ₹80.",
  },
  {
    title: "CHAAL (BETTING)",
    text: "Blind bets 1× or 2× current stake (new stake = bet). Seen bets 2× or 4× current stake (new stake = half of bet). You may add raises up to your balance and table cap.",
    example: "e.g. Stake is ₹50: Seen player pays ₹100 (holds ₹50) or ₹200 (raises stake to ₹100).",
  },
  {
    title: "PACK (FOLD)",
    text: "Fold on your turn to exit the round and protect your remaining balance. If only one active player remains, they win the pot automatically.",
    example: "e.g. 2 players left and Opponent packs → you immediately win the full pot.",
  },
  {
    title: "SIDESHOW",
    text: "When 3+ players are active and both you and the previous active player are Seen, pay 1× Seen bet (2× stake) to compare privately. Target has 30s to accept or decline.",
    example: "e.g. Stake is ₹25 → pay ₹50 for Sideshow. Lower physical hand packs right away.",
  },
  {
    title: "SHOW",
    text: "Available when exactly 2 active players remain. Pay 1× stake (Blind) or 2× stake (Seen) to reveal physical cards and propose the winner.",
    example: "e.g. Down to 2 players at ₹40 stake: Seen pays ₹80 for Show; better hand takes all.",
  },
  {
    title: "TIES & SPLIT POT",
    text: "At final Showdown, if players tie, the Host selects Tie · Split Pot so the pot divides evenly among the tied hands. On a Sideshow tie, the default table rule applies.",
    example: "e.g. ₹150 pot at Showdown tie between 2 players → Host clicks Tie, each gets ₹75.",
  },
  {
    title: "SETTLEMENT & ROTATION",
    text: "The Host announces the winner (or splits a Tie). Balances credit once, first turn begins randomly on round 1, and rotates clockwise in later rounds.",
    example: "e.g. Winner with ₹4,800 wins ₹320 pot → credited once to ₹5,120 for next round.",
  },
  {
    title: "DISCONNECTS & LIMITS",
    text: "Disconnected turns auto-pack after the timer (if enabled). Returning on the same browser restores your seat. Bets can never exceed your wallet balance.",
    example:
      "e.g. Balance ₹120 on ₹100 minimum chaal → you can still play ₹120 or Pack; never over-bet.",
  },
];

const faqs: { q: string; a: string; example?: string }[] = [
  {
    q: "Is K-A-2 a valid sequence?",
    a: "No. Wrap-around runs like K-A-2 (or Q-K-A) are NOT valid sequences in Teen Patti. Only A-K-Q, A-2-3, and K-Q-J down to 4-3-2 count.",
    example: "K♠-A♥-2♦ plays strictly as Ace High Card — even 2♠-2♥-5♦ (Pair) beats it.",
  },
  {
    q: "Which is stronger: A-2-3 or K-Q-J?",
    a: "A-2-3 is stronger. In Teen Patti, A-K-Q is #1 and A-2-3 is #2, beating every other sequence from K-Q-J down to 4-3-2.",
  },
  {
    q: "Can two players call Show if one is Blind and one is Seen?",
    a: "Yes. As soon as only 2 active players remain, either player may call Show on their turn (Blind pays 1× stake; Seen pays 2× stake).",
  },
  {
    q: "What happens if someone declines my Sideshow?",
    a: "The turn advances normally, both players stay active, and your sideshow bet remains in the pot.",
  },
  {
    q: "What happens when someone Packs in a 2-player round?",
    a: "No Show or Host confirmation delay is needed — the last remaining active player is automatically awarded the win.",
  },
  {
    q: "Can I bet more than my current chip balance?",
    a: "No. Both the bet selector (including custom Other amounts) and server rules prevent any bet exceeding your available balance.",
  },
];

function Rules() {
  return (
    <Shell>
      <main className="container-arena page rules-page">
        <div className="rules-head">
          <Button variant="outline" size="icon" className="back-btn" asChild>
            <a href="/" aria-label="Back">
              <ChevronLeft size={18} />
            </a>
          </Button>
          <div>
            <h1 className="page-title m-0">THE HOUSE RULES</h1>
            <p className="rules-sub">
              Physical cards, virtual chips, rankings with examples, and table FAQs.
            </p>
          </div>
        </div>

        <section className="rules-block">
          <div className="rules-block-head">
            <h2>HAND RANKINGS</h2>
            <span>Strongest → Weakest</span>
          </div>
          <div className="rank-grid">
            {ranks.map((r, i) => (
              <article key={r.name} className="rank">
                <div className="rank-top">
                  <div className="mini-title">0{i + 1}</div>
                  <h2>{r.name}</h2>
                </div>
                <div className="cards">
                  {r.cards.map((c, j) => (
                    <div
                      key={j}
                      className={`playing-card ${c.includes("♥") || c.includes("♦") ? "red" : ""}`}
                    >
                      {c.slice(0, -1)}
                      <br />
                      {c.slice(-1)}
                    </div>
                  ))}
                </div>
                <p className="rank-desc">{r.description}</p>
                <div className="rule-example">{r.example}</div>
              </article>
            ))}
          </div>
        </section>

        <section className="rules-block">
          <div className="rules-block-head">
            <h2>TABLE RULES & EXAMPLES</h2>
            <span>How every move works</span>
          </div>
          <div className="rules-list">
            {rules.map((rule) => (
              <article className="rule-row" key={rule.title}>
                <strong>{rule.title}</strong>
                <div className="rule-body">
                  <p>{rule.text}</p>
                  <div className="rule-example">{rule.example}</div>
                </div>
              </article>
            ))}
          </div>
        </section>

        <section className="rules-block" id="faq">
          <div className="rules-block-head">
            <h2 className="flex items-center gap-2">
              <HelpCircle size={20} className="text-[var(--primary)]" /> COMMON FAQs
            </h2>
            <span>Quick table rulings</span>
          </div>
          <div className="faq-grid">
            {faqs.map((faq) => (
              <article className="faq-card" key={faq.q}>
                <h3>{faq.q}</h3>
                <p>{faq.a}</p>
                {faq.example && <div className="rule-example">{faq.example}</div>}
              </article>
            ))}
          </div>
        </section>
      </main>
    </Shell>
  );
}

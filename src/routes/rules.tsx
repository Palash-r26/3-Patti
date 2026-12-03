import { createFileRoute } from "@tanstack/react-router";
import { Shell } from "@/components/arena/shell";
import { pageHead } from "@/game/shared";
export const Route = createFileRoute("/rules")({
  head: () =>
    pageHead(
      "Rules & hand rankings",
      "Teen Patti hand rankings and the rules for blind, seen, chaal, sideshow and show in your physical-card game.",
    ),
  component: Rules,
});
const ranks = [
  ["TRAIL", "Three of a kind", "A♠", "A♥", "A♦"],
  ["PURE SEQUENCE", "Three in a row, same suit", "A♠", "K♠", "Q♠"],
  ["SEQUENCE", "Three in a row, mixed suits", "A♠", "K♥", "Q♦"],
  ["COLOR", "Same suit, not in sequence", "A♠", "J♠", "8♠"],
  ["PAIR", "Two cards of the same rank", "K♠", "K♥", "9♦"],
  ["HIGH CARD", "Highest single card wins", "A♠", "J♥", "8♦"],
];
const rules = [
  [
    "THE DECK",
    "Use a standard 52-card deck without jokers. Each player receives three physical cards. The app never deals, reads or evaluates them. Cards rank A, K, Q, J, 10 through 2.",
  ],
  [
    "SEQUENCES",
    "A-K-Q is strongest; A-2-3 is next, followed by K-Q-J down to 4-3-2. K-A-2 is not a sequence. Agree on any local variation before starting.",
  ],
  [
    "BOOT & POT",
    "Every eligible player pays the room’s boot at round start. All bets enter the pot. Folded players’ contributions stay there. Chips are virtual integer rupees, not real money.",
  ],
  [
    "BLIND & SEEN",
    "You start blind unless the room disables blind play. Tap “I’ve seen my cards” when you look at your physical cards. You cannot become blind again that round.",
  ],
  [
    "CHAAL",
    "Blind players bet 1× or 2× the current stake; the new stake equals that bet. Seen players bet 2× or 4× the stake; the new stake equals half their bet. Bets cannot exceed balance or raise the stake above the room’s cap.",
  ],
  [
    "PACK",
    "On your turn, fold your hand. You keep your remaining balance but forfeit your contribution to the pot. The last active player is automatically proposed as winner.",
  ],
  [
    "SIDESHOW",
    "A seen player may ask the previous active seen player to compare privately. The target can accept or decline within 30 seconds. After acceptance, the requester or host marks the loser. No cards are entered.",
  ],
  [
    "SHOW",
    "With exactly two active players, the current player may pay one chaal: 1× stake when blind or 2× when seen. Compare the physical cards and propose the winner.",
  ],
  [
    "TIES",
    "Requester loses: the sideshow requester packs. Split: a tied sideshow ends without elimination. Host decides: the host chooses who packs. Final-show ties require the table to agree on a single winner; split-pot final settlement is not currently supported.",
  ],
  [
    "SETTLEMENT",
    "An eligible active player proposes a winner. The host confirms and the whole pot is credited once. The host may correct a mistaken winner before the next round.",
  ],
  [
    "NEXT ROUND",
    "Balances carry over, the first seat rotates and the boot is collected again. A player who cannot afford the boot sits out.",
  ],
  [
    "DISCONNECTS",
    "A disconnected player on their turn is packed after the timer when auto-pack is enabled. Returning to the same browser restores their seat. Multiplayer actions require a live connection.",
  ],
];
function Rules() {
  return (
    <Shell>
      <main className="container-arena page">
        <div className="eyebrow">KNOW YOUR HAND. OWN THE TABLE.</div>
        <h1 className="page-title">THE HOUSE RULES</h1>
        <p className="page-subtitle">Physical cards. Honest play. A little friendly rivalry.</p>
        <h2 className="text-3xl mb-5">
          HAND RANKINGS{" "}
          <span className="text-muted-foreground text-sm font-sans">Strongest → weakest</span>
        </h2>
        <div className="rank-grid">
          {ranks.map(([name, description, ...cards], i) => (
            <article key={name} className="rank">
              <div className="mini-title">0{i + 1}</div>
              <h2 className="my-3">{name}</h2>
              <div className="cards">
                {cards.map((c, j) => (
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
              <p className="text-muted-foreground text-xs mt-4">{description}</p>
            </article>
          ))}
        </div>
        <section className="section">
          {rules.map(([title, text]) => (
            <div className="rule-row" key={title}>
              <strong>{title}</strong>
              <p>{text}</p>
            </div>
          ))}
        </section>
      </main>
    </Shell>
  );
}

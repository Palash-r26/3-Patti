# Engine rules

Default settings: 6 seats (2–8), 5000 starting chips, boot 10, max stake 1000, all optional comparisons enabled, requester-loses ties, 60-second turn timer, auto-pack disconnected, random start, minimum 2 ready players.

Integers only. boot <= maxStake; startingBalance >= boot * 10; minPlayers <= maxPlayers.

Every participating player pays boot. currentStake = boot. Blind bet amounts are currentStake and 2 * currentStake; new stake = bet. Seen bet amounts are 2 * currentStake and 4 * currentStake; new stake = bet / 2. The legal set excludes any amount above balance or new stake above maxStake. No arbitrary custom bet amounts are accepted.

Pack leaves contributed chips in pot. One survivor triggers winner review. Show requires two survivors and costs currentStake for blind or 2 * currentStake for seen, capped at the requester's remaining balance (including a zero-cost short show). Sideshow requires a seen requester on their turn and the previous active seat seen, with at least three active seats. A blind neighbour cannot be skipped to reach a seen player. Only one sideshow may be requested per turn; decline preserves the turn and starts a fresh turn timer but does not restore the sideshow allowance. Accepted comparisons fold the reported loser. Requester-loses ties fold the requester. Split sideshow ties eliminate nobody and advance the turn. Host-decides requires a manual loser selection.

An active eligible seat proposes a winner; the host confirms. Entire pot is credited once and pot becomes zero. Correction debits old payout and credits the new eligible winner before the next round. Undo is available only while active and restores the previous state while preserving audit events and increasing sequence and turn fences. The last pending winner cannot leave or be removed before settlement.

Conservation: sum(all balances, including removed seats) + current pot is unchanged except explicit pre-game starting-balance setting changes and joining seats introducing their starting stack. All balances, contributions, pot and their total must be nonnegative safe integers; during betting/review, contributions must sum to the pot. Later rounds carry balances and rotate first seat. Below-boot players sit out; host rejoin requires enough remaining chips and is restricted to the lobby.

Clock expiry is a pure server-only transition persisted through the same locked transaction before a client action. Disconnected current players pack only after both their turn deadline and the 15-second presence grace. Pending sideshow expiry declines; accepted comparison expiry cancels comparison without eliminating anyone and advances the turn. Pause freezes these transitions; resume supplies fresh deadlines. Timeouts clear undo to prevent resurrecting disconnected turns.

## Shared TypeScript foundation

`types.ts` defines the uploaded round, error, event and action contracts. `money.ts`, `turn.ts` and `betting.ts` use ESM-compatible `.js` imports and have no runtime dependencies. `round-state.ts` adapts the existing persisted room format without changing old room data. The live reducer remains `engine.ts`; both its validation and the arena's controls use the same betting checks. `splitPot` supports integer splits with the entire remainder awarded to index zero; live winner settlement remains the existing single-winner workflow, not a new multi-winner interface.

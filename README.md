# Raffle ($RAFL)

HYPE prize raffles for the holders of any coin launched on Montra on **Elysium mainnet** (chain 99901). Anyone (a
team, a community) can start one. Holders enter for free, winners are drawn in a way nobody can steer, and a winner
must still hold the coin when it's drawn.

| Folder | What's in it |
|---|---|
| `contracts/` | Foundry: `Raffle`, `RaffleFeeVault`, tests (incl. a fuzz test and a fork test with $ROOM holders), deploy and verify scripts |
| `web/` | Next.js site: raffles per coin (enter, draw, split, refund, claim), start a raffle, latest raffles, your raffles, creator fee claims, docs |
| `brand/` | Token image, X profile picture and banner |

## How a raffle works

1. **Create.** `create(coin, minHold, winners, duration, commit)` is payable: the prize is what you send, minus the fee.
   - It takes 1 to 10 winners and runs for 1 hour to 30 days.
   - `commit = commitOf(creator, secret)`. The site makes the secret from a wallet signature, so the same wallet can
     always re-create it; nothing needs saving.
2. **Enter.** `enter(id, noise)` is free while the raffle is open, for wallets holding at least `minHold`, and the
   creator can't enter. Each entry mixes `noise` and the previous block hash into the raffle's seed.
3. **Draw.** `draw(id, secret)` works after entries close, within 2 days. Winners are picked from
   `keccak256(secret, seed)`.
   - A picked wallet that no longer holds `minHold` is skipped, and the draw moves on (up to 40 picks).
   - If nobody picked still holds, the prize is split among all entrants.
4. **Claim.** `claimShare(id, wallet)` pays a winner an equal share. Anyone can trigger it, and it always pays that
   wallet.
5. **No draw in time.** `split(id)` (anyone) lets every entrant claim an equal share of the whole prize, so withholding
   a draw never helps the creator. `refundEmpty(id)` returns a prize nobody entered for.

**Why it's fair:** the creator commits before anyone enters and can't see the seed; entrants can't see the secret. A
creator who enters through other wallets could at most win its own prize back. Entrants never pay anything.

- **Fees.** Creating pays `feeBps` (2% at launch, capped at 5%) of the prize. Half goes to the coin's creator
  (claimable) and the rest to the fee vault. The owner can change only the fee and that split.
- **Reading.** `getRaffle(s)`, `rafflesForCoin`, `rafflesBy`, `rafflesEntered`, `winnersOf`, `entrantsPage`,
  `entered`, `claimedShare`; events `RaffleCreated`, `Entered`, `Drawn`, `SplitStarted`, `Refunded`.

## Tests

```bash
cd contracts && npm install && forge test        # 8 tests incl. a fuzz test: payouts never exceed the prize
ELYSIUM_RPC_URL=https://rpc.elysium.kinetiq.xyz forge test --match-contract RaffleFork -vv   # real $ROOM holders
cd ../web && npm install && npm run typecheck && npm run build
```

On the fork, $ROOM's real creator ran an official 2 HYPE, 2-winner raffle for holders of 1M+ $ROOM. Five holders
entered, each of the 2 winners claimed 0.98 HYPE, and the creator earned 0.02 HYPE in fees.

The site was also tested end to end on a fork with $ROOM, using browser wallets:
- a host signed once to start a 3-winner raffle for holders of 0.1% of the supply, then a second raffle;
- two fans entered through the site and one directly; a wallet holding too little saw "Hold more to enter";
- after closing, the host signed again and drew the winners, and a winner claimed 0.3267 HYPE;
- the second raffle was never drawn, so after the window it was split and its only entrant claimed the whole 0.98 HYPE;
- $ROOM's creator was owed 0.02 HYPE;
- no page errors, and no horizontal overflow on a phone.

## Launch runbook

1. **Deploy** from a fresh wallet: `forge script script/Deploy.s.sol --rpc-url https://rpc.elysium.kinetiq.xyz --broadcast --account <keystore>`.
   Optional env: `OWNER`, `TREASURY`, `FEE_BPS`, `CREATOR_SHARE_BPS`.
2. **Verify**: `OWNER=0x… ./script/verify.sh <vault> <raffle>`.
3. **Fill in `web/src/config/site.ts`** (`raffle`, `feeVault`, `deployBlock`) and put the site on Vercel (root `web`).
4. **Before launching $RAFL**: `python3 tools/launch-check.py bots` from the Flip repo; afterwards its `report` command.
5. **After $RAFL launches**: set `addresses.token`. A small official raffle for $RAFL holders, from the launching
   wallet, is a good first example.

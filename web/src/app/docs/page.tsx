import type { Metadata } from "next";
import { Bullets, DocLayout, type DocSection } from "@/components/doc-layout";
import { ELYSIUM, SITE } from "@/config/site";
import { explorerAddress } from "@/lib/chain";

export const metadata: Metadata = { title: `Docs · ${SITE.brand.name}` };

function A({ address }: { address?: string }) {
  if (!address) return <span className="num text-[12px] text-dim">at launch</span>;
  return (
    <a href={explorerAddress(address)} target="_blank" rel="noreferrer" className="num break-all text-[12px] text-sea hover:underline">
      {address} ↗
    </a>
  );
}

export default function Docs() {
  const t = SITE.brand.ticker;
  const sections: DocSection[] = [
    {
      id: "what",
      title: "What Raffle does",
      body: (
        <p>
          Raffle runs HYPE prize raffles for the holders of any coin launched on Montra on Elysium (chain {ELYSIUM.id}). Anyone can start one; holders enter for free, and the
          winners are drawn in a way neither the creator nor the entrants can steer.
        </p>
      ),
    },
    {
      id: "enter",
      title: "Entering",
      body: (
        <Bullets
          items={[
            <>Open the coin, find an open raffle and press Enter. You need to hold at least its minimum; entering costs only gas.</>,
            <>Keep holding: at the draw, a winner who no longer holds the minimum is skipped and the draw moves on.</>,
            <>Winners claim an equal share of the prize from the raffle&apos;s row.</>,
          ]}
        />
      ),
    },
    {
      id: "create",
      title: "Running a raffle",
      body: (
        <Bullets
          items={[
            <>Pick the prize, how many winners share it, how long entries stay open, and the minimum holding. You sign once (free) to create the raffle&apos;s hidden secret.</>,
            <>After entries close, press Draw and sign again with the same wallet: the secret is re-created from your signature, so nothing needs saving.</>,
            <>You have 2 days to draw. After that anyone can split the prize equally among all entrants, so not drawing never helps. A raffle with no entries is refunded.</>,
          ]}
        />
      ),
    },
    {
      id: "fair",
      title: "Why the draw is fair",
      body: (
        <p>
          The creator commits to a secret before anyone enters, and each entry adds fresh randomness to a seed. The winners are picked from both, so the creator can&apos;t see the
          seed in advance and entrants can&apos;t see the secret. Anyone can check a drawn raffle: its secret is published with the draw.
        </p>
      ),
    },
    {
      id: "token",
      title: `Fees and $${t}`,
      body: (
        <p>
          Creating a raffle pays 2% of the prize (capped at 5%). Half goes to the coin&apos;s creator, who can claim it any time; the rest goes to the fee vault, which sends it
          only to the treasury. Entering is free. ${t} is Raffle&apos;s token on Montra.
        </p>
      ),
    },
    {
      id: "contracts",
      title: "Contracts & addresses",
      body: (
        <div className="space-y-2">
          {[
            ["Raffle", SITE.addresses.raffle],
            ["Fee vault", SITE.addresses.feeVault],
            [`$${t} token`, SITE.addresses.token],
          ].map(([k, v]) => (
            <div key={k} className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1 border-b border-line pb-2">
              <span className="text-text">{k}</span>
              <A address={v || undefined} />
            </div>
          ))}
        </div>
      ),
    },
    {
      id: "devs",
      title: "For developers",
      body: (
        <p>
          <span className="num">create(coin, minHold, winners, duration, commit)</span> (payable; <span className="num">commit = commitOf(creator, secret)</span>),{" "}
          <span className="num">enter(id, noise)</span>, <span className="num">draw(id, secret)</span>, <span className="num">split(id)</span>,{" "}
          <span className="num">refundEmpty(id)</span>, <span className="num">claimShare(id, wallet)</span>. Reads: <span className="num">getRaffle(s)</span>,{" "}
          <span className="num">rafflesForCoin</span>, <span className="num">rafflesBy</span>, <span className="num">rafflesEntered</span>, <span className="num">winnersOf</span>,{" "}
          <span className="num">entrantsPage</span>. Events: <span className="num">RaffleCreated</span>, <span className="num">Entered</span>, <span className="num">Drawn</span>.
        </p>
      ),
    },
  ];
  return (
    <DocLayout
      label="Docs"
      title={`How ${SITE.brand.name} works`}
      summary={<p>HYPE prize raffles for any Montra coin&apos;s holders: free to enter, drawn fairly, winners must still hold.</p>}
      sections={sections}
    />
  );
}

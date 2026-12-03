"use client";

import { SITE } from "@/config/site";
import { explorerAddress } from "@/lib/chain";
import { Section } from "./ui";

/** What the contracts guarantee, and every address worth checking. */
export function Contracts() {
  const a = SITE.addresses;
  const rows: [string, string][] = [
    ["Raffle", a.raffle],
    ["Fee vault", a.feeVault],
    ["$" + SITE.brand.ticker + " token", a.token],
  ];
  const rules = [
    "Prizes sit in the Raffle contract from the moment a raffle is created until winners claim them. Entering is free; entrants never pay anything.",
    "The creator commits to a hidden secret before anyone enters, and every entry mixes in fresh randomness, so neither side can aim the draw. The winners come from both, checked by the contract.",
    "A drawn wallet must still hold the raffle's minimum, or the draw moves on to someone else.",
    "If the creator doesn't draw within 2 days of closing, the whole prize is split equally among everyone who entered. A raffle nobody entered is refunded to its creator.",
    "Creating a raffle pays a 2% fee (never more than 5%): half to the coin's creator, the rest to the fee vault. The team can change only the fee and that split.",
  ];
  return (
    <Section id="contracts" index="05" title="Contracts & guarantees">
      <div className="grid gap-5 lg:grid-cols-2">
        <ul className="space-y-2 text-[13.5px] leading-relaxed text-soft">
          {rules.map((r) => (
            <li key={r} className="flex gap-2.5">
              <span className="num text-gold">›</span>
              {r}
            </li>
          ))}
        </ul>
        <div className="divide-y divide-line self-start border border-line">
          {rows.map(([label, addr]) => (
            <div key={label} className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1 px-3.5 py-2.5">
              <span className="text-[13px] text-soft">{label}</span>
              {addr ? (
                <a href={explorerAddress(addr)} target="_blank" rel="noreferrer" className="num break-all text-[11.5px] text-sea hover:underline">
                  {addr} ↗
                </a>
              ) : (
                <span className="num text-[11.5px] text-dim">at launch</span>
              )}
            </div>
          ))}
        </div>
      </div>
    </Section>
  );
}

"use client";

import { useQueryClient } from "@tanstack/react-query";
import Link from "next/link";
import { useState } from "react";
import { formatUnits, parseEther, parseUnits, type Address, type Hex } from "viem";
import { useAccount, useBalance, usePublicClient, useReadContract, useSignMessage, useWriteContract } from "wagmi";
import { ELYSIUM, IS_LIVE, SITE } from "@/config/site";
import { erc20Abi } from "@/lib/abis";
import { lastIds, raffle, useNames, useTickers } from "@/lib/coins";
import { explorerAddress, explorerTx } from "@/lib/chain";
import { amount as fmt, short } from "@/lib/format";
import { confirmed, explain, useNow, useReadyWallet } from "@/lib/hooks";
import { REVEAL_WINDOW, STATE, commitOf, randomNoise, secretFromSignature, secretMessage, span, useRaffles, type RaffleInfo } from "@/lib/raffles";
import { ClaimBox } from "./claim-box";
import { Section } from "./ui";

type Msg = { text: string; tx?: string } | null;
const chip = (on: boolean) => `chip ${on ? "border-gold/60 text-gold" : "text-muted"}`;

function useSend() {
  const qc = useQueryClient();
  const pc = usePublicClient({ chainId: ELYSIUM.id });
  const { ensure } = useReadyWallet();
  const { writeContractAsync } = useWriteContract();
  const { signMessageAsync } = useSignMessage();
  const [busy, setBusy] = useState<string | null>(null);
  const [msg, setMsg] = useState<Msg>(null);
  const run = async (steps: (x: { w: typeof writeContractAsync; sign: typeof signMessageAsync; step: (s: string) => void }) => Promise<`0x${string}`>, done: string) => {
    setMsg(null);
    try {
      setBusy("Preparing…");
      await ensure();
      setBusy("Confirm in your wallet…");
      const hash = await steps({ w: writeContractAsync, sign: signMessageAsync, step: setBusy });
      setBusy("Confirming…");
      await confirmed(pc!, hash);
      setMsg({ text: done, tx: hash });
      await qc.invalidateQueries();
      return true;
    } catch (e) {
      setMsg({ text: explain(e) });
      return false;
    } finally {
      setBusy(null);
    }
  };
  return { busy, msg, run, pc };
}

function Note({ msg }: { msg: Msg }) {
  if (!msg) return null;
  return (
    <p className="num text-[12px] text-soft">
      {msg.text}{" "}
      {msg.tx && (
        <a href={explorerTx(msg.tx)} target="_blank" rel="noreferrer" className="text-sea hover:underline">
          tx ↗
        </a>
      )}
    </p>
  );
}

/** Create a raffle on a coin: prize, winners, how long, and the minimum holding. */
export function CreateRaffle({ coin, symbol, decimals = 18, onDone }: { coin: Address; symbol?: string; decimals?: number; onDone?: () => unknown }) {
  const { address } = useAccount();
  const [prize, setPrize] = useState<string>(SITE.prizes[1]);
  const [winners, setWinners] = useState<number>(SITE.winnerCounts[0]);
  const [dur, setDur] = useState<number>(SITE.durations[1][1]);
  const [min, setMin] = useState("");
  const { busy, msg, run, pc } = useSend();
  const feeBps = (useReadContract({ ...raffle, functionName: "feeBps", query: { enabled: IS_LIVE } }).data as number | undefined) ?? 0;
  const hype = useBalance({ address, chainId: ELYSIUM.id, query: { enabled: !!address, refetchInterval: 10_000 } }).data?.value;
  const supply = useReadContract({ address: coin, abi: erc20Abi, functionName: "totalSupply", chainId: ELYSIUM.id }).data as bigint | undefined;
  let value = 0n;
  let minHold = 0n;
  try {
    value = prize ? parseEther(prize) : 0n;
  } catch {
    value = 0n;
  }
  try {
    minHold = min ? parseUnits(min, decimals) : 0n;
  } catch {
    minHold = 0n;
  }
  const net = value - (value * BigInt(feeBps)) / 10_000n;
  const sym = symbol ? `$${symbol}` : "tokens";
  const create = () =>
    run(async ({ w, sign, step }) => {
      // The secret comes from a signature, so the same wallet can always re-create it to draw.
      const mine = (await pc!.readContract({ ...raffle, functionName: "rafflesBy", args: [address!] })) as readonly bigint[];
      step("Sign to create your raffle's secret (free)…");
      const secret = secretFromSignature(await sign({ message: secretMessage(address!, mine.length) }));
      step("Create the raffle: confirm in your wallet…");
      return w({ ...raffle, functionName: "create", args: [coin, minHold || 1n, winners, BigInt(dur), commitOf(address!, secret)], value });
    }, "Raffle created. Share the coin page so holders can enter; come back after it closes to draw.").then((ok) => ok && onDone?.());
  return (
    <div className="space-y-3">
      <span className="label">Start a raffle for {sym} holders</span>
      <div>
        <div className="flex items-center justify-between">
          <span className="label">Prize (HYPE)</span>
          <span className="num text-[11px] text-muted">{hype != null ? `you hold ${fmt(hype)}` : ""}</span>
        </div>
        <input
          value={prize}
          onChange={(e) => setPrize(e.target.value.replace(/[^0-9.]/g, ""))}
          inputMode="decimal"
          aria-label="prize"
          className="num mt-2 h-11 w-full border border-line bg-panel-2 px-3 text-[15px] outline-none focus:border-gold/60"
        />
        <div className="mt-2 flex flex-wrap gap-1.5">
          {SITE.prizes.map((p) => (
            <button key={p} onClick={() => setPrize(p)} className={chip(prize === p)}>
              {p}
            </button>
          ))}
        </div>
      </div>
      <div className="flex flex-wrap items-center gap-1.5">
        <span className="label w-20">Winners</span>
        {SITE.winnerCounts.map((n) => (
          <button key={n} onClick={() => setWinners(n)} className={chip(winners === n)}>
            {n}
          </button>
        ))}
      </div>
      <div className="flex flex-wrap items-center gap-1.5">
        <span className="label w-20">Open for</span>
        {SITE.durations.map(([l, s]) => (
          <button key={s} onClick={() => setDur(s)} className={chip(dur === s)}>
            {l}
          </button>
        ))}
      </div>
      <div>
        <span className="label">Minimum holding to enter ({sym})</span>
        <input
          value={min}
          onChange={(e) => setMin(e.target.value.replace(/[^0-9.]/g, ""))}
          inputMode="decimal"
          aria-label="minimum"
          placeholder="any balance"
          className="num mt-2 h-10 w-full border border-line bg-panel-2 px-3 text-[14px] outline-none focus:border-gold/60"
        />
        {supply != null && (
          <div className="mt-2 flex flex-wrap gap-1.5">
            {SITE.minShares.map((p) => {
              const v = p ? formatUnits((supply * BigInt(Math.round(p * 100))) / 10_000n, decimals) : "";
              return (
                <button key={p} onClick={() => setMin(v)} className={chip(min === v)}>
                  {p ? `${p}% of supply` : "any"}
                </button>
              );
            })}
          </div>
        )}
      </div>
      <div className="num border border-line bg-panel-2 px-3.5 py-3 text-[12.5px] leading-relaxed">
        <div className="flex justify-between">
          <span className="text-muted">Prize for winners</span>
          <b className="text-gold">{fmt(net)} HYPE</b>
        </div>
        <div className="flex justify-between">
          <span className="text-muted">Each winner gets</span>
          <span className="text-soft">{fmt(net / BigInt(winners))} HYPE</span>
        </div>
        <div className="mt-1 text-[11px] text-dim">
          {feeBps / 100}% fee, half to the coin&apos;s creator. You&apos;ll sign once to make the raffle&apos;s secret and again to draw. Draw within 2 days of closing, or the
          prize is split among all entrants.
        </div>
      </div>
      {hype != null && value > hype && <p className="num text-[11.5px] text-amber">More than you hold.</p>}
      <button onClick={() => void create()} disabled={!IS_LIVE || !!busy || value === 0n || (hype != null && value > hype)} className="btn btn-gold h-12 w-full">
        {busy ?? (!IS_LIVE ? "Opens at launch" : `Start raffle · ${prize || "0"} HYPE`)}
      </button>
      <Note msg={msg} />
    </div>
  );
}

/** One raffle with everything a visitor can do with it right now. */
function RaffleRow({ r, showCoin, decimals = 18 }: { r: RaffleInfo; showCoin: boolean; decimals?: number }) {
  const { address } = useAccount();
  const now = useNow();
  const { busy, msg, run, pc } = useSend();
  const tickers = useTickers(showCoin ? [r.coin] : []);
  const q = { enabled: IS_LIVE && !!address, refetchInterval: 10_000 };
  const entered = useReadContract({ ...raffle, functionName: "entered", args: [r.id, address!], query: q }).data as boolean | undefined;
  const claimed = useReadContract({ ...raffle, functionName: "claimedShare", args: [r.id, address!], query: q }).data as boolean | undefined;
  const held = useReadContract({ address: r.coin, abi: erc20Abi, functionName: "balanceOf", args: [address!], chainId: ELYSIUM.id, query: q }).data as bigint | undefined;
  const winners =
    (useReadContract({ ...raffle, functionName: "winnersOf", args: [r.id], query: { enabled: IS_LIVE && r.state === STATE.Drawn } }).data as readonly Address[] | undefined) ?? [];
  const names = useNames([r.creator, ...winners]);
  const me = address?.toLowerCase();
  const isCreator = me === r.creator.toLowerCase();
  const won = !!me && winners.some((w) => w.toLowerCase() === me);
  const open = r.state === STATE.Open;
  const accepting = open && now < r.endsAt;
  const drawing = open && now >= r.endsAt && now <= r.endsAt + REVEAL_WINDOW && r.entrants > 0;
  const late = open && now > r.endsAt + REVEAL_WINDOW && r.entrants > 0;
  const empty = open && now >= r.endsAt && r.entrants === 0;
  const share = r.state === STATE.Drawn ? r.prize / BigInt(Math.max(1, winners.length)) : r.state === STATE.Split ? r.prize / BigInt(Math.max(1, r.entrants)) : 0n;
  const status = accepting
    ? `Open · closes in ${span(r.endsAt - now)}`
    : drawing
      ? `Closed · drawing (${span(r.endsAt + REVEAL_WINDOW - now)} left)`
      : late
        ? "Not drawn in time · split it"
        : empty
          ? "Closed with no entries"
          : r.state === STATE.Drawn
            ? "Drawn"
            : r.state === STATE.Split
              ? "Split among entrants"
              : r.state === STATE.Refunded
                ? "Refunded"
                : "";

  const draw = () =>
    run(async ({ w, sign, step }) => {
      const mine = (await pc!.readContract({ ...raffle, functionName: "rafflesBy", args: [r.creator] })) as readonly bigint[];
      const n = mine.findIndex((x) => x === r.id);
      step("Sign to unlock your raffle's secret…");
      const secret = secretFromSignature(await sign({ message: secretMessage(r.creator, n) })) as Hex;
      if (commitOf(r.creator, secret) !== r.commit) throw new Error("That signature doesn't match this raffle's secret. Use the wallet that created it.");
      step("Draw: confirm in your wallet…");
      return w({ ...raffle, functionName: "draw", args: [r.id, secret] });
    }, "Drawn! Winners can claim their share now.");

  return (
    <div data-raffle={String(r.id)} className="num space-y-2 py-3 text-[12.5px]">
      <div className="grid gap-2 sm:grid-cols-[1.2fr_1.3fr_1fr_auto] sm:items-center">
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <span className="font-semibold text-gold">Raffle #{String(r.id)}</span>
            {r.official && <span className="chip border-sea/50 text-sea">official</span>}
          </div>
          <div className="text-[11.5px] text-muted">
            {showCoin && (
              <>
                <Link href={`/coin/${r.coin}`} className="text-soft hover:text-sea">
                  {tickers(r.coin) ?? short(r.coin)}
                </Link>
                {" · "}
              </>
            )}
            by {isCreator ? "you" : (names(r.creator) ?? short(r.creator))}
          </div>
        </div>
        <div className="text-soft">
          {fmt(r.prize)} HYPE to {r.winners} winner{r.winners === 1 ? "" : "s"}
          <div className="text-[11.5px] text-muted">hold {r.minHold > 1n ? fmt(r.minHold, decimals) : "any amount"} to enter</div>
        </div>
        <div className="text-[11.5px] text-muted">
          <div className={accepting ? "text-gold" : late || drawing ? "text-amber" : ""}>{status}</div>
          <div>
            {r.entrants} entr{r.entrants === 1 ? "y" : "ies"}
            {entered ? " · you're in" : ""}
          </div>
        </div>
        <div className="flex flex-wrap gap-1.5 sm:justify-end">
          {accepting && !isCreator && !entered && (
            <button
              onClick={() =>
                void run(
                  ({ w }) => w({ ...raffle, functionName: "enter", args: [r.id, randomNoise()] }),
                  "You're in. Keep holding: winners must still hold the minimum at the draw.",
                )
              }
              disabled={!IS_LIVE || !!busy || !address || (held != null && held < r.minHold)}
              className="btn btn-gold h-9 px-3 text-[11px]"
            >
              {busy ?? (held != null && held < r.minHold ? "Hold more to enter" : "Enter free")}
            </button>
          )}
          {drawing && isCreator && (
            <button onClick={() => void draw()} disabled={!!busy} className="btn btn-gold h-9 px-3 text-[11px]">
              {busy ?? "Draw winners"}
            </button>
          )}
          {late && (
            <button
              onClick={() => void run(({ w }) => w({ ...raffle, functionName: "split", args: [r.id] }), "Switched to split: every entrant can claim an equal share.")}
              disabled={!!busy}
              className="btn h-9 px-3 text-[11px]"
            >
              {busy ?? "Split it"}
            </button>
          )}
          {empty && (
            <button
              onClick={() => void run(({ w }) => w({ ...raffle, functionName: "refundEmpty", args: [r.id] }), "Refunded to the creator.")}
              disabled={!!busy}
              className="btn h-9 px-3 text-[11px]"
            >
              {busy ?? "Refund creator"}
            </button>
          )}
          {((r.state === STATE.Drawn && won) || (r.state === STATE.Split && entered)) && !claimed && (
            <button
              onClick={() => void run(({ w }) => w({ ...raffle, functionName: "claimShare", args: [r.id, address!] }), `Claimed ${fmt(share)} HYPE.`)}
              disabled={!!busy}
              className="btn btn-gold h-9 px-3 text-[11px]"
            >
              {busy ?? `Claim ${fmt(share)} HYPE`}
            </button>
          )}
        </div>
      </div>
      {r.state === STATE.Drawn && winners.length > 0 && (
        <div className="text-[11.5px] text-muted">
          Winners ({fmt(share)} HYPE each):{" "}
          {winners.map((w, i) => (
            <span key={w}>
              {i > 0 && ", "}
              <a href={explorerAddress(w)} target="_blank" rel="noreferrer" className={w.toLowerCase() === me ? "text-gold" : "text-soft hover:text-sea"}>
                {w.toLowerCase() === me ? "you" : (names(w) ?? short(w))}
              </a>
            </span>
          ))}
        </div>
      )}
      {drawing && !isCreator && (
        <p className="text-[11.5px] text-muted">Waiting for the creator to draw. If they don&apos;t within the window, the prize is split among everyone who entered.</p>
      )}
      <Note msg={msg} />
    </div>
  );
}

export function RaffleList({ raffles, showCoin = false, decimals, empty }: { raffles: readonly RaffleInfo[]; showCoin?: boolean; decimals?: number; empty: string }) {
  if (!raffles.length) return <p className="text-[13px] text-muted">{empty}</p>;
  return (
    <div className="divide-y divide-line border-y border-line">
      {raffles.map((r) => (
        <RaffleRow key={String(r.id)} r={r} showCoin={showCoin} decimals={decimals} />
      ))}
    </div>
  );
}

/** The newest raffles across every coin. */
export function LatestRaffles({ index }: { index: string }) {
  const count = useReadContract({ ...raffle, functionName: "raffleCount", query: { enabled: IS_LIVE, refetchInterval: 12_000 } }).data as bigint | undefined;
  const { raffles, isLoading } = useRaffles(lastIds(count, SITE.rafflesShown));
  return (
    <Section id="raffles" index={index} title="Latest raffles" right={<span className="num text-[11.5px] text-muted">{String(count ?? 0n)} in all</span>}>
      <RaffleList
        raffles={raffles}
        showCoin
        empty={!IS_LIVE ? "Raffles appear here once Raffle is live." : isLoading ? "Loading…" : "No raffles yet. Open a coin to start the first one."}
      />
    </Section>
  );
}

/** Raffles the connected wallet entered or created, and its creator fee share. */
export function MyRaffles({ index }: { index: string }) {
  const { address } = useAccount();
  const q = { enabled: IS_LIVE && !!address, refetchInterval: 12_000 };
  const entered = (useReadContract({ ...raffle, functionName: "rafflesEntered", args: [address!], query: q }).data as readonly bigint[] | undefined) ?? [];
  const made = (useReadContract({ ...raffle, functionName: "rafflesBy", args: [address!], query: q }).data as readonly bigint[] | undefined) ?? [];
  const ids = [...new Set([...entered, ...made].map(String))].map(BigInt).sort((a, b) => (b > a ? 1 : -1));
  const { raffles } = useRaffles(ids);
  return (
    <Section id="mine" index={index} title="My raffles">
      {!address ? (
        <p className="text-[13px] text-muted">Connect your wallet to see the raffles you entered or started.</p>
      ) : (
        <div className="grid gap-5 lg:grid-cols-[1fr_320px]">
          <RaffleList raffles={raffles} showCoin empty="You haven't entered or started a raffle yet." />
          <div>
            <span className="label">If you launched a coin: your half of raffle fees on it</span>
            <div className="mt-3">
              <ClaimBox creator={address} mine />
            </div>
          </div>
        </div>
      )}
    </Section>
  );
}

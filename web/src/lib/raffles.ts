"use client";

import { encodeAbiParameters, keccak256, toHex, type Address, type Hex } from "viem";
import { useReadContract } from "wagmi";
import { IS_LIVE } from "@/config/site";
import { raffle } from "./coins";

/** Matches the contract's State enum. */
export const STATE = { None: 0, Open: 1, Drawn: 2, Split: 3, Refunded: 4 } as const;
/** How long the creator has to draw once entries close (the contract's REVEAL_WINDOW). */
export const REVEAL_WINDOW = 2 * 86_400;

export type RaffleInfo = {
  id: bigint;
  coin: Address;
  creator: Address;
  state: number;
  official: boolean;
  winners: number;
  entrants: number;
  createdAt: number;
  endsAt: number;
  prize: bigint;
  minHold: bigint;
  commit: Hex;
};

export const toRaffle = (id: bigint, x: unknown): RaffleInfo => {
  const r = x as Record<string, unknown>;
  return {
    id,
    coin: r.coin as Address,
    creator: r.creator as Address,
    state: Number(r.state),
    official: Boolean(r.official),
    winners: Number(r.winners),
    entrants: Number(r.entrants),
    createdAt: Number(r.createdAt),
    endsAt: Number(r.endsAt),
    prize: r.prize as bigint,
    minHold: r.minHold as bigint,
    commit: r.commit as Hex,
  };
};

export function useRaffles(ids: readonly bigint[]) {
  const q = useReadContract({ ...raffle, functionName: "getRaffles", args: [ids as bigint[]], query: { enabled: IS_LIVE && ids.length > 0, refetchInterval: 12_000 } });
  return { raffles: ((q.data as unknown[] | undefined) ?? []).map((x, i) => toRaffle(ids[i], x)), refetch: q.refetch, isLoading: q.isLoading && ids.length > 0 };
}

/**
 * The creator's secret for their raffle no. `n` comes from signing this message: the same wallet signing it again gives
 * the same secret, so it can't be lost with the browser.
 */
export const secretMessage = (creator: Address, n: number) =>
  `Raffle: secret for my raffle no. ${n}\nWallet ${creator.toLowerCase()}\nContract ${raffle.address.toLowerCase()}\n\nSigning this only creates the hidden secret your raffle is drawn with. It doesn't move any funds.`;

export const secretFromSignature = (sig: Hex) => keccak256(sig);

/** Same as the contract's commitOf(creator, secret). */
export const commitOf = (creator: Address, secret: Hex) =>
  keccak256(encodeAbiParameters([{ type: "address" }, { type: "address" }, { type: "bytes32" }], [raffle.address, creator, secret]));

export const randomNoise = (): Hex => toHex(crypto.getRandomValues(new Uint8Array(32)));

/** "3d 4h", "5h 10m", "12m". */
export function span(seconds: number) {
  const s = Math.max(0, seconds);
  if (s >= 86_400) return `${Math.floor(s / 86_400)}d ${Math.floor((s % 86_400) / 3600)}h`;
  if (s >= 3600) return `${Math.floor(s / 3600)}h ${Math.floor((s % 3600) / 60)}m`;
  return `${Math.ceil(s / 60)}m`;
}

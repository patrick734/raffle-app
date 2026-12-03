/**
 * Every setting for the Raffle site lives here. Until Raffle's address is set, the site shows its pre-launch state.
 */

export const SITE = {
  brand: {
    name: "Raffle",
    ticker: "RAFL",
    tagline: "HYPE prize raffles for the holders of any Montra coin on Elysium. Holders enter free; winners are drawn fairly and must still hold to win.",
  },

  /** On-chain addresses on Elysium mainnet (chain 99901). Empty = not deployed yet. */
  addresses: {
    raffle: "0xF34c4ad7F1ceB02250C50098067410964Fa1C152" as `0x${string}` | "",
    feeVault: "0x1967d18bAA0a708E85BC92da11D6B0821F5F98f5" as `0x${string}` | "",
    /** The $RAFL token, once launched on Montra. */
    token: "0xb38b8329e617f2ae0108CeFf77418c54D31420D2" as `0x${string}` | "",
  },
  /** Block Raffle was deployed at. */
  deployBlock: 16207276,

  /** ElyNames on Elysium, for showing names next to wallets. */
  elyNames: {
    resolver: "0xa4E247B5ACE7c8dCD0215018B296e6FBE2AD0B25" as `0x${string}`,
    reverse: "0xCa82F7456C08E7412F5F861D1eBA488428D9f283" as `0x${string}`,
  },

  /** How ipfs:// links (coin metadata and images) are fetched. */
  ipfsGateway: "https://ipfs.io/ipfs/",
  /** Quick picks when creating a raffle. */
  prizes: ["0.5", "1", "5", "10"],
  winnerCounts: [1, 3, 5, 10],
  /** How long entries stay open: [label, seconds]. */
  durations: [
    ["1 day", 86_400],
    ["3 days", 259_200],
    ["7 days", 604_800],
  ] as const,
  /** Quick picks for the minimum holding, as a share of the coin's supply (percent; 0 = any holder with a balance). */
  minShares: [0, 0.01, 0.05, 0.1],
  /** How many of the newest raffles the home page lists. */
  rafflesShown: 40,

  links: {
    /** The site's own address: share cards and links on X point here. NEXT_PUBLIC_SITE_URL overrides it. */
    site: process.env.NEXT_PUBLIC_SITE_URL || "https://raffle.example",
    montraTrade: "https://montramarkets.xyz",
    x: "",
    telegram: "",
  },
} as const;

/** Elysium mainnet (Kinetiq's Hyperliquid L2). */
export const ELYSIUM = {
  id: 99901,
  name: "Elysium",
  rpc: process.env.NEXT_PUBLIC_ELYSIUM_RPC_URL || "https://rpc.elysium.kinetiq.xyz",
  explorer: "https://elysium.kinetiq.xyz/explorer",
  multicall3: "0xcA11bde05977b3631167028862bE2a173976CA11" as `0x${string}`,
} as const;

/** Live once Raffle's address is set. */
export const IS_LIVE = Boolean(SITE.addresses.raffle);

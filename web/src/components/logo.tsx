import { SITE } from "@/config/site";

/** The Raffle mark: a ticket (pink) with a star (blue). Drawn on a 64 grid. */
export const TICKET = "M8 18h48v10a5 5 0 0 0 0 10v10H8V38a5 5 0 0 0 0-10z";
export const STAR = "M32 22l3 6.2 6.8 1-4.9 4.8 1.2 6.8-6.1-3.2-6.1 3.2 1.2-6.8-4.9-4.8 6.8-1z";

export function LogoMark({ size = 32, glow = false }: { size?: number; glow?: boolean }) {
  return (
    <svg width={size} height={size} viewBox="0 0 64 64" fill="none" aria-hidden="true" style={glow ? { filter: "drop-shadow(0 0 10px rgba(244,114,182,0.45))" } : undefined}>
      <path d={TICKET} fill="#F472B6" />
      <path d={STAR} fill="#0A0D10" />
      <path d={STAR} fill="#60A5FA" transform="translate(32 33) scale(.8) translate(-32 -33)" />
    </svg>
  );
}

/** The brand name as a logo, in pink. */
export function Wordmark({ className = "" }: { className?: string }) {
  return <span className={`font-semibold tracking-tight text-gold ${className}`}>{SITE.brand.name}</span>;
}

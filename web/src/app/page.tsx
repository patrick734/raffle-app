import { Contracts } from "@/components/contracts";
import { Footer } from "@/components/footer";
import { Header } from "@/components/header";
import { Lookup } from "@/components/lookup";
import { LatestRaffles, MyRaffles } from "@/components/raffle-boxes";

export default function Home() {
  return (
    <div id="top">
      <Header />
      <main className="mx-auto max-w-[1240px] space-y-4 px-4 pb-16 sm:px-6">
        <div className="py-8 sm:py-12">
          <span className="label !text-sea">Holder raffles on Elysium mainnet</span>
          <h1 className="mt-3 max-w-[900px] text-[32px] font-semibold leading-[1.08] tracking-tight sm:text-[48px]">
            Hold the coin. <span className="text-gold">Win the prize.</span>
          </h1>
          <p className="mt-4 max-w-[720px] text-[15px] leading-relaxed text-soft">
            Teams and communities run HYPE prize raffles for the holders of any coin launched on Montra. Entering is free if you hold the minimum, the draw can&apos;t be steered by
            anyone, and winners must still hold when it&apos;s drawn.
          </p>
        </div>
        <Lookup />
        <LatestRaffles index="02" />
        <MyRaffles index="03" />
        <Contracts />
      </main>
      <Footer />
    </div>
  );
}

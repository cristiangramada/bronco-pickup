import { Suspense, type ReactNode } from "react";
import { Eyebrow } from "@/components/ui/badge";
import { ViewerAuthSync } from "./account-area";
import { BrandLink } from "./brand";

/** Split-screen account layout from the UI reference (hero left, form card right). */
export function AuthShell({ children }: { children: ReactNode }) {
  return (
    <div className="grid min-h-screen bg-surface md:grid-cols-[minmax(320px,1.08fr)_minmax(320px,.92fr)]">
      <div className="relative flex min-h-[270px] flex-col justify-between overflow-hidden bg-[linear-gradient(145deg,#0a4f40_0%,#0d6d54_55%,#198667_100%)] p-7 text-white md:p-[clamp(34px,6vw,80px)]">
        <span className="absolute -top-[180px] -right-[250px] size-[520px] rounded-full border-[90px] border-white/5" aria-hidden />
        <span className="absolute -right-[130px] -bottom-[230px] size-[420px] rounded-full bg-gold opacity-15" aria-hidden />
        <BrandLink className="relative z-10 text-white" />
        <div className="relative z-10 my-5 max-w-[690px] md:my-20">
          <Eyebrow tone="light">For CPP students</Eyebrow>
          <p className="mt-3.5 mb-6 text-[clamp(2.4rem,7vw,6.2rem)] leading-[.93] font-extrabold tracking-[-0.065em]">
            Your next game is closer than you think.
          </p>
          <p className="max-w-[590px] text-[clamp(1rem,1.5vw,1.25rem)] leading-relaxed text-white/85">
            Find pickup games on campus, host your own, and see who is playing.
          </p>
        </div>
        <p className="relative z-10 hidden text-sm font-extrabold tracking-[.07em] text-white/85 uppercase md:block">
          Create · Discover · Join · Play
        </p>
      </div>
      <main id="main-content" tabIndex={-1} className="grid place-items-center bg-[#fbfcfb] px-[22px] pt-9 pb-16 focus:outline-none md:p-[clamp(28px,6vw,72px)]">
        <div className="w-full max-w-[470px]">{children}</div>
      </main>
      <Suspense fallback={null}>
        <ViewerAuthSync />
      </Suspense>
    </div>
  );
}

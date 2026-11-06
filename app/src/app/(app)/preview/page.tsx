import type { Metadata } from "next";
import { GameCard } from "@/components/games/game-card";
import { PageHeader } from "@/components/layout/page-header";
import { Notice } from "@/components/ui/feedback";
import { ComponentGallery } from "@/features/preview/component-gallery";
import { SAMPLE_GAMES } from "@/features/preview/sample-games";

export const metadata: Metadata = { title: "Design preview (sample data)", robots: { index: false } };

export default function PreviewPage() {
  return (
    <>
      <PageHeader eyebrow="Design preview" title="Component preview" description="Reusable building blocks for Bronco Pickup screens." />
      <Notice tone="warning" title="Sample data — not real games" live={false}>
        <p>
          Everything on this page is example content for reviewing the visual design. These games do not exist, cannot be joined, and are not
          saved anywhere.
        </p>
      </Notice>
      <section aria-labelledby="sample-cards" className="mt-8">
        <h2 id="sample-cards" className="mb-4 text-2xl font-bold tracking-tight">
          Sample game cards
        </h2>
        <div className="grid grid-cols-1 gap-[18px] sm:grid-cols-2 xl:grid-cols-3">
          {SAMPLE_GAMES.map((g) => (
            <GameCard key={g.id} game={g} href="#sample-cards" />
          ))}
        </div>
      </section>
      <section aria-labelledby="gallery" className="mt-10">
        <h2 id="gallery" className="mb-4 text-2xl font-bold tracking-tight">
          Components
        </h2>
        <ComponentGallery />
      </section>
    </>
  );
}

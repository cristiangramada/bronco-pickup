import { ButtonLink } from "@/components/ui/button";
import { BrandLink } from "@/components/layout/brand";

export default function NotFound() {
  return (
    <main id="main-content" tabIndex={-1} className="grid min-h-screen place-items-center px-6 py-16 text-center focus:outline-none">
      <div className="max-w-md">
        <BrandLink className="justify-center" />
        <h1 className="mt-8 text-4xl font-extrabold tracking-tight">Page not found</h1>
        <p className="mt-3 text-muted">That page does not exist, or the game is no longer available.</p>
        <ButtonLink href="/games" className="mt-6">
          Discover games
        </ButtonLink>
      </div>
    </main>
  );
}

import type { Metadata, Viewport } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: { default: "Bronco Pickup", template: "%s · Bronco Pickup" },
  description: "Find, host and join pickup games with Cal Poly Pomona students.",
};

export const viewport: Viewport = {
  themeColor: "#0c4d3f",
  width: "device-width",
  initialScale: 1,
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="en">
      <body className="antialiased">
        <a
          href="#main-content"
          className="fixed top-3 left-3 z-[100] -translate-y-24 rounded-full bg-gold px-4 py-2.5 font-bold text-gold-ink shadow-lift transition focus:translate-y-0"
        >
          Skip to main content
        </a>
        {children}
      </body>
    </html>
  );
}

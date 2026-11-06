import { describe, expect, it } from "vitest";
import { blend, contrastRatio } from "./contrast";

// Must match src/app/globals.css @theme tokens.
const t = {
  ink: "#17352f",
  muted: "#5b6b66",
  canvas: "#f4f7f3",
  surface: "#ffffff",
  brand: "#0d644f",
  brandHover: "#178366",
  sidebar: "#0c4d3f",
  mint: "#dff2e9",
  gold: "#ffb81c",
  goldSoft: "#fff2cb",
  goldInk: "#332300",
  goldDeep: "#6b4800",
  rust: "#a54b25",
  danger: "#ad2e2e",
  dangerSoft: "#fbeaea",
};

// [label, foreground, background] text pairs used by components. AA normal text = 4.5:1.
const pairs: Array<[string, string, string]> = [
  ["body text on canvas", t.ink, t.canvas],
  ["muted text on surface", t.muted, t.surface],
  ["muted text on canvas", t.muted, t.canvas],
  ["white on brand button", t.surface, t.brand],
  ["white on brand hover", t.surface, t.brandHover],
  ["gold button text", t.goldInk, t.gold],
  ["brand text on mint badge", t.brand, t.mint],
  ["gold badge text", t.goldDeep, t.goldSoft],
  ["rust eyebrow on surface", t.rust, t.surface],
  ["rust eyebrow on canvas", t.rust, t.canvas],
  ["danger text on surface", t.danger, t.surface],
  ["danger text on danger-soft", t.danger, t.dangerSoft],
  ["sidebar nav text (80% white)", blend(t.surface, 0.8, t.sidebar), t.sidebar],
  ["sidebar label (70% white)", blend(t.surface, 0.7, t.sidebar), t.sidebar],
  ["brand link on surface", t.brand, t.surface],
];

describe("design token contrast (WCAG 2.1 AA)", () => {
  it.each(pairs)("%s meets 4.5:1", (_label, fg, bg) => {
    expect(contrastRatio(fg, bg)).toBeGreaterThanOrEqual(4.5);
  });

  it("computes known reference ratio for black on white", () => {
    expect(contrastRatio("#000", "#fff")).toBeCloseTo(21, 0);
  });
});

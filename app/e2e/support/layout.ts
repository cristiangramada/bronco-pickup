import AxeBuilder from "@axe-core/playwright";
import type { Page } from "@playwright/test";

/* Stage 9 screen checks shared by the release and screenshot specs. */

/** Serious and critical axe findings for WCAG 2.0/2.1 A and AA (including colour contrast). */
export async function axeSerious(page: Page): Promise<string[]> {
  const { violations } = await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa"]).analyze();
  return violations
    .filter((v) => v.impact === "serious" || v.impact === "critical")
    .map((v) => `${v.id}: ${v.nodes.map((n) => n.target.join(" ")).join(", ")}`);
}

/**
 * Layout problems on the current screen, as readable strings (an empty list passes):
 * horizontal page scroll; a visible control outside the viewport horizontally; a control whose own
 * text is clipped; two visible controls overlapping (within the same layer: page content may scroll
 * under a fixed or sticky bar, but controls inside one bar, or both in the page, must not overlap);
 * an image without alt; a form control without a label.
 */
export async function layoutProblems(page: Page): Promise<string[]> {
  return page.evaluate(() => {
    const problems: string[] = [];
    const doc = document.documentElement;
    if (doc.scrollWidth > doc.clientWidth) problems.push(`horizontal scroll: ${doc.scrollWidth} > ${doc.clientWidth}`);

    const describe = (el: Element) => {
      const text = (el.getAttribute("aria-label") || (el as HTMLElement).innerText || el.getAttribute("name") || el.tagName).trim().replace(/\s+/g, " ");
      return `${el.tagName.toLowerCase()} "${text.slice(0, 50)}"`;
    };
    const visible = (el: Element) => {
      const r = el.getBoundingClientRect();
      const s = getComputedStyle(el);
      return r.width > 0 && r.height > 0 && s.visibility !== "hidden" && s.display !== "none" && !el.closest("[aria-hidden='true'], [inert]");
    };
    // The nearest fixed or sticky bar holding the element (null: normal page flow). Page content
    // scrolls under these bars by design, so only controls inside the same layer are compared.
    const layer = (el: Element) => {
      for (let n: Element | null = el; n; n = n.parentElement) {
        const position = getComputedStyle(n).position;
        if (position === "fixed" || position === "sticky") return n;
      }
      return null;
    };

    const controls = [...document.querySelectorAll("a[href], button, input, select, textarea, summary, [role='button'], [tabindex]:not([tabindex='-1'])")].filter(
      (el) => visible(el) && !(el as HTMLInputElement).type?.match(/^hidden$/),
    );
    for (const el of controls) {
      const r = el.getBoundingClientRect();
      if (r.left < -1 || r.right > doc.clientWidth + 1) problems.push(`off-screen ${describe(el)}: ${Math.round(r.left)}..${Math.round(r.right)}`);
      const h = el as HTMLElement;
      if ((el.tagName === "A" || el.tagName === "BUTTON") && h.scrollWidth > h.clientWidth + 1 && getComputedStyle(h).overflowX !== "visible") {
        problems.push(`clipped text in ${describe(el)}`);
      }
    }

    // Native radio/checkbox inputs may sit under their own styled label; compare top-level controls only.
    const boxes = controls
      .filter((el) => !(el instanceof HTMLInputElement && ["radio", "checkbox"].includes(el.type)))
      .map((el) => ({ el, r: el.getBoundingClientRect(), layer: layer(el) }));
    for (let i = 0; i < boxes.length; i++) {
      for (let j = i + 1; j < boxes.length; j++) {
        const a = boxes[i];
        const b = boxes[j];
        if (a.layer !== b.layer) continue;
        if (a.el.contains(b.el) || b.el.contains(a.el)) continue;
        if (a.el.closest("label")?.contains(b.el) || b.el.closest("label")?.contains(a.el)) continue;
        const w = Math.min(a.r.right, b.r.right) - Math.max(a.r.left, b.r.left);
        const hgt = Math.min(a.r.bottom, b.r.bottom) - Math.max(a.r.top, b.r.top);
        if (w > 1 && hgt > 1) problems.push(`overlap ${describe(a.el)} × ${describe(b.el)}`);
      }
    }

    for (const img of document.querySelectorAll("img")) {
      if (!img.hasAttribute("alt")) problems.push(`img without alt: ${img.getAttribute("src")}`);
    }
    for (const el of document.querySelectorAll("input:not([type='hidden']), select, textarea")) {
      const c = el as HTMLInputElement;
      const named = c.labels?.length || c.getAttribute("aria-label") || c.getAttribute("aria-labelledby");
      if (!named) problems.push(`unlabelled ${describe(el)}`);
    }
    return problems;
  });
}

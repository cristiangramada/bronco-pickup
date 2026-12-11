// Print HTML files to PDF with the Chromium that Playwright installs for the app's browser tests.
// Usage: node scripts/final-package/print-pdf.mjs <app folder> <jobs.json>
// jobs.json: [{ "html": "<absolute path>", "pdf": "<absolute path>", "title": "footer title" }]
import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
import path from "node:path";
import { pathToFileURL } from "node:url";

const [appDir, jobsFile] = process.argv.slice(2);
if (!appDir || !jobsFile) {
  console.error("usage: node print-pdf.mjs <app folder> <jobs.json>");
  process.exit(2);
}
const { chromium } = createRequire(path.join(path.resolve(appDir), "package.json"))("playwright");
const jobs = JSON.parse(readFileSync(jobsFile, "utf8"));

const browser = await chromium.launch();
try {
  const page = await browser.newPage();
  for (const job of jobs) {
    await page.goto(pathToFileURL(job.html).href, { waitUntil: "networkidle" });
    const footer =
      `<div style="font-family:Segoe UI,Arial,sans-serif;font-size:8px;color:#555;width:100%;padding:0 0.6in;` +
      `display:flex;justify-content:space-between"><span>Bronco Pickup · ${job.title}</span>` +
      `<span>page <span class="pageNumber"></span> of <span class="totalPages"></span></span></div>`;
    await page.pdf({
      path: job.pdf,
      format: "Letter",
      printBackground: true,
      preferCSSPageSize: true,
      displayHeaderFooter: true,
      headerTemplate: "<div></div>",
      footerTemplate: footer,
      margin: { top: "0.6in", bottom: "0.7in", left: "0.6in", right: "0.6in" },
    });
    console.log("pdf", path.basename(job.pdf));
  }
} finally {
  await browser.close();
}

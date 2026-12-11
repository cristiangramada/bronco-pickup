"""Build the CS 4800.02 final-project package (git-ignored output, default deliverables/final/).

Run from the repository root, after `npm ci` in app/ (it prints PDFs with Playwright's Chromium):

    python scripts/final-package/build.py [--out DIR] [--node-app DIR] [--secrets-from FILE]

--node-app      an app/ folder that has node_modules (default: app/ of this checkout)
--secrets-from  an .env file whose secret values must not appear anywhere in the package
                (default: app/.env.local); the values are never printed

It writes one folder per deliverable with PDFs made from docs/*.md, copies the original exercise
documents next to them, builds the curated source ZIP, a single ZIP of everything, and README.md.
Needs Python 3.10+ with mistune 3 (`pip install mistune`).
"""

import argparse
import datetime as dt
import json
import re
import shutil
import subprocess
import sys
import zipfile
from html import escape
from pathlib import Path

import mistune

ROOT = Path(__file__).resolve().parents[2]
HOSTED = "https://broncopickup.me"
TEAM = "Jennifer Garcia, Garrison Gibson, Cristian Gramada"
COURSE = "CS 4800.02 Software Engineering · Fall 2026 · Cal Poly Pomona"

# (folder, pdf file, title, deliverable number, markdown sources in order)
PDFS = [
    ("1-project-charter", "BroncoPickup-Project-Charter.pdf", "Project Charter", 1, ["docs/project-charter.md"]),
    ("2-requirements-specification", "BroncoPickup-Requirements-Specification.pdf", "Requirements Specification", 2,
     ["docs/software-requirements-specification.md", "docs/use-case-specification.md", "docs/domain-model.md"]),
    ("2-requirements-specification", "Original-Ex3-Functional-Requirements.pdf", "Functional and Non-Functional Requirements (Exercise 3)", 2,
     ["functional-requirements.md"]),
    ("3-design-specification", "BroncoPickup-Technical-Design-Specification.pdf", "Technical Design Specification", 3,
     ["docs/technical-design-specification.md"]),
    ("4-test-specification", "BroncoPickup-Test-Plan-and-Results.pdf", "Test Plan and Results", 4, ["docs/test-plan-and-results.md"]),
    ("4-test-specification", "BroncoPickup-Acceptance-Report.pdf", "Acceptance Report (all measured results)", 4, ["docs/acceptance-report.md"]),
    ("6-build-and-deployment", "BroncoPickup-Build-and-Deployment-Guide.pdf", "Build and Deployment Guide", 6, ["docs/build-and-deployment.md"]),
    ("6-build-and-deployment", "BroncoPickup-Deployment-Runbook.pdf", "Deployment Runbook", 6, ["docs/deployment-runbook.md"]),
    ("7-release-notes", "BroncoPickup-Release-Notes.pdf", "Release Notes", 7, ["docs/release-notes.md"]),
]

# Read-only originals from the in-class exercises, copied unchanged: (folder, source, name in the package)
ORIGINALS = [
    ("1-project-charter", "Bronco_Pickup_Business_Plan.pdf", "Original-Ex1-Business-Plan.pdf"),
    ("1-project-charter", "Bronco_Pickup_Project_and_Sprint_Backlogs.pdf", "Original-Ex2-Project-and-Sprint-Backlogs.pdf"),
    ("2-requirements-specification", "bronco-pickup-high-level-uml-diagrams.pdf", "Original-Ex4-UML-Use-Case-and-Activity-Diagrams.pdf"),
    ("3-design-specification", "bronco-pickup-software-architecture-specification.docx", "Original-Ex5-Software-Architecture-Specification.docx"),
    ("3-design-specification", "bronco-pickup-software-architecture.svg", "Original-Ex5-Software-Architecture-Diagram.svg"),
    ("4-test-specification", "Bronco_Pickup_Test_Case_Specification.docx", "Original-Ex8-Test-Case-Specification.docx"),
]

# Reader-facing docs that go into the source ZIP (handoffs, plans and team-process files stay out).
ZIP_DOCS = [
    "project-charter.md", "software-requirements-specification.md", "use-case-specification.md", "domain-model.md",
    "technical-design-specification.md", "data-and-api-contracts.md", "decision-log.md", "test-plan-and-results.md",
    "requirements-traceability.md", "acceptance-report.md", "implemented-vs-pending.md", "build-and-deployment.md",
    "deployment-runbook.md", "release-notes.md",
]
PROJECT_MATERIALS = [
    "Bronco_Pickup_Business_Plan.pdf", "Bronco_Pickup_Project_and_Sprint_Backlogs.pdf", "functional-requirements.md",
    "bronco-pickup-high-level-uml-diagrams.pdf", "bronco-pickup-software-architecture-specification.docx",
    "bronco-pickup-software-architecture.svg", "BroncoPickup-UI.html", "Bronco_Pickup_Test_Case_Specification.docx",
    "Cristian-bronco-pickup-prototype.html",
]
FORBIDDEN = re.compile(r"(^|/)(node_modules|\.next|test-results|playwright-report|coverage|\.git|deliverables)(/|$)|\.tsbuildinfo$")
AGENT_FILES = {"AGENTS.md", "CLAUDE.md", "GEMINI.md"}

CSS = """
@page { size: Letter; }
@page wide { size: 11in 8.5in; margin: 0.5in; }
body { font-family: 'Segoe UI', Arial, Helvetica, sans-serif; font-size: 10.5pt; color: #1f2937; line-height: 1.45; }
h1 { font-size: 20pt; color: #1e4d36; border-bottom: 2px solid #1e4d36; padding-bottom: 4px; margin-top: 0; }
h1.part { break-before: page; }
h2 { font-size: 14pt; color: #1e4d36; margin-top: 18pt; break-after: avoid; }
h3 { font-size: 12pt; margin-top: 14pt; break-after: avoid; }
table { border-collapse: collapse; width: 100%; font-size: 9pt; margin: 6pt 0 10pt; }
th, td { border: 1px solid #cbd5e1; padding: 4px 6px; vertical-align: top; text-align: left; }
th { background: #eef2f0; }
tr { break-inside: avoid; }
code { font-family: Consolas, 'Courier New', monospace; font-size: 8.8pt; background: #f3f4f6; padding: 0 2px; border-radius: 2px; overflow-wrap: anywhere; }
pre { background: #f3f4f6; padding: 8px; font-size: 8.5pt; white-space: pre-wrap; break-inside: avoid; }
pre code { background: none; }
blockquote { border-left: 4px solid #c9a227; background: #fffbe6; margin: 8pt 0; padding: 4pt 10pt; }
a { color: #1e4d36; }
figure.diagram { page: wide; break-before: page; break-after: page; margin: 0; text-align: center; }
figure.diagram img { max-width: 100%; max-height: 7.1in; }
figcaption { font-size: 9pt; color: #4b5563; margin-top: 4pt; }
.cover { height: 8.6in; display: flex; flex-direction: column; justify-content: center; break-after: page; }
.kicker { font-size: 11pt; color: #4b5563; letter-spacing: 0.02em; }
.cover h1 { font-size: 40pt; border: 0; margin: 10pt 0 4pt; }
.cover .sub { font-size: 22pt; color: #1f2937; margin-bottom: 28pt; }
.cover .meta { font-size: 11pt; line-height: 1.7; border-top: 1px solid #cbd5e1; padding-top: 12pt; }
.cover .parts { margin-top: 18pt; font-size: 10.5pt; }
"""


def git(*args):
    return subprocess.run(["git", *args], cwd=ROOT, capture_output=True, text=True, check=True).stdout


def source_state():
    commit = git("rev-parse", "--short", "HEAD").strip()
    dirty = bool(git("status", "--porcelain", "--untracked-files=normal").strip())
    return commit, dirty


MD = mistune.create_markdown(plugins=["table", "strikethrough"])


def md_to_html(path, first_part=True):
    body = MD(path.read_text(encoding="utf-8"))

    def img(m):
        src = m.group(1)
        if src.startswith(("http:", "https:", "file:", "data:")):
            return m.group(0)
        return f'<img src="{(path.parent / src).resolve().as_uri()}"'

    body = re.sub(r'<img src="([^"]+)"', img, body)
    body = re.sub(r'<p><img src="([^"]+)" alt="([^"]*)"\s*/?></p>',
                  r'<figure class="diagram"><img src="\1" alt="\2"/><figcaption>\2</figcaption></figure>', body)
    # Links to repository files don't work inside a PDF: keep their text, drop the link.
    body = re.sub(r'<a href="(?!https?:|mailto:|#)[^"]*">(.*?)</a>', r"\1", body)
    if not first_part:
        body = body.replace("<h1>", '<h1 class="part">', 1)
    return body


def cover(title, number, commit, dirty, parts):
    built = dt.date.today().isoformat()
    state = f"main at {commit}" + (" plus the final-package changes (not yet committed)" if dirty else "")
    plist = ""
    if len(parts) > 1:
        plist = '<div class="parts"><b>Contents</b><ol>' + "".join(f"<li>{escape(p)}</li>" for p in parts) + "</ol></div>"
    return f"""<section class="cover">
<div class="kicker">{escape(COURSE)}</div>
<h1>Bronco Pickup</h1>
<div class="sub">{escape(title)}</div>
<div class="meta">Final-project deliverable {number} of 7<br>Team: {escape(TEAM)}<br>
Hosted app: {HOSTED}<br>Built {built} from {escape(state)}</div>{plist}</section>"""


def first_heading(path):
    for line in path.read_text(encoding="utf-8").splitlines():
        if line.startswith("# "):
            return line[2:].replace("Bronco Pickup — ", "").replace("Bronco Pickup ", "").strip()
    return path.stem


def prepare_pdfs(out, commit, dirty):
    """Write one HTML file per PDF and a jobs.json for print-pdf.mjs into <out>/.build."""
    tmp = out / ".build"
    tmp.mkdir(parents=True, exist_ok=True)
    jobs = []
    for folder, name, title, number, sources in PDFS:
        paths = [ROOT / s for s in sources]
        parts = [first_heading(p) for p in paths]
        body = "".join(md_to_html(p, i == 0) for i, p in enumerate(paths))
        doc = (f'<!DOCTYPE html><html lang="en"><head><meta charset="utf-8"><title>{escape(title)}</title>'
               f"<style>{CSS}</style></head><body>{cover(title, number, commit, dirty, parts)}{body}</body></html>")
        html_file = tmp / (Path(name).stem + ".html")
        html_file.write_text(doc, encoding="utf-8")
        (out / folder).mkdir(parents=True, exist_ok=True)
        jobs.append({"html": str(html_file), "pdf": str(out / folder / name), "title": title})
    jobs_file = tmp / "jobs.json"
    jobs_file.write_text(json.dumps(jobs), encoding="utf-8")
    return jobs_file


def zip_readme(commit, dirty):
    readme = (ROOT / "README.md").read_text(encoding="utf-8")
    start = readme.index("## What you need")
    end = readme.index("## Repository layout")
    setup = readme[start:end].rstrip() + "\n"
    state = f"`main` at `{commit}`" + (" plus the final-package documents" if dirty else "")
    return f"""# Bronco Pickup — source code (final project)

A responsive web app for Cal Poly Pomona students to create, find and join pickup games on campus, talk with the other players in a game room, and see their upcoming games. CS 4800.02 Software Engineering, Fall 2026. Team: {TEAM}.

- **Live app:** {HOSTED}
- **This ZIP:** built {dt.date.today().isoformat()} from {state} of the team's private GitHub repository.
- Start with [`docs/release-notes.md`](docs/release-notes.md), then [`docs/build-and-deployment.md`](docs/build-and-deployment.md).

## What's in this ZIP

| Folder or file | Contents |
|---|---|
| `app/` | **The application:** Next.js pages and components (`src/`), database migrations and configuration (`supabase/`), tests (`src/**/*.test.ts*`, `tests/db/`, `e2e/`), scripts (seed, load test, uptime check), `package.json`, `package-lock.json`, `.env.example` (empty values) |
| `.github/workflows/ci.yml` | The CI pipeline: lint, typecheck, unit tests, build; database and browser tests on a fresh Supabase stack |
| `docs/` | Final-project documents (charter, requirements, domain model, technical design with `diagrams/`, test plan and results, build and deployment, release notes) and the supporting records (contracts, decision log, traceability, acceptance report, runbook) |
| `project-materials/` | The team's in-class exercise documents, unchanged: business plan, backlogs, functional requirements, UML diagrams, architecture specification and diagram, GUI reference (`BroncoPickup-UI.html`), test case specification, Assignment 1 prototype |
| `ai-prompts/` | The phased implementation prompts (in-class Exercise 7) the app was built from |
| `scripts/final-package/` | The scripts that draw `docs/diagrams/` and build the submission package |

No `node_modules`, build output, test results, Git history, agent instruction files or secrets. The repository also holds team-process files (stage handoffs, the implementation plan, the roadmap and checklist, contribution rules); some documents here mention them, for example `docs/phase-handoffs/stage-13.md`. They are not in this ZIP. `implementation-prompts/` in those documents is `ai-prompts/` here, and the root originals are in `project-materials/`.

{setup}"""


def collect_zip_entries():
    files = [f for f in git("ls-files", "-co", "--exclude-standard").splitlines() if f]
    entries = {}
    for f in files:
        src = ROOT / f
        if not src.is_file() or FORBIDDEN.search(f):
            continue
        name = f.rsplit("/", 1)[-1]
        if name in AGENT_FILES:
            continue
        if f.startswith("app/"):
            if name.startswith(".env") and name != ".env.example":
                continue
            entries[f] = src
        elif f == ".github/workflows/ci.yml":
            entries[f] = src
        elif f.startswith("docs/diagrams/") or (f.startswith("docs/") and f.count("/") == 1 and name in ZIP_DOCS):
            entries[f] = src
        elif f.startswith("implementation-prompts/"):
            entries["ai-prompts/" + f.split("/", 1)[1]] = src
        elif f.startswith("scripts/final-package/"):
            entries[f] = src
        elif f in PROJECT_MATERIALS:
            entries["project-materials/" + f] = src
    return entries


def build_source_zip(out, commit, dirty):
    entries = collect_zip_entries()
    target = out / "BroncoPickup-Final-source.zip"
    with zipfile.ZipFile(target, "w", zipfile.ZIP_DEFLATED) as z:
        z.writestr("bronco-pickup/README.md", zip_readme(commit, dirty))
        for arc, src in sorted(entries.items()):
            z.write(src, "bronco-pickup/" + arc)
    return target, len(entries) + 1


def secret_values(env_file):
    values = {}
    if env_file and env_file.is_file():
        for line in env_file.read_text(encoding="utf-8").splitlines():
            m = re.match(r"\s*([A-Z0-9_]+)\s*=\s*(.*)\s*$", line)
            if m and re.search(r"SECRET|PASSWORD|SERVICE_ROLE|JWT", m.group(1)) and len(m.group(2).strip("\"'")) >= 8:
                values[m.group(1)] = m.group(2).strip("\"'")
    return values


PATTERNS = {
    "sb_secret_ key": re.compile(rb"sb_secret_[A-Za-z0-9_\-]{10,}"),
    "signed JWT": re.compile(rb"eyJ[A-Za-z0-9_\-]{10,}\.eyJ[A-Za-z0-9_\-]{10,}\.[A-Za-z0-9_\-]{10,}"),
    "private key": re.compile(rb"-----BEGIN [A-Z ]*PRIVATE KEY-----"),
    "Resend API key": re.compile(rb"\bre_[A-Za-z0-9]{8,}_[A-Za-z0-9]{8,}"),
}


def scan(out, source_zip, env_file):
    """Check the ZIP for forbidden paths and every text file in the package for secrets."""
    problems = []
    with zipfile.ZipFile(source_zip) as z:
        names = z.namelist()
        for n in names:
            rel = n.split("/", 1)[1]
            if FORBIDDEN.search(rel) or rel.rsplit("/", 1)[-1] in AGENT_FILES or (
                rel.rsplit("/", 1)[-1].startswith(".env") and not rel.endswith(".env.example")):
                problems.append(f"forbidden path in ZIP: {n}")
        env_example = z.read("bronco-pickup/app/.env.example").decode("utf-8")
        for line in env_example.splitlines():
            m = re.match(r"\s*([A-Z0-9_]+)\s*=\s*(\S+)", line)
            if m and re.search(r"SECRET|PASSWORD|KEY", m.group(1)):
                problems.append(f".env.example has a value for {m.group(1)}")
        blobs = [(n, z.read(n)) for n in names]
    for f in out.rglob("*"):
        if f.is_file() and f.suffix in {".md", ".svg", ".html"}:
            blobs.append((str(f.relative_to(out)), f.read_bytes()))
    secrets = secret_values(env_file)
    hits = 0
    for name, data in blobs:
        for key, value in secrets.items():
            if value.encode() in data:
                problems.append(f"the value of {key} appears in {name}")
        for label, pattern in PATTERNS.items():
            if pattern.search(data):
                hits += 1
                problems.append(f"{label} pattern in {name} (check it)")
    return names, secrets, problems


def package_readme(out, commit, dirty, zip_count):
    def size(p):
        b = p.stat().st_size
        return f"{b / 1048576:.1f} MB" if b >= 1048576 else f"{max(1, round(b / 1024))} KB"

    def row(folder, name, what):
        p = out / folder / name if folder else out / name
        return f"| `{(folder + '/') if folder else ''}{name}` | {what} | {size(p)} |"

    state = f"`main` at `{commit}`" + (" plus the final-package documents (not yet committed; rebuild after the merge)" if dirty else "")
    lines = [
        "# Bronco Pickup — final-project package (CS 4800.02, Fall 2026)",
        "",
        f"Built {dt.date.today().isoformat()} from {state}, by `scripts/final-package/build.mjs`. Team: {TEAM}.",
        "",
        f"**Hosted app: {HOSTED}** (Vercel + Supabase free plans; the same app as the source ZIP).",
        "",
        "**Not submitted yet:** a team member uploads it to Canvas. Upload `BroncoPickup-Final-Package.zip` (everything below in one file), or the files one by one if Canvas asks for each deliverable separately.",
        "",
        "## Deliverables",
        "",
        "| # | Course deliverable | File(s) |",
        "|---|---|---|",
        "| 1 | Project Charter (PM) | `1-project-charter/BroncoPickup-Project-Charter.pdf`; supporting originals: business plan (Ex 1), project and sprint backlogs (Ex 2) |",
        "| 2 | Functional / Requirement Spec (BA): use cases, activity diagrams, domain model / ER diagram | `2-requirements-specification/BroncoPickup-Requirements-Specification.pdf` (SRS, use cases, domain model and ER diagram); `Original-Ex4-UML-Use-Case-and-Activity-Diagrams.pdf` (use-case and activity diagrams); `Original-Ex3-Functional-Requirements.pdf` |",
        "| 3 | Technical / Design Spec (DEV): deployment, architecture, components, class/type relationships, sequence diagrams | `3-design-specification/BroncoPickup-Technical-Design-Specification.pdf`; originals from Ex 5 (architecture specification and diagram, written before the build) |",
        "| 4 | Test Case Spec (QA): strategy, plan, traceability matrix, test cases, results summary | `4-test-specification/BroncoPickup-Test-Plan-and-Results.pdf`; `Original-Ex8-Test-Case-Specification.docx` (TC-01–TC-16 in full); `BroncoPickup-Acceptance-Report.pdf` (all measured results) |",
        f"| 5 | Project source code | `BroncoPickup-Final-source.zip` ({zip_count} files under `bronco-pickup/`); hosted app {HOSTED} |",
        "| 6 | Build and deployment instructions | `6-build-and-deployment/BroncoPickup-Build-and-Deployment-Guide.pdf`; `BroncoPickup-Deployment-Runbook.pdf` (every hosted setting) |",
        "| 7 | Release notes | `7-release-notes/BroncoPickup-Release-Notes.pdf` |",
        "",
        "In-class Exercise 9 (agentic AI feature) isn't included: it isn't on the deliverables list, and the app has no AI feature (NFR-11).",
        "",
        "## All files",
        "",
        "| File | What it is | Size |",
        "|---|---|---|",
    ]
    for folder, name, title, number, _ in PDFS:
        lines.append(row(folder, name, title))
    for folder, _, name in ORIGINALS:
        lines.append(row(folder, name, "original exercise document, unchanged"))
    lines.append(row("", "BroncoPickup-Final-source.zip", "curated source code (see its README.md)"))
    lines += [
        "",
        "## How this project was made",
        "",
        "The in-class exercise documents (business plan, backlogs, requirements, UML, architecture, GUI, implementation prompts, test case specification) were produced with AI assistants (ChatGPT, Gemini or Claude), as the exercises asked. The team built the app with AI coding agents, one stage at a time, from the phased prompts in `ai-prompts/`. Every change went through a pull request reviewed by a teammate, with the CI checks passing, and every result in these documents was measured.",
        "",
        "## Rebuild",
        "",
        "From the repository root, with `npm ci` done in `app/` and Python's `mistune` installed: `python scripts/final-package/diagrams.py` (diagrams), then `node scripts/final-package/build.mjs` (writes `deliverables/final/`). The build stops if the source ZIP contains a forbidden path or any secret value from `app/.env.local`.",
        "",
    ]
    (out / "README.md").write_text("\n".join(lines), encoding="utf-8")


def prepare(out):
    if out.exists():
        if not (out / "README.md").exists() and any(p.is_file() for p in out.rglob("*") if ".build" not in p.parts):
            sys.exit(f"{out} exists and doesn't look like a package folder; not touching it")
        shutil.rmtree(out)
    out.mkdir(parents=True)
    commit, dirty = source_state()
    jobs = prepare_pdfs(out, commit, dirty)
    for folder, src, name in ORIGINALS:
        (out / folder).mkdir(parents=True, exist_ok=True)
        shutil.copy2(ROOT / src, out / folder / name)
    build_source_zip(out, commit, dirty)
    print(f"prepared {out}; PDF jobs: {jobs}")
    return jobs


def finish(out, env_file):
    missing = [f"{folder}/{name}" for folder, name, *_ in PDFS if not (out / folder / name).is_file()]
    if missing:
        sys.exit("missing PDFs (run print-pdf.mjs first): " + ", ".join(missing))
    shutil.rmtree(out / ".build", ignore_errors=True)
    commit, dirty = source_state()
    source_zip = out / "BroncoPickup-Final-source.zip"
    with zipfile.ZipFile(source_zip) as z:
        count = len(z.namelist())
    package_readme(out, commit, dirty, count)
    names, secrets, problems = scan(out, source_zip, env_file)
    print(f"source ZIP: {count} files; secret values checked: {len(secrets)} ({', '.join(sorted(secrets)) or 'none found'})")
    if problems:
        print("PROBLEMS:\n  " + "\n  ".join(problems))
        sys.exit(1)
    everything = out / "BroncoPickup-Final-Package.zip"
    with zipfile.ZipFile(everything, "w", zipfile.ZIP_DEFLATED) as z:
        for f in sorted(out.rglob("*")):
            if f.is_file() and f != everything:
                z.write(f, "BroncoPickup-Final-Package/" + f.relative_to(out).as_posix())
    print(f"package: {out} ({commit}{', with uncommitted changes' if dirty else ''})")


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("stage", nargs="?", choices=["all", "prepare", "finish"], default="all")
    ap.add_argument("--out", type=Path, default=ROOT / "deliverables" / "final")
    ap.add_argument("--node-app", type=Path, default=ROOT / "app")
    ap.add_argument("--secrets-from", type=Path, default=ROOT / "app" / ".env.local")
    args = ap.parse_args()
    out = args.out.resolve()
    if args.stage in ("all", "prepare"):
        jobs = prepare(out)
        if args.stage == "all":
            subprocess.run(["node", str(ROOT / "scripts/final-package/print-pdf.mjs"), str(args.node_app), str(jobs)], check=True)
    if args.stage in ("all", "finish"):
        finish(out, args.secrets_from)


if __name__ == "__main__":
    main()

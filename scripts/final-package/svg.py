"""Tiny SVG drawing helpers for the final-package diagrams (no third-party packages).

Text widths are estimated (about 0.56 x font size per character for a sans-serif face), so the
diagram code leaves generous room around labels.
"""

from html import escape

FONT = "'Segoe UI', Arial, Helvetica, sans-serif"
INK = "#1f2937"
MUTED = "#4b5563"
LINE = "#374151"
GREEN = "#1e4d36"  # header colour (white text on it has a contrast ratio above 9:1)
FILLS = {
    "white": "#ffffff",
    "browser": "#eef4fb",
    "vercel": "#f3f4f6",
    "supabase": "#eaf6ef",
    "external": "#fdf5e9",
    "dev": "#f5f0fa",
    "note": "#fffbe6",
    "domain": "#eef4fb",
}


def text_width(text, size=13):
    return len(text) * size * 0.56


class Svg:
    def __init__(self, width, height, title):
        self.w, self.h, self.title = width, height, title
        self.parts = []

    # -- primitives -----------------------------------------------------------------------------
    def rect(self, x, y, w, h, fill="#ffffff", stroke=LINE, rx=6, dash=None, sw=1.2):
        d = f' stroke-dasharray="{dash}"' if dash else ""
        self.parts.append(
            f'<rect x="{x:.1f}" y="{y:.1f}" width="{w:.1f}" height="{h:.1f}" rx="{rx}" '
            f'fill="{fill}" stroke="{stroke}" stroke-width="{sw}"{d}/>'
        )

    def text(self, x, y, s, size=13, anchor="start", weight="normal", fill=INK, italic=False, mono=False):
        style = ' font-style="italic"' if italic else ""
        family = "Consolas, 'Courier New', monospace" if mono else FONT
        self.parts.append(
            f'<text x="{x:.1f}" y="{y:.1f}" font-family="{family}" font-size="{size}" '
            f'text-anchor="{anchor}" font-weight="{weight}" fill="{fill}"{style}>{escape(s)}</text>'
        )

    def lines(self, x, y, items, size=12, gap=16, anchor="start", fill=INK, mono=False):
        for i, s in enumerate(items):
            self.text(x, y + i * gap, s, size=size, anchor=anchor, fill=fill, mono=mono)

    def line(self, pts, dash=None, head="arrow", tail=None, stroke=LINE, sw=1.3):
        d = f' stroke-dasharray="{dash}"' if dash else ""
        me = f' marker-end="url(#{head})"' if head else ""
        ms = f' marker-start="url(#{tail})"' if tail else ""
        p = " ".join(f"{x:.1f},{y:.1f}" for x, y in pts)
        self.parts.append(f'<polyline points="{p}" fill="none" stroke="{stroke}" stroke-width="{sw}"{d}{me}{ms}/>')

    def label(self, x, y, s, size=11.5, anchor="middle", fill=MUTED, bg=True):
        """A small label with a white background so it stays readable over lines."""
        rows = s.split("\n")
        if bg:
            w = max(text_width(r, size) for r in rows) + 8
            h = len(rows) * (size + 3) + 4
            x0 = x - w / 2 if anchor == "middle" else (x - 4 if anchor == "start" else x - w + 4)
            self.parts.append(
                f'<rect x="{x0:.1f}" y="{y - size - 1:.1f}" width="{w:.1f}" height="{h:.1f}" fill="#ffffff" opacity="0.92"/>'
            )
        for i, r in enumerate(rows):
            self.text(x, y + i * (size + 3), r, size=size, anchor=anchor, fill=fill)

    # -- composite shapes -----------------------------------------------------------------------
    def node(self, x, y, w, h, title, items=(), fill="#ffffff", header=True, size=12, mono_items=False, stereo=None):
        """A box with a dark title bar (or a bold title) and lines of text under it."""
        self.rect(x, y, w, h, fill=fill)
        top = y
        if stereo:
            self.text(x + w / 2, y + 15, stereo, size=11, anchor="middle", fill=MUTED, italic=True)
            top += 14
        if header:
            self.parts.append(
                f'<path d="M{x:.1f},{top + 26:.1f} V{top + 6:.1f} Q{x:.1f},{top:.1f} {x + 6:.1f},{top:.1f} '
                f'H{x + w - 6:.1f} Q{x + w:.1f},{top:.1f} {x + w:.1f},{top + 6:.1f} V{top + 26:.1f} Z" fill="{GREEN}"/>'
                if not stereo
                else f'<rect x="{x + 1:.1f}" y="{top + 2:.1f}" width="{w - 2:.1f}" height="24" fill="{GREEN}"/>'
            )
            self.text(x + w / 2, top + 18, title, size=13, anchor="middle", weight="bold", fill="#ffffff")
            body = top + 44
        else:
            self.text(x + w / 2, top + 19, title, size=13, anchor="middle", weight="bold")
            body = top + 38
        self.lines(x + 10, body, list(items), size=size, mono=mono_items)

    def entity(self, x, y, w, name, attrs, note=None):
        """An ER entity: name bar and one attribute per row; returns the box height."""
        h = 30 + len(attrs) * 17 + 8
        self.rect(x, y, w, h, fill="#ffffff")
        self.parts.append(
            f'<path d="M{x:.1f},{y + 26:.1f} V{y + 6:.1f} Q{x:.1f},{y:.1f} {x + 6:.1f},{y:.1f} '
            f'H{x + w - 6:.1f} Q{x + w:.1f},{y:.1f} {x + w:.1f},{y + 6:.1f} V{y + 26:.1f} Z" fill="{GREEN}"/>'
        )
        self.text(x + w / 2, y + 18, name, size=13, anchor="middle", weight="bold", fill="#ffffff")
        for i, (key, col, typ) in enumerate(attrs):
            yy = y + 44 + i * 17
            if key:
                self.text(x + 8, yy, key, size=10.5, weight="bold", fill=GREEN)
            self.text(x + 46, yy, col, size=12, mono=True)
            self.text(x + w - 8, yy, typ, size=11, anchor="end", fill=MUTED)
        if note:
            self.text(x + w / 2, y + h + 14, note, size=11, anchor="middle", fill=MUTED, italic=True)
        return h

    def render(self):
        defs = f"""<defs>
  <marker id="arrow" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="8" markerHeight="8" orient="auto-start-reverse"><path d="M0,0 L10,5 L0,10 z" fill="{LINE}"/></marker>
  <marker id="open" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="9" markerHeight="9" orient="auto-start-reverse"><path d="M0,0 L10,5 L0,10" fill="none" stroke="{LINE}" stroke-width="1.3"/></marker>
  <marker id="triangle" viewBox="0 0 12 12" refX="11" refY="6" markerWidth="12" markerHeight="12" orient="auto-start-reverse"><path d="M0,0 L11,6 L0,12 z" fill="#ffffff" stroke="{LINE}" stroke-width="1.2"/></marker>
  <marker id="diamond" viewBox="0 0 14 10" refX="1" refY="5" markerWidth="14" markerHeight="10" orient="auto-start-reverse"><path d="M1,5 L7,1 L13,5 L7,9 z" fill="{LINE}"/></marker>
</defs>"""
        head = (
            f'<svg xmlns="http://www.w3.org/2000/svg" width="{self.w}" height="{self.h}" '
            f'viewBox="0 0 {self.w} {self.h}" role="img" aria-label="{escape(self.title)}">'
        )
        bg = f'<rect width="{self.w}" height="{self.h}" fill="#ffffff"/>'
        title = (
            f'<title>{escape(self.title)}</title>'
            f'<text x="20" y="30" font-family="{FONT}" font-size="18" font-weight="bold" fill="{INK}">{escape(self.title)}</text>'
        )
        return "\n".join([head, defs, bg, title, *self.parts, "</svg>"]) + "\n"


# -- sequence diagrams --------------------------------------------------------------------------


def sequence(title, participants, events, width=1180, subtitle=None):
    """participants: [(key, 'Title', 'second line')]; events: tuples (see the kinds below).

    ('msg', a, b, label)            synchronous call, solid line, filled head
    ('reply', a, b, label)          return, dashed line, open head
    ('self', a, label)              a call to itself
    ('note', a, b, 'text\\nmore')    note spanning a..b (b may equal a)
    ('frame', 'loop'|'alt'|..., 'guard', a, b) ... ('else', 'guard') ... ('end',)
    ('gap', pixels)
    """
    n = len(participants)
    margin = 110
    xs = {p[0]: margin + i * (width - 2 * margin) / (n - 1) for i, p in enumerate(participants)}
    s = Svg(width, 100, title)  # height fixed below
    top = 52 if not subtitle else 70
    if subtitle:
        s.text(20, 52, subtitle, size=12.5, fill=MUTED)
    y = top + 70
    frames, drawn = [], []
    for ev in events:
        kind = ev[0]
        if kind in ("msg", "reply"):
            _, a, b, label = ev
            rows = label.split("\n")
            y += 14 * len(rows) + 6
            x1, x2 = xs[a], xs[b]
            pad = 4 if x2 > x1 else -4
            drawn.append(("arrow", x1 + pad, x2 - pad, y, kind, rows))
            y += 14
        elif kind == "self":
            _, a, label = ev
            rows = label.split("\n")
            y += 10
            drawn.append(("self", xs[a], y, rows))
            y += max(34, 15 * len(rows) + 10) + 6
        elif kind == "note":
            _, a, b, label = ev
            rows = label.split("\n")
            y += 10
            h = 15 * len(rows) + 10
            drawn.append(("note", xs[a], xs[b], y, h, rows))
            y += h + 6
        elif kind == "frame":
            _, fk, guard, a, b = ev
            y += 12
            frames.append({"kind": fk, "guard": guard, "x1": xs[a] - 95, "x2": xs[b] + 95, "y": y, "else": []})
            y += 26
        elif kind == "else":
            y += 8
            frames[-1]["else"].append((y, ev[1]))
            y += 22
        elif kind == "end":
            y += 10
            f = frames.pop()
            f["y2"] = y
            drawn.insert(0, ("frame", f))
            y += 4
        elif kind == "gap":
            y += ev[1]
    bottom = y + 30
    s.h = bottom + 20
    # frames first (behind everything), then lifelines, then arrows and notes
    for d in [d for d in drawn if d[0] == "frame"]:
        f = d[1]
        s.rect(f["x1"], f["y"], f["x2"] - f["x1"], f["y2"] - f["y"], fill="none", stroke="#6b7280", rx=2, sw=1)
        tag = f["kind"]
        tw = text_width(tag, 12) + 14
        s.parts.append(
            f'<path d="M{f["x1"]:.1f},{f["y"]:.1f} h{tw:.1f} v12 l-8,8 h{-(tw - 8):.1f} z" fill="#f3f4f6" stroke="#6b7280"/>'
        )
        s.text(f["x1"] + 6, f["y"] + 15, tag, size=12, weight="bold")
        s.text(f["x1"] + tw + 8, f["y"] + 15, f"[{f['guard']}]", size=12, fill=MUTED)
        for ey, guard in f["else"]:
            s.line([(f["x1"], ey), (f["x2"], ey)], dash="6 4", head=None, stroke="#6b7280", sw=1)
            s.text(f["x1"] + 8, ey + 15, f"[{guard}]", size=12, fill=MUTED)
    for key, *names in participants:
        x = xs[key]
        w = max(text_width(nm, 13) for nm in names) + 28
        w = max(w, 150)
        s.line([(x, top + 46), (x, bottom)], dash="5 5", head=None, stroke="#9ca3af", sw=1.1)
        s.rect(x - w / 2, top, w, 46, fill=FILLS["browser"] if "browser" in " ".join(names).lower() else FILLS["white"])
        s.text(x, top + 19, names[0], size=13, anchor="middle", weight="bold")
        if len(names) > 1:
            s.text(x, top + 36, names[1], size=11.5, anchor="middle", fill=MUTED)
    for d in drawn:
        if d[0] == "arrow":
            _, x1, x2, yy, kind, rows = d
            s.line([(x1, yy), (x2, yy)], dash="6 4" if kind == "reply" else None, head="open" if kind == "reply" else "arrow")
            cx = (x1 + x2) / 2
            for i, r in enumerate(rows):
                s.label(cx, yy - 6 - (len(rows) - 1 - i) * 14, r, size=11.5, fill=INK, bg=True)
        elif d[0] == "self":
            _, x, yy, rows = d
            h = max(26, 15 * len(rows))
            room = max(text_width(r, 11.5) for r in rows) + 50
            sgn = 1 if x + room < width - 10 else -1  # loop to the left on the rightmost lifeline
            s.line([(x + 3 * sgn, yy), (x + 34 * sgn, yy), (x + 34 * sgn, yy + h), (x + 5 * sgn, yy + h)])
            for i, r in enumerate(rows):
                s.label(x + 42 * sgn, yy + 11 + i * 15, r, size=11.5, anchor="start" if sgn > 0 else "end", fill=INK, bg=True)
        elif d[0] == "note":
            _, xa, xb, yy, h, rows = d
            left, right = min(xa, xb) - 90, max(xa, xb) + 90
            w = max(right - left, max(text_width(r, 11.5) for r in rows) + 20)
            cx = min(max((xa + xb) / 2, 10 + w / 2), width - 10 - w / 2)
            s.rect(cx - w / 2, yy, w, h, fill=FILLS["note"], stroke="#b59f3b", rx=3, sw=1)
            for i, r in enumerate(rows):
                s.text(cx, yy + 16 + i * 15, r, size=11.5, anchor="middle")
    return s

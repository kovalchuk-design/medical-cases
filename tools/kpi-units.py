#!/usr/bin/env python3
"""Big numbers: units and leading signs a step smaller than the digits (owner, Dec 16 2026).

In every big figure (computed font-size >= MIN_PX, outside product screens) the unit after a
number (%, min, h, d, s, days, "h a day" ...) is wrapped in <span class="u"> (.75em, same
baseline) and a leading sign (<, >, ≤, ≥, ≈, ~) in <span class="u-pre"> (.58em, raised to the
middle of the digits). Product screens (ancestors with a vr-* class, .sc-host, .dc-imp) are the
app's own UI and are left as they are.

Idempotent. Usage:
  python3 -I tools/kpi-units.py [--dry] cases/<slug>/index.html [cases/<slug>/demo/index.html ...]
"""
import html
import re
import sys

from bs4 import BeautifulSoup, NavigableString

MIN_PX = 40
STYLE_ID = "kpi-units"
CSS = (f'<style id="{STYLE_ID}">'
       '.u{font-size:.75em}'
       '.u-pre{font-size:.58em;vertical-align:.16em;margin-right:.14em}'
       '.u-pre.u-sp{margin-right:0}'
       '</style>')

UNIT = r"(?:%|min|ms|hrs?|hours?|h|days?|d|weeks?|wks?|s)(?:\s+a\s+(?:day|week|month|year))?"
# unit right after a digit (optional space), not followed by a letter/digit
UNIT_RE = re.compile(r"(?<=\d)(\s?)(" + UNIT + r")(?![A-Za-z0-9])")
PRE_RE = re.compile(r"^(\s*)([<>≤≥≈~])(\s*)(?=[\d$])")
SCREEN = re.compile(r"^(vr-|sc-host$|dc-imp$)")


def css_sizes(soup):
    """element id -> px from <style> rules with a px font-size (last rule wins, roughly)."""
    sizes = {}
    for st in soup.find_all("style"):
        if st.get("id") == STYLE_ID:
            continue
        txt = re.sub(r"/\*[\s\S]*?\*/", "", st.string or "")
        txt = re.sub(r"@media[^{]*\{([\s\S]*?\})\s*\}", "", txt)  # skip media blocks
        for sel, body in re.findall(r"([^{}]+)\{([^{}]*)\}", txt):
            m = re.search(r"font-size:\s*(\d+(?:\.\d+)?)px", body) or re.search(r"(?:^|;)\s*font:[^;]*?(\d+(?:\.\d+)?)px", body)
            if not m or "@" in sel:
                continue
            for one in sel.split(","):
                one = one.strip()
                if not one or ":" in one:
                    continue
                try:
                    for el in soup.select(one):
                        sizes[id(el)] = float(m.group(1))
                except Exception:
                    pass
    return sizes


def font_px(el, sizes):
    scale = 1.0
    while el is not None and getattr(el, "name", None) and el.name != "[document]":
        st = el.get("style", "") or ""
        m = re.search(r"font-size:\s*(\d+(?:\.\d+)?)(px|em)", st) or re.search(r"(?:^|;)\s*font:[^;]*?(\d+(?:\.\d+)?)(px|em)", st)
        if m:
            if m.group(2) == "px":
                return float(m.group(1)) * scale
            scale *= float(m.group(1))
        elif id(el) in sizes:
            return sizes[id(el)] * scale
        el = el.parent
    return 16 * scale


def in_screen(el):
    a = el
    while a is not None and getattr(a, "name", None):
        for c in a.get("class") or []:
            if SCREEN.match(c):
                return True
        if a.name in ("style", "script", "svg", "head"):
            return True
        a = a.parent
    return False


def esc(t):
    return html.escape(t, quote=False)


def transform(text):
    """return html for a text node with units/signs wrapped, or None if nothing to do."""
    out = esc(text)
    changed = False
    m = PRE_RE.match(text)
    pre_html = ""
    rest = text
    if m:
        sp = " u-sp" if m.group(3) else ""
        pre_html = f'{m.group(1)}<span class="u-pre{sp}">{esc(m.group(2))}</span>{m.group(3)}'
        rest = text[m.end():]
        changed = True
    body, n = UNIT_RE.subn(lambda k: f'{k.group(1)}\x00{k.group(2)}\x01', rest)
    if n:
        changed = True
    if not changed:
        return None
    body = esc(body).replace("\x00", '<span class="u">').replace("\x01", "</span>")
    return pre_html + body


def run(path, dry):
    src = open(path, encoding="utf8").read()
    soup = BeautifulSoup(src, "html.parser")
    sizes = css_sizes(soup)
    targets = []
    for t in soup.find_all(string=True):
        if not isinstance(t, NavigableString) or type(t) is not NavigableString:
            continue
        s = str(t)
        if not s.strip() or not (re.search(r"\d", s) or PRE_RE.match(s)):
            continue
        el = t.parent
        if el is None or "u" in (el.get("class") or []) or "u-pre" in (el.get("class") or []):
            continue
        if in_screen(el):
            continue
        if font_px(el, sizes) < MIN_PX:
            continue
        new = transform(s)
        if new is None:
            continue
        targets.append((el, s, new))
    # string-level edits: find each text inside its parent's source, starting at the parent's position
    lines = src.split("\n")
    offs = [0]
    for ln in lines:
        offs.append(offs[-1] + len(ln) + 1)
    edits = []
    for el, s, new in targets:
        start = offs[el.sourceline - 1] + el.sourcepos
        cands = [s, esc(s), s.replace("<", "&lt;")]
        pos = -1
        for c in cands:
            pos = src.find(c, start)
            if pos >= 0:
                break
        if pos < 0:
            print(f"  ! not found: {s!r}")
            continue
        edits.append((pos, pos + len(c), new, s))
    edits.sort(key=lambda e: e[0])
    clean = []
    last = -1
    for e in edits:  # drop overlaps / duplicates
        if e[0] >= last:
            clean.append(e)
            last = e[1]
    for pos, end, new, s in clean:
        print(f"  {s.strip()[:40]!r:44} -> {new.strip()[:90]}")
    if dry:
        return
    for pos, end, new, s in reversed(clean):
        src = src[:pos] + new + src[end:]
    src = re.sub(r'<style id="' + STYLE_ID + r'">[\s\S]*?</style>', "", src)
    src = src.replace("</head>", CSS + "\n</head>", 1)
    open(path, "w", encoding="utf8").write(src)
    print(f"{path}: {len(clean)} figures")


if __name__ == "__main__":
    args = sys.argv[1:]
    dry = "--dry" in args
    for p in [a for a in args if a != "--dry"]:
        print("==", p)
        run(p, dry)

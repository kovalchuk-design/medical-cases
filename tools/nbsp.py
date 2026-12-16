#!/usr/bin/env python3
"""Keep short groups on one line (owner, Dec 16 2026): "1 in 12", "3 of 6", "6 min", "60 s", "0.5 mg",
"Step 2", "4 weeks" never break across lines. Spaces inside such groups become no-break spaces.

Short words (a, an, the, to, of, in, for, with, and…) are glued to the word after them, so a line
never ends on one of them (owner, Dec 16 2026: "Every decision leaves a / visible trail").

The last two words of every text block are glued too, so no paragraph, title or caption ends on one
lonely word (an orphan). That only changes a line break where the last word would stand alone.

Only page text is touched: product screens (vr-*, .sc-host, .dc-imp), <style>, <script> and <svg>
are left as they are. Idempotent.
Usage: python3 -I tools/nbsp.py cases/<slug>/index.html [cases/<slug>/demo/index.html index.html ...]
"""
import html
import re
import sys

from bs4 import BeautifulSoup, NavigableString

NB = " "
UNITS = (r"%|min|mins|ms|s|h|hr|hrs|d|mg|ml|mL|lb|lbs|kg|mi|km|pts|"
         r"seconds?|minutes?|hours?|days?|weeks?|months?|years?|"
         r"patients?|visits?|steps?|questions?|tools?|screens?|states?|flows?|clinics?|appointments?|appts")
RULES = [
    # 1 in 12, 3 of 6, 2 out of 3, 1 to 3
    (re.compile(r"(?<![\w.])(\d[\d.,]*) (in|of|to|out of) (\d)"), lambda m: m.group(1) + NB + m.group(2).replace(" ", NB) + NB + m.group(3)),
    # number + unit or counted noun
    (re.compile(r"(?<![\w.])(\$?\d[\d.,]*) (" + UNITS + r")(?![\w])"), lambda m: m.group(1) + NB + m.group(2)),
    # Step 2, Week 8, Wave 1, Module 3
    (re.compile(r"\b(Step|Week|Wave|Day|Month|Year|Insight|Problem) (\d+)\b"), lambda m: m.group(1) + NB + m.group(2)),
    # short words that should not end a line before a number: "at 9", "by 5"
]
SHORT = re.compile(r"(?<![\w’'.\-\u00a0])(a|an|the|to|of|in|on|at|by|for|and|or|is|as|with|A|An|The|To|Of|In|On|At|By|For|And|Or|Is|As|With|I|&) (?=\S)")
# phrasal verbs keep their particle: "check in", "walk in", "clock in", "sign in" (the particle is not glued forward)
PHRASAL = re.compile(r"\b(check|walk|clock|sign|log|fill|drop|opt|stop|pop|move|come|go|get|give|hand|keep|lock|logs|signs|checks|clocks|walks) (in|on|out|up|off|back)\b")
RULES.insert(0, (PHRASAL, lambda m: m.group(1) + NB + m.group(2)))
RULES.append((SHORT, lambda m: m.group(1) + NB))
# a short word that ends a text run before an inline tag: "Two patients and the <em>clinician…"
RULES.append((re.compile(r"(?<![\w’'.\-])(a|an|the|to|of|in|on|at|by|for|and|or|is|as|with|A|An|The|To|Of|In|On|At|By|For|And|Or|Is|As|With|I|&) $"), lambda m: m.group(1) + NB))
WIDOW = re.compile(r"(\S+) (\S+)(\s*)$")
SCREEN = re.compile(r"^(vr-|sc-host$|dc-imp$)")


def skip(el):
    a = el
    while a is not None and getattr(a, "name", None):
        if a.name in ("style", "script", "svg", "head", "title", "textarea"):
            return True
        for c in a.get("class") or []:
            if SCREEN.match(c):
                return True
        a = a.parent
    return False


def fix(text):
    new = text
    for _ in range(2):  # overlapping groups such as "3 of 6 min"
        for rx, rep in RULES:
            new = rx.sub(rep, new)
    return new


def run(path, dry=False):
    src = open(path, encoding="utf8").read()
    soup = BeautifulSoup(src, "html.parser")
    lines = src.split("\n")
    offs = [0]
    for ln in lines:
        offs.append(offs[-1] + len(ln) + 1)
    # Widows: the last two words of every text block stay together, so no block ends on one lonely word.
    last = set()
    for el in soup.find_all(True):
        if el.name in ("style", "script", "svg", "head", "title", "textarea") or skip(el):
            continue
        strs = [x for x in el.find_all(string=True) if type(x) is NavigableString and x.strip()]
        if strs and len(" ".join(strs).split()) >= 4:
            last.add(id(strs[-1]))
    edits = []
    for t in soup.find_all(string=True):
        if type(t) is not NavigableString:
            continue
        s = str(t)
        widow = id(t) in last
        if not widow and not re.search(r"\d", s) and not SHORT.search(s) and not re.search(r"\b\w{1,4} $", s):
            continue
        el = t.parent
        if el is None or skip(el):
            continue
        new = fix(s)
        if widow:
            new = WIDOW.sub(lambda m: m.group(1) + NB + m.group(2) + m.group(3) if len(m.group(1) + m.group(2)) <= 22 else m.group(0), new)
        if new == s:
            continue
        start = offs[el.sourceline - 1] + el.sourcepos
        # the text as written in the source (entities may differ only for <, >, &)
        for cand in (s, html.escape(s, quote=False)):
            pos = src.find(cand, start)
            if pos >= 0:
                break
        if pos < 0:
            print("  ! not found:", repr(s[:50]))
            continue
        out = new if cand == s else html.escape(new, quote=False)
        edits.append((pos, pos + len(cand), out, s))
    edits.sort(key=lambda e: e[0])
    clean, last = [], -1
    for e in edits:
        if e[0] >= last:
            clean.append(e)
            last = e[1]
    for pos, end, out, s in reversed(clean):
        src = src[:pos] + out + src[end:]
    if not dry:
        open(path, "w", encoding="utf8").write(src)
    print(f"{path}: {len(clean)} text runs")
    return clean


if __name__ == "__main__":
    args = sys.argv[1:]
    dry = "--dry" in args
    for p in [a for a in args if a != "--dry"]:
        res = run(p, dry)
        if dry:
            for e in res[:40]:
                print("   ", repr(e[3].strip()[:80]))

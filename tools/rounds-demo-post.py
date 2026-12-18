#!/usr/bin/env python3 -I
"""Rounds demo, after dc-to-demo: puts the overview cards into the shape tools/demo-cards.mjs expects
(preview, stage pill, KPI, label, description, round arrow), so they take the shared template.
The artifact's card also has a title row ("Find work worth taking") and a "Start journey" button; the round arrow
replaces the button and the stage pill carries the step count. Usage: python3 -I tools/rounds-demo-post.py cases/11-rounds/demo/index.html"""
import re, sys
p = sys.argv[1]
s = open(p, encoding="utf-8").read()
ARROW = '<span><svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="#161616" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M5 12h14M13 6l6 6-6 6"/></svg></span>'
n = 0
def card(m):
    global n
    seg = m.group(0)
    if "data-card-tpl" in seg or "pv-stage" in seg: return seg
    pi = seg.find('<div style="height:260px')
    d = 0; e = None
    for t in re.finditer(r'<div\b|</div>', seg[pi:]):
        d += 1 if t.group(0) == '<div' else -1
        if d == 0: e = pi + t.end(); break
    head, prev, tail = seg[:pi], seg[pi:e], seg[e:]
    stage = re.search(r'<span class="tg">([^<]*)</span><span class="sh c-2">([^<]*)</span>', tail)
    kpi = re.search(r'<span class="tDL">(.*?)</span>', tail)
    label = re.search(r'<span class="tDL">.*?</span><span class="sh c-2" style="flex:1">(.*?)</span>', tail, re.S)
    desc = re.search(r'<span class="co c-2"[^>]*>(.*?)</span>', tail, re.S)
    if not (stage and kpi and label and desc): return seg
    br = lambda x: re.sub(r'\s*<br\s*/?>\s*', ' ', x)
    n += 1
    head = head.replace(" pv-hcard", "")
    return (head + prev + '\n<span class="tg">%s · %s</span>\n<span class="tDL" style="font-size:60px">%s</span>\n<span class="sh c-2">%s</span>\n<span class="co c-2">%s</span>\n%s\n</a>'
            % (stage.group(1), stage.group(2), kpi.group(1), br(label.group(1)), br(desc.group(1)), ARROW))
s = re.sub(r'<a href="#j\d-1" class="card[^"]*"[^>]*>.*?</a>', card, s, flags=re.S)
s = re.sub(r'<style id="rounds-cards">.*?</style>', '', s, flags=re.S)
# the artifact's 'Open this screen in the file' link points at a stand-alone screen, which a demo never has (CLAUDE.md): drop it
s = re.sub(r'<a class="lk" href="#[^"]*"[^>]*>[^<]*</a>', '', s)
# NDA copy (names, labels) with the non-breaking spaces nbsp.py puts in
S = r"(?:&nbsp;|\s|\u00a0)"
for pat, rep in [(r"Baylor%sScott%s(?:&amp;|&)%sWhite" % (S, S, S), "Cedar Ridge Health"), (r"Baylor%sS&amp;W" % S, "Cedar Ridge"),
                 (r"Dell%sSeton%sMedical%sCenter" % (S, S, S), "Riverbend Medical Center"), (r"Dell%sSeton" % S, "Riverbend Medical"),
                 (r"Sergei%sK\." % S, "Serhii K."), ("QuantiFERON", "IGRA"), (r"(term%ssheet),%starget" % (S, S), r"\1")]:
    s = re.sub(pat, rep, s)
# screens are pictures: no scroll inside them; outline ring 4px outside the control; steady layout from step to step
extra = """<style id="rounds-demo">.slide .scr .mk.lg{position:static;left:auto;top:auto}/* the artifact's header-logo rule .lg also hits the 64px mark of a screen (.mk.lg) and threw it to left:96px;top:44px */.slide .lg .mk{background:url(case/img/orb.svg) center/contain no-repeat!important}.slide .lg .mk>.i{visibility:hidden}.slide .scr .sc,.slide .scr .ct{overflow:hidden!important}.slide .hs{outline-offset:0}.slide .pv .cap{height:520px}.slide .pv .cap .lk{margin-top:auto}.slide .pv .ctl .bt.m{min-width:132px;box-sizing:border-box;justify-content:center;text-align:center}</style>"""
if "rounds-demo" not in s: s = s.replace("</head>", extra + "</head>", 1)
open(p, "w", encoding="utf-8").write(s)
print(f"{p}: {n} overview cards reshaped")

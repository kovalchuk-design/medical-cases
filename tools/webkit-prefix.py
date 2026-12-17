#!/usr/bin/env python3
"""Add -webkit-backdrop-filter next to every backdrop-filter in inline styles.
The DOM snapshot keeps only the unprefixed property; Safari < 18 needs the prefix."""
import re, sys
for p in sys.argv[1:]:
    s = open(p, encoding="utf-8").read()
    pat = re.compile(r'(?<![-\w])backdrop-filter:\s*([^;"}]+?)\s*(;|(?="))')
    def f(m):
        end = s[m.end():m.end()+0]
        return m.group(0) + ("" if m.group(2) else "")
    n = 0
    def rep(m):
        global n
        i = m.start()
        # skip if prefixed twin already follows
        if s[m.end():m.end()+30].lstrip(" ").startswith("-webkit-backdrop-filter"): return m.group(0)
        n += 1
        v = m.group(1)
        return f"backdrop-filter: {v}; -webkit-backdrop-filter: {v}" + (";" if m.group(2) else "")
    s2 = pat.sub(rep, s)
    open(p, "w", encoding="utf-8").write(s2)
    print(f"{p}: {n} backdrop-filter prefixed")

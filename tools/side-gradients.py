import re,sys
def parse_root(g):
    stops=re.findall(r'rgb\((\d+),\s*(\d+),\s*(\d+)\)\s*([\d.]+)%',g)
    return [((int(a),int(b),int(c)),float(p)) for a,b,c,p in stops]
def at(stops,p):
    for i in range(len(stops)-1):
        (c0,p0),(c1,p1)=stops[i],stops[i+1]
        if p0<=p<=p1:
            t=(p-p0)/(p1-p0) if p1>p0 else 0
            return tuple(c0[k]+(c1[k]-c0[k])*t for k in range(3))
    return stops[-1][0] if p>stops[-1][1] else stops[0][0]
for f in sys.argv[1:]:
    s=open(f).read(); n=0
    def band(m):
        global n
        b=m.group(0)
        r=re.search(r'aria-label="Module \d+"><div[^>]*style="[^"]*background:\s*(linear-gradient\((?![^)]*(deg|to ))[^;"]*\))',b)
        if not r: return b
        root=parse_root(r.group(1))
        if len(root)<2: return b
        ok=True
        for side in re.findall(r'<i class="b[lr]" style="background:(linear-gradient\(to bottom,[^"]*\))"',b):
            for a,bb,c,p in re.findall(r'rgb\((\d+),(\d+),(\d+)\) ([\d.]+)%',side):
                e=at(root,float(p))
                if max(abs(int(a)-e[0]),abs(int(bb)-e[1]),abs(int(c)-e[2]))>3: ok=False
        if not ok: return b
        g=r.group(1)
        b2,k=re.subn(r'(<i class="b[lr]" style="background:)linear-gradient\(to bottom,[^"]*\)"',lambda mm: mm.group(1)+g.replace('"',"'")+'"',b)
        if k: n+=1
        return b2
    s=re.sub(r'<div class="band[^"]*"[^>]*>[\s\S]*?</section>',band,s)
    open(f,'w').write(s); print(f,n,'bands now use the module gradient on the sides')

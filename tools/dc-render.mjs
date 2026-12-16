// Static renderer for Claude Design canvas files (*.dc.html): reads a file, runs its component's renderVals()
// once with default props (the screen's first state), expands <sc-if>, <sc-for>, {{ }} and inlines <dc-import>.
// No browser. Shared by dc-to-demo.mjs and dc-to-case.mjs.
import { readFile } from "node:fs/promises";
import path from "node:path";
import vm from "node:vm";

export const esc = s => String(s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/"/g, "&quot;");

// relative asset refs (images) → case/<path>; returns the rewritten html and adds each path to `refs`
const ASSET = /\.(?:jpe?g|png|webp|svg|gif|avif)$/i;
export function assetize(html, refs) {
  const keep = u => /^(?:https?:|data:|#|mailto:|\/)/.test(u) || !ASSET.test(u.split(/[?#]/)[0]);
  html = html.replace(/(\s(?:src|href|poster))="([^"]+)"/g, (m, a, u) => keep(u) ? m : (refs.add(u), `${a}="case/${u}"`));
  return html.replace(/url\((["']?)([^)"']+)\1\)/g, (m, q, u) => keep(u) ? m : (refs.add(u), `url(${q}case/${u}${q})`));
}

export function dcRenderer(PROJ) {
  // ---- parse one DC file ----
  const cache = new Map();
  async function load(file) {
    if (cache.has(file)) return cache.get(file);
    const raw = await readFile(path.join(PROJ, file), "utf8");
    const head = raw.slice(0, raw.indexOf("<body"));
    const titleM = head.match(/<title>([\s\S]*?)<\/title>/);
    const links = [...raw.matchAll(/<link\b[^>]*>/g)].map(m => m[0]).filter(l => /rel="stylesheet"/.test(l)).map(l => (l.match(/href="([^"]+)"/) || [])[1]).filter(Boolean).map(h => h.replace(/&amp;/g, "&"));
    const xdc = raw.match(/<x-dc>([\s\S]*?)<\/x-dc>/);
    if (!xdc) throw new Error("no <x-dc> in " + file);
    let body = xdc[1];
    const helmet = body.match(/<helmet>([\s\S]*?)<\/helmet>/);
    const styles = helmet ? [...helmet[1].matchAll(/<style>([\s\S]*?)<\/style>/g)].map(m => m[1]) : [];
    body = body.replace(/<helmet>[\s\S]*?<\/helmet>/, "").trim();
    const props = raw.match(/data-props='([^']*)'/);
    let size = null; try { const p = JSON.parse(props[1]).$preview; size = [p.width, p.height]; } catch {}
    const logic = raw.match(/<script type="text\/x-dc"[^>]*>([\s\S]*?)<\/script>/);
    // prop defaults declared for the canvas editor
    const defaults = {}; try { for (const [k, v] of Object.entries(JSON.parse(props[1]))) if (k[0] !== "$" && v && "default" in v) defaults[k] = v.default; } catch {}
    const d = { file, title: titleM ? titleM[1].trim() : file, links, styles, body, size, code: logic ? logic[1] : "", defaults };
    cache.set(file, d); return d;
  }

  // ---- inline <dc-import> recursively ----
  const cssFiles = new Set(), gfonts = new Set(), styleSeen = new Set(), styles = [];
  function collect(d) {
    for (const l of d.links) { if (/^https:\/\/fonts\.googleapis\.com/.test(l)) gfonts.add(l); else if (!/^https?:/.test(l)) cssFiles.add(l); }
    for (const s of d.styles) { const t = s.trim(); if (t && t !== "body{margin:0}" && !styleSeen.has(t)) { styleSeen.add(t); styles.push(t); } }
  }
  // ---- DC templates: run the component's renderVals() once with its default props (initial state) ----
  // and expand <sc-if>, <sc-for> and {{ expr }}; event handlers are dropped, so the screen is its first state.
  function runComponent(d, props) {
    if (!/renderVals/.test(d.code)) return {};
    const ctx = vm.createContext({ console: { log() {}, warn() {} } });
    const Component = vm.runInContext(`class DCLogic { constructor(props) { this.props = props || {}; this.state = {}; } setState() {} forceUpdate() {} }\n${d.code}\n;Component`, ctx, { timeout: 1000 });
    const inst = new Component({ ...d.defaults, ...props });
    if (inst.componentWillMount) try { inst.componentWillMount(); } catch {}
    try { return inst.renderVals() || {}; } catch (e) { console.warn(`  ! ${d.file}: renderVals failed (${e.message}); rendered without values`); return {}; }
  }
  const evalExpr = (expr, scope) => { try { return Function("__s", `with (__s) { return (${expr}); }`)(new Proxy(scope, { has: () => true, get: (t, k) => k === Symbol.unscopables ? undefined : (k in t ? t[k] : globalThis[k]) })); } catch { return undefined; } };
  function subst(html, scope) {
    // attributes: handlers go, false/null drop the attribute, a lone expression keeps its value
    html = html.replace(/\s([\w:.-]+)="([^"]*\{\{[^"]*)"/g, (m, name, val) => {
      if (/^on[A-Z]/.test(name)) return "";
      const lone = val.match(/^\{\{([^}]*)\}\}$/);
      if (lone) { const v = evalExpr(lone[1], scope); if (v === false || v == null) return ""; if (v === true) return ` ${name}=""`; if (typeof v === "function") return ""; return ` ${name}="${esc(v)}"`; }
      return ` ${name}="${esc(val.replace(/\{\{([^}]*)\}\}/g, (_, e) => { const v = evalExpr(e, scope); return v == null || v === false ? "" : String(v); }))}"`;
    });
    return html.replace(/\{\{([^}]*)\}\}/g, (_, e) => { const v = evalExpr(e, scope); return v == null || v === false || typeof v === "function" ? "" : esc(v); });
  }
  function template(html, scope) {
    let out = "", i = 0;
    const open = /<sc-(if|for)\b([^>]*)>/g;
    for (;;) {
      open.lastIndex = i;
      const m = open.exec(html);
      if (!m) break;
      out += subst(html.slice(i, m.index), scope);
      // find the matching close tag
      const tag = m[1], re = new RegExp(`<sc-${tag}\\b[^>]*>|</sc-${tag}>`, "g");
      re.lastIndex = open.lastIndex; let depth = 1, end = -1, endLen = 0, t;
      while ((t = re.exec(html))) { if (t[0][1] === "/") { if (!--depth) { end = t.index; endLen = t[0].length; break; } } else depth++; }
      if (end < 0) throw new Error("unclosed <sc-" + tag + ">");
      const inner = html.slice(open.lastIndex, end), attr = k => (m[2].match(new RegExp(`\\b${k}="([^"]*)"`)) || [])[1];
      const expr = v => (v || "").replace(/^\{\{|\}\}$/g, "");
      if (tag === "if") { if (evalExpr(expr(attr("value")), scope)) out += template(inner, scope); }
      else { const list = evalExpr(expr(attr("list")), scope) || [], as = attr("as") || "item"; [...list].forEach((it, idx) => { out += template(inner, { ...scope, [as]: it, [as + "Index"]: idx }); }); }
      i = end + endLen;
    }
    return out + subst(html.slice(i), scope);
  }
  const camel = s => s.replace(/-([a-z])/g, (_, c) => c.toUpperCase());
  async function renderFile(d, props, depth = 0) {
    if (depth > 6) throw new Error("dc-import nesting too deep");
    collect(d);
    const html = template(d.body, { ...runComponent(d, props) });
    const re = /<dc-import\b([^>]*)>(?:\s*<\/dc-import>)?/g;
    let out = "", last = 0, m;
    while ((m = re.exec(html))) {
      out += html.slice(last, m.index); last = re.lastIndex;
      const attrs = Object.fromEntries([...m[1].matchAll(/([\w:.-]+)="([^"]*)"/g)].map(a => [a[1], a[2].replace(/&quot;/g, '"').replace(/&lt;/g, "<").replace(/&amp;/g, "&")]));
      const name = attrs.name, hint = attrs["hint-size"], style = attrs.style || "";
      const p = {}; for (const [k, v] of Object.entries(attrs)) if (!["name", "hint-size", "style", "class"].includes(k) && !/^(data|aria)-/.test(k)) p[camel(k)] = v === "true" ? true : v === "false" ? false : v;
      const sub = await load(name + ".dc.html");
      const [w, h] = (hint || "").split(",").map(s => s.trim());
      out += `<div class="dc-imp" style="position:relative;${w ? `width:${w};` : ""}${h ? `height:${h};` : ""}${esc(style)}">${await renderFile(sub, p, depth + 1)}</div>`;
    }
    return out + html.slice(last);
  }

  return { load, renderFile, cssFiles, gfonts, styles, cache };
}

// An <a> or <button> inside an <a> breaks the HTML parser's tree (the inner <a> closes the outer one).
// Rewrites such nested elements to <span> so a card that links somewhere can show a screen preview.
export function denest(html) {
  const re = /<(\/?)(a|button)\b([^>]*)>/gi;
  const stack = []; // entries: {tag, kept}
  let depthA = 0, n = 0;
  const out = html.replace(re, (m, close, tag, attrs) => {
    tag = tag.toLowerCase();
    if (!close) {
      const nested = depthA > 0;
      if (tag === "a" && !nested) depthA++;
      stack.push({ tag, nested, isOuterA: tag === "a" && !nested });
      if (!nested) return m;
      n++;
      const a = attrs.replace(/\s(href|type|disabled|aria-pressed|aria-current|aria-label|tabindex|onclick)=("[^"]*"|'[^']*')/gi, "").replace(/\s(disabled)\b/gi, "");
      return tag === "button" ? `<span data-btn${a}>` : `<span${a}>`;
    }
    // closing: pop the nearest matching tag
    for (let i = stack.length - 1; i >= 0; i--) if (stack[i].tag === tag) {
      const e = stack.splice(i, 1)[0];
      if (e.isOuterA) depthA--;
      return e.nested ? "</span>" : m;
    }
    return m;
  });
  return { html: out, count: n };
}

// In-page probe for layout defects the AI judge keeps finding by eye: empty areas, unbalanced columns,
// default-looking links, a missing wordmark. It measures boxes in the rendered page; no model is involved.
// String.raw keeps regex backslashes.

export const DESIGN_JS = String.raw`(() => {
  const CELL = 24;
  const vis = (e) => { const cs = getComputedStyle(e); return cs.display !== 'none' && cs.visibility !== 'hidden' && parseFloat(cs.opacity) > 0.05; };
  const decorative = (e) => { const h = e.closest('[aria-hidden="true"]'); return !!h && /absolute|fixed/.test(getComputedStyle(h).position); };
  const boxesOf = (root) => {
    const out = [];
    const rr = root.getBoundingClientRect();
    const add = (r) => { if (r.width < 2 || r.height < 2) return; const l = Math.max(r.left, rr.left), t = Math.max(r.top, rr.top), rt = Math.min(r.right, rr.right), b = Math.min(r.bottom, rr.bottom); if (rt - l > 1 && b - t > 1) out.push({ l, t, r: rt, b }); };
    const w = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
    for (let n = w.nextNode(); n; n = w.nextNode()) {
      if (!n.nodeValue.trim()) continue;
      const p = n.parentElement; if (!p || !vis(p) || decorative(p)) continue;
      const rg = document.createRange(); rg.selectNodeContents(n);
      for (const r of rg.getClientRects()) add(r);
    }
    for (const e of root.querySelectorAll('img,video,svg,canvas,input,button,select,textarea,iframe')) {
      if (!vis(e) || decorative(e)) continue;
      add(e.getBoundingClientRect());
    }
    for (const e of root.querySelectorAll('*')) {
      const cs = getComputedStyle(e);
      if (cs.backgroundImage && cs.backgroundImage !== 'none' && /url\(/.test(cs.backgroundImage) && vis(e)) add(e.getBoundingClientRect());
    }
    return out;
  };
  const sections = [];
  for (const s of document.querySelectorAll('main > section, body section')) {
    if (s.parentElement && s.parentElement.closest('section')) continue;
    const r = s.getBoundingClientRect();
    const top = r.top + scrollY, h = r.height, w = r.width;
    if (h < 80) continue;
    const cols = Math.max(1, Math.round(w / CELL)), rows = Math.max(1, Math.round(h / CELL));
    const grid = new Uint8Array(cols * rows);
    const bx = boxesOf(s);
    for (const b of bx) {
      const c0 = Math.max(0, Math.floor((b.l - r.left) / CELL)), c1 = Math.min(cols - 1, Math.floor((b.r - r.left - 1) / CELL));
      const r0 = Math.max(0, Math.floor((b.t - r.top) / CELL)), r1 = Math.min(rows - 1, Math.floor((b.b - r.top - 1) / CELL));
      for (let y = r0; y <= r1; y++) for (let x = c0; x <= c1; x++) grid[y * cols + x] = 1;
    }
    let occ = 0; for (const v of grid) occ += v;
    const half = (x0, x1) => { let o = 0, t = 0; for (let y = 0; y < rows; y++) for (let x = x0; x < x1; x++) { t++; o += grid[y * cols + x]; } return t ? o / t : 0; };
    const left = half(0, Math.floor(cols / 2)), right = half(Math.floor(cols / 2), cols);
    // vertical bands with no content anywhere across the width
    let run = 0, best = 0, bestAt = 0, first = -1, last = -1;
    for (let y = 0; y < rows; y++) {
      let any = 0; for (let x = 0; x < cols; x++) any |= grid[y * cols + x];
      if (any) { if (first < 0) first = y; last = y; run = 0; } else { run++; if (run > best) { best = run; bestAt = y - run + 1; } }
    }
    const topGap = first < 0 ? h : first * CELL, bottomGap = last < 0 ? h : (rows - 1 - last) * CELL;
    // interior bands only: leading and trailing gaps are section padding and reported apart
    let inner = 0, run2 = 0;
    for (let y = Math.max(0, first); y <= last; y++) { let any = 0; for (let x = 0; x < cols; x++) any |= grid[y * cols + x]; if (any) run2 = 0; else { run2++; if (run2 > inner) inner = run2; } }
    // side by side blocks: direct column children of the main grid/flex container
    let imbalance = null;
    for (const c of s.querySelectorAll('div,ul,ol,article,figure')) {
      const cs = getComputedStyle(c);
      if (!(cs.display === 'grid' || cs.display === 'flex')) continue;
      const kids = [...c.children].filter((k) => vis(k));
      if (kids.length < 2 || kids.length > 4) continue;
      const rects = kids.map((k) => k.getBoundingClientRect());
      const sameRow = rects.every((q) => Math.abs(q.top - rects[0].top) < 40) && new Set(rects.map((q) => Math.round(q.left / 20))).size === rects.length;
      if (!sameRow) continue;
      const hs = kids.map((k) => { const b = boxesOf(k); return b.length ? Math.max(...b.map((x) => x.b)) - Math.min(...b.map((x) => x.t)) : 0; });
      const mx = Math.max(...hs), mn = Math.min(...hs);
      if (mx > 300 && (imbalance === null || mx - mn > imbalance.diff)) imbalance = { diff: Math.round(mx - mn), ratio: +(mn / mx).toFixed(2), tall: Math.round(mx) };
    }
    sections.push({ id: s.id || s.getAttribute('data-section') || '', top: Math.round(top), h: Math.round(h), occupancy: +(occ / grid.length).toFixed(3), left: +left.toFixed(3), right: +right.toFixed(3), innerGap: inner * CELL, topGap, bottomGap, imbalance });
  }
  const anchors = [];
  for (const a of document.querySelectorAll('main a[href]')) {
    if (!vis(a)) continue;
    const cs = getComputedStyle(a);
    const underlined = /underline/.test(cs.textDecorationLine);
    const plain = !a.className && underlined;
    const inline = a.parentElement && a.parentElement.childNodes.length > 2 && /^\s*[,;|/·•]/.test((a.nextSibling && a.nextSibling.nodeValue) || '');
    if (underlined && (plain || inline)) anchors.push({ text: (a.textContent || '').trim().slice(0, 40), plain, inline });
  }
  const hd = document.querySelector('header');
  const brand = hd ? { img: !!hd.querySelector('img'), text: (hd.textContent || '').replace(/\s+/g, ' ').trim().slice(0, 80) } : null;
  return { vw: innerWidth, docH: document.documentElement.scrollHeight, sections, anchors, header: brand };
})()`

export interface SectionProbe {
  id: string; top: number; h: number
  occupancy: number; left: number; right: number
  innerGap: number; topGap: number; bottomGap: number
  imbalance: { diff: number; ratio: number; tall: number } | null
}
export interface DesignProbe {
  vw: number; docH: number
  sections: SectionProbe[]
  anchors: Array<{ text: string; plain: boolean; inline: boolean }>
  header: { img: boolean; text: string } | null
}

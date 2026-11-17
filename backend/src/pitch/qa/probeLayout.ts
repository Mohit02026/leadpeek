// Card R4: in-page probe run in every width x scheme cell after MEASURE_JS. Returns
// { collisions, tail, hierarchy } as parsed by CellReport. String.raw keeps regex backslashes.

const PRELUDE = String.raw`  const label = (e) => e.tagName.toLowerCase() + (e.id ? '#' + e.id : '') + [].slice.call(e.classList, 0, 2).map((c) => '.' + c).join('');
  const fixedUp = (e) => { for (let a = e; a && a !== document.body; a = a.parentElement) { const p = getComputedStyle(a).position; if (p === 'fixed' || p === 'sticky') return true; } return false; };
  const decorative = (e) => {
    const h = e.closest('[aria-hidden="true"]');
    if (!h) return false;
    for (let a = e; a; a = a.parentElement) { if (/absolute|fixed/.test(getComputedStyle(a).position)) return true; if (a === h) break; }
    return false;
  };
  // Intersect with every clipping ancestor so text scrolled out of a marquee or carousel is ignored.
  const clip = (e, r) => {
    let l = r.left, t = r.top, rt = r.right, b = r.bottom;
    for (let a = e.parentElement; a && a !== document.documentElement; a = a.parentElement) {
      const cs = getComputedStyle(a);
      if (cs.overflowX === 'visible' && cs.overflowY === 'visible') continue;
      const c = a.getBoundingClientRect();
      l = Math.max(l, c.left); t = Math.max(t, c.top); rt = Math.min(rt, c.right); b = Math.min(b, c.bottom);
    }
    return rt - l > 1 && b - t > 1 ? { l, t, r: rt, b } : null;
  };
  // Range rects are the font's content box (ascent + descent). The real ink of the string is
  // measured on a canvas, so a link that crosses a descender is caught while a link that only
  // sits in the blank descent of a word without descenders ("Panels") is not.
  const cv = document.createElement('canvas').getContext('2d');
  const memo = {};
  const ink = (cs, text) => {
    const tx = cs.textTransform === 'uppercase' ? text.toUpperCase() : cs.textTransform === 'lowercase' ? text.toLowerCase() : text;
    cv.font = cs.fontStyle + ' ' + cs.fontWeight + ' ' + cs.fontSize + ' ' + cs.fontFamily;
    const key = cv.font + '|' + tx;
    if (!memo[key]) {
      const m = cv.measureText(tx);
      const fa = m.fontBoundingBoxAscent || 0, fd = m.fontBoundingBoxDescent || 0;
      memo[key] = { top: Math.max(0, fa - m.actualBoundingBoxAscent), bottom: Math.max(0, fd - m.actualBoundingBoxDescent) };
    }
    return memo[key];
  };
  const textRects = (e) => {
    const out = [], cs = getComputedStyle(e);
    [].slice.call(e.childNodes).filter((n) => n.nodeType === 3 && n.textContent.trim()).forEach((n) => {
      const rg = document.createRange(); rg.selectNodeContents(n);
      const t = ink(cs, n.textContent.replace(/\s+/g, ' ').trim());
      [].slice.call(rg.getClientRects()).forEach((r) => {
        if (r.width < 2 || r.height < 4) return;
        const c = clip(e, { left: r.left, right: r.right, top: r.top + t.top, bottom: r.bottom - t.bottom });
        if (c) out.push(c);
      });
    });
    return out;
  };
  const SKIP = /^(script|style|noscript|svg|path|textarea|option|title|head)$/i;
  const items = [];
  [].slice.call(document.body.querySelectorAll('*')).forEach((e) => {
    if (SKIP.test(e.tagName) || e.closest('svg')) return;
    const cs = getComputedStyle(e);
    const box = e.getBoundingClientRect();
    // sr-only text (1px box) is not visible text.
    if (box.width <= 2 || box.height <= 2) return;
    if (cs.visibility !== 'visible' || cs.display === 'none' || +cs.opacity === 0 || fixedUp(e) || decorative(e)) return;
    const rects = textRects(e);
    if (rects.length) items.push({ e, rects, fig: e.closest('figure,picture,[data-overlap]'), head: e.closest('h1,h2,h3,h4,h5,h6') });
  });
`

const COLLISIONS = String.raw`  const collisions = [];
  for (let i = 0; i < items.length && collisions.length < 6; i++) {
    for (let j = i + 1; j < items.length && collisions.length < 6; j++) {
      const a = items[i], b = items[j];
      if (a.e.contains(b.e) || b.e.contains(a.e) || (a.fig && a.fig === b.fig) || (a.head && a.head === b.head)) continue;
      let best = null;
      a.rects.forEach((p) => b.rects.forEach((q) => {
        const dx = Math.min(p.r, q.r) - Math.max(p.l, q.l), dy = Math.min(p.b, q.b) - Math.max(p.t, q.t);
        if (dx > 2 && dy > 2 && (!best || dx * dy > best.dx * best.dy)) best = { dx: Math.round(dx), dy: Math.round(dy) };
      }));
      if (best) collisions.push({ a: label(a.e), b: label(b.e), dx: best.dx, dy: best.dy });
    }
  }

`

const TAIL = String.raw`  // Empty tail: the last painted-content bottom (text lines, media, form controls, rules)
  // against the document height; padding and margin of its ancestors count as intended space.
  const de = document.documentElement;
  const sy = window.scrollY, H = de.scrollHeight;
  let last = 0, lastEl = null;
  const note = (e, bottom) => { if (bottom > last) { last = bottom; lastEl = e; } };
  items.forEach((it) => it.rects.forEach((r) => note(it.e, r.b + sy)));
  [].slice.call(document.body.querySelectorAll('img,video,canvas,svg,iframe,input,select,button,hr')).forEach((e) => {
    const r = e.getBoundingClientRect(), cs = getComputedStyle(e);
    if (e.parentElement && e.parentElement.closest('svg')) return;
    if (r.width < 2 || (r.height <= 0 && e.tagName !== 'HR') || cs.visibility !== 'visible' || cs.display === 'none' || fixedUp(e)) return;
    note(e, r.bottom + sy);
  });
  let allow = 24;
  for (let a = lastEl; a && a !== de; a = a.parentElement) { const cs = getComputedStyle(a); allow += (parseFloat(cs.paddingBottom) || 0) + (parseFloat(cs.borderBottomWidth) || 0) + (parseFloat(cs.marginBottom) || 0); }
  // A fixed bar at the bottom of the viewport (call bar) needs room reserved under the content.
  [].slice.call(document.body.querySelectorAll('*')).forEach((e) => {
    if (getComputedStyle(e).position !== 'fixed') return;
    const r = e.getBoundingClientRect();
    if (r.height > 0 && r.height < 200 && r.bottom >= innerHeight - 2) allow += r.height;
  });
  const tail = { px: Math.max(0, Math.round(H - last)), allow: Math.round(Math.min(allow, 200)) };

`

const HIERARCHY = String.raw`  // Type hierarchy: heading levels against each other, and a small section heading beside a display figure.
  const vis = (e) => { const r = e.getBoundingClientRect(), cs = getComputedStyle(e); return r.width > 2 && r.height > 2 && cs.visibility === 'visible' && cs.display !== 'none'; };
  const size = (e) => parseFloat(getComputedStyle(e).fontSize);
  const median = (a) => { const s = a.slice().sort((x, y) => x - y); return s.length ? s[Math.floor(s.length / 2)] : 0; };
  const paras = [].slice.call(document.querySelectorAll('p')).filter((p) => vis(p) && p.textContent.trim().length > 30).map(size);
  const body = median(paras) || parseFloat(getComputedStyle(document.body).fontSize) || 16;
  const hierarchy = [];
  const lv = [1, 2, 3, 4].map((n) => median([].slice.call(document.querySelectorAll('h' + n)).filter(vis).map(size)));
  for (let n = 0; n < 3; n++) { if (lv[n] && lv[n + 1] && lv[n] < lv[n + 1] * 0.6) hierarchy.push({ selector: 'h' + (n + 1), message: 'h' + (n + 1) + ' is ' + Math.round(lv[n]) + 'px, smaller than 60% of the h' + (n + 2) + ' size (' + Math.round(lv[n + 1]) + 'px)' }); }
  [].slice.call(document.querySelectorAll('section,footer,[data-section]')).forEach((sec) => {
    const h = sec.querySelector('h2,h3');
    if (!h || !vis(h) || size(h) / body >= 1.25) return;
    let big = 0, bigEl = null;
    [].slice.call(sec.querySelectorAll('*')).forEach((e) => {
      if (h.contains(e) || e.contains(h) || SKIP.test(e.tagName) || !vis(e)) return;
      if (![].slice.call(e.childNodes).some((n) => n.nodeType === 3 && n.textContent.trim())) return;
      if (size(e) > big) { big = size(e); bigEl = e; }
    });
    if (bigEl && big >= body * 5) hierarchy.push({ selector: label(h), message: label(h) + ' is ' + Math.round(size(h)) + 'px (body ' + Math.round(body) + 'px) next to ' + label(bigEl) + ' at ' + Math.round(big) + 'px' });
  });
`

export const LAYOUT_JS = `(() => {
${PRELUDE}${COLLISIONS}${TAIL}${HIERARCHY}  return { collisions, tail, hierarchy: hierarchy.slice(0, 4) };
})()`

// The same tail measure alone, run with motion enabled after scrolling through the page
// (scroll-driven sections change the document height; reduced motion hides that).
export const TAIL_JS = `(() => {
${PRELUDE}${TAIL}  return tail;
})()`

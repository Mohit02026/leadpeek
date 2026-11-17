// Card R4: in-page first-screen probe, run at 1440x900 and 390x844 after images load.
// Returns a ScreenReport without width and height. String.raw keeps regex backslashes.

export const SCREEN_JS = String.raw`(() => {
  const W = innerWidth, H = innerHeight;
  const label = (e) => e.tagName.toLowerCase() + (e.id ? '#' + e.id : '') + [].slice.call(e.classList, 0, 2).map((c) => '.' + c).join('');
  const shown = (e) => { const r = e.getBoundingClientRect(), cs = getComputedStyle(e); return r.width > 2 && r.height > 2 && cs.visibility === 'visible' && cs.display !== 'none' && +cs.opacity > 0.05; };
  const inSvg = (e) => !!(e.parentElement && e.parentElement.closest('svg'));

  // Coverage: rasterise content boxes onto a 16px grid over the viewport.
  const CELL = 16, cols = Math.ceil(W / CELL), rows = Math.ceil(H / CELL);
  const grid = new Uint8Array(cols * rows);
  const paint = (l, t, r, b) => {
    const x0 = Math.max(0, Math.floor(l / CELL)), x1 = Math.min(cols - 1, Math.floor((r - 1) / CELL));
    const y0 = Math.max(0, Math.floor(t / CELL)), y1 = Math.min(rows - 1, Math.floor((b - 1) / CELL));
    for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) grid[y * cols + x] = 1;
  };
  [].slice.call(document.body.querySelectorAll('*')).forEach((e) => {
    if (/^(script|style|noscript|path|head)$/i.test(e.tagName) || inSvg(e) || !shown(e)) return;
    if (/^(img|video|canvas|svg|picture|iframe)$/i.test(e.tagName)) { const r = e.getBoundingClientRect(); paint(r.left, r.top, r.right, r.bottom); return; }
    // A coloured panel, card or button is a drawn figure; a full-bleed band (over 60% of the screen) is flat ground.
    const cs = getComputedStyle(e), r0 = e.getBoundingClientRect();
    const bg = /rgba?\(([^)]+)\)/.exec(cs.backgroundColor);
    const solid = bg && (bg[1].split(/[ ,\/]+/).length < 4 || +bg[1].split(/[ ,\/]+/)[3] > 0.1);
    if ((solid || /url\(/.test(cs.backgroundImage)) && r0.width >= 40 && r0.height >= 24 && r0.width * r0.height <= W * H * 0.6 && e !== document.body) paint(r0.left, r0.top, r0.right, r0.bottom);
    [].slice.call(e.childNodes).filter((n) => n.nodeType === 3 && n.textContent.trim()).forEach((n) => {
      const rg = document.createRange(); rg.selectNodeContents(n);
      [].slice.call(rg.getClientRects()).forEach((r) => paint(r.left, r.top, r.right, r.bottom));
    });
  });
  let covered = 0;
  for (let i = 0; i < grid.length; i++) covered += grid[i];
  let gap = 0, run = 0;
  for (let y = 0; y < rows; y++) { let any = false; for (let x = 0; x < cols; x++) if (grid[y * cols + x]) { any = true; break; } run = any ? 0 : run + 1; gap = Math.max(gap, run); }

  // The hero: the section that holds the first h1, else the first section after the header.
  const h1 = document.querySelector('h1');
  const hero = (h1 && (h1.closest('section') || h1.closest('main > *'))) || document.querySelector('main > section, body > section');
  const media = hero ? [].slice.call(hero.querySelectorAll('img,video,canvas,svg,picture')).filter((e) => !inSvg(e) && !e.closest('header,nav,footer') && shown(e)) : [];
  const area = (e) => { const r = e.getBoundingClientRect(); return r.width * r.height; };
  const big = media.filter((e) => { const r = e.getBoundingClientRect(); return r.width >= 120 && r.height >= 80; }).sort((a, b) => area(b) - area(a))[0];
  let visual = null;
  if (big) {
    const r = big.getBoundingClientRect();
    const seen = Math.max(0, Math.min(r.bottom, H) - Math.max(r.top, 0));
    visual = { selector: label(big), kind: big.tagName.toLowerCase(), top: Math.round(r.top), height: Math.round(r.height), visibleShare: Math.round((seen / r.height) * 100) / 100 };
  }

  // The hero photo: the largest raster image of the hero. split = text sits beside it, in its row.
  const photos = media.filter((e) => /^(img|video|picture)$/i.test(e.tagName) && e.getBoundingClientRect().width >= 160 && e.getBoundingClientRect().height >= 100)
    .sort((a, b) => area(b) - area(a));
  let photo = null;
  if (photos[0]) {
    const p = photos[0], r = p.getBoundingClientRect();
    const beside = [].slice.call(hero.querySelectorAll('h1,h2,p,a,span,div')).some((e) => {
      if (p.contains(e) || e.contains(p) || !shown(e)) return false;
      if (![].slice.call(e.childNodes).some((n) => n.nodeType === 3 && n.textContent.trim())) return false;
      const q = e.getBoundingClientRect();
      return q.bottom > r.top + 8 && q.top < r.bottom - 8 && (q.right <= r.left + 2 || q.left >= r.right - 2);
    });
    const img = p.tagName === 'IMG' ? p : p.querySelector('img');
    photo = { selector: label(p), widthShare: Math.round((r.width / W) * 100) / 100, split: beside, naturalWidth: img ? img.naturalWidth : 0 };
  }

  // Leftover strip: a full-width, nearly empty band in or right after the header (under 24
  // words, no links except tel: ones, no heading, media or nav), that is not the hero.
  const header = document.querySelector('header');
  let strip = null;
  if (header) {
    const cands = [].slice.call(header.children).slice(1).concat(header.nextElementSibling ? [header.nextElementSibling] : []);
    cands.forEach((e) => {
      if (strip || !shown(e) || (hero && (e === hero || e.contains(hero)))) return;
      const r = e.getBoundingClientRect();
      const words = (e.innerText || '').trim().split(/\s+/).filter(Boolean).length;
      const links = [].slice.call(e.querySelectorAll('a[href]')).filter((a) => !/^tel:/i.test(a.getAttribute('href')));
      const rich = e.querySelector('h1,h2,h3,nav,img,video,svg,form,input');
      if (r.width >= W * 0.95 && r.height >= 24 && words < 24 && !links.length && !rich && !e.querySelector('main,section')) strip = { selector: label(e), words };
    });
  }
  return { coverage: Math.round((covered / grid.length) * 1000) / 1000, maxGap: gap * CELL, visual, photo, strip };
})()`

// In-page measuring scripts, run by Runtime.evaluate (the backend has no DOM typings,
// so they are strings). String.raw keeps the regex backslashes as written.

// One measuring pass at the current viewport. Returns a CellReport without width and scheme.
export const MEASURE_JS = String.raw`(async () => {
  const parse = (c) => {
    let m = /rgba?\(([^)]+)\)/.exec(c);
    if (m) { const p = m[1].split(/[ ,\/]+/).filter(Boolean).map(Number); return [p[0], p[1], p[2], p.length > 3 ? p[3] : 1]; }
    m = /color\(srgb ([^)]+)\)/.exec(c);
    if (m) { const p = m[1].split(/[ \/]+/).map(Number); return [p[0] * 255, p[1] * 255, p[2] * 255, p.length > 3 ? p[3] : 1]; }
    return null;
  };
  const lum = (c) => { const a = c.slice(0, 3).map((v) => { v /= 255; return v <= .03928 ? v / 12.92 : Math.pow((v + .055) / 1.055, 2.4); }); return .2126 * a[0] + .7152 * a[1] + .0722 * a[2]; };
  const label = (e) => e.tagName.toLowerCase() + (e.id ? '#' + e.id : '') + [].slice.call(e.classList, 0, 2).map((c) => '.' + c).join('');
  // Walks up for the first opaque background. A photo behind the text means the ratio cannot be measured.
  const backdrop = (el) => {
    for (let e = el; e; e = e.parentElement) {
      const cs = getComputedStyle(e);
      if (/url\(/.test(cs.backgroundImage)) return null;
      const c = parse(cs.backgroundColor);
      if (c && c[3] > .9) return c;
    }
    return [255, 255, 255, 1];
  };
  const opacityOf = (el) => { let o = 1; for (let e = el; e; e = e.parentElement) o *= parseFloat(getComputedStyle(e).opacity); return o; };
  const visible = (e) => { const r = e.getBoundingClientRect(); const cs = getComputedStyle(e); return r.width > 2 && r.height > 2 && cs.visibility === 'visible' && cs.display !== 'none'; };

  const imgs = [].slice.call(document.images);
  imgs.forEach((i) => { i.loading = 'eager'; });
  await Promise.race([
    Promise.all(imgs.map((i) => i.complete ? 0 : new Promise((r) => { i.onload = r; i.onerror = r; }))),
    new Promise((r) => setTimeout(r, 3000)),
  ]);
  if (document.fonts && document.fonts.ready) await Promise.race([document.fonts.ready, new Promise((r) => setTimeout(r, 2500))]);

  const de = document.documentElement;
  const out = { overflowPx: Math.max(0, de.scrollWidth - de.clientWidth), overflowCulprits: [], tapFails: [], contrastFails: [], minContrast: 21, h1: { count: 0, aboveFold: true }, brokenImages: [] };

  if (out.overflowPx > 1) {
    const clipped = (e) => { for (let a = e.parentElement; a && a !== document.body; a = a.parentElement) { if (/hidden|clip|auto|scroll/.test(getComputedStyle(a).overflowX)) return true; } return false; };
    out.overflowCulprits = [].slice.call(document.body.querySelectorAll('*'))
      .map((e) => ({ e, r: e.getBoundingClientRect() }))
      .filter((x) => x.r.width > 0 && x.r.right > de.clientWidth + 1 && !clipped(x.e))
      .sort((a, b) => b.r.right - a.r.right).slice(0, 3).map((x) => label(x.e) + ' right=' + Math.round(x.r.right) + 'px');
  }

  const taps = 'a[href],button,[role=button],summary,select,input:not([type=hidden]):not([type=checkbox]):not([type=radio])';
  [].slice.call(document.querySelectorAll(taps)).forEach((e) => {
    if (!visible(e) || e.closest('p')) return;
    const r = e.getBoundingClientRect();
    const side = Math.min(r.width, r.height);
    if (side < 44) out.tapFails.push({ selector: label(e), value: Math.round(side) });
  });

  [].slice.call(document.querySelectorAll('body *')).forEach((e) => {
    if (/^(script|style|noscript|svg|path)$/i.test(e.tagName)) return;
    const own = [].slice.call(e.childNodes).some((n) => n.nodeType === 3 && n.textContent.trim());
    if (!own || !visible(e)) return;
    const cs = getComputedStyle(e);
    const fg = parse(cs.color);
    const bg = backdrop(e);
    if (!fg || !bg) return;
    const op = opacityOf(e);
    const mix = [0, 1, 2].map((k) => fg[k] * op + bg[k] * (1 - op));
    const big = parseFloat(cs.fontSize) >= 24 || (parseFloat(cs.fontSize) >= 18.66 && +cs.fontWeight >= 700);
    const l1 = lum(mix) + .05, l2 = lum(bg) + .05;
    const ratio = Math.max(l1, l2) / Math.min(l1, l2);
    out.minContrast = Math.min(out.minContrast, ratio);
    if (ratio < (big ? 3 : 4.5)) out.contrastFails.push({ selector: label(e), value: Math.round(ratio * 10) / 10 });
  });

  const h1s = [].slice.call(document.querySelectorAll('h1'));
  out.h1.count = h1s.length;
  if (h1s[0]) { const r = h1s[0].getBoundingClientRect(); out.h1.aboveFold = r.top >= 0 && r.bottom <= window.innerHeight; }
  // C7b: a lazy image far below the fold has not been requested yet (complete is false); that is not a broken
  // image. Broken = a finished request with no pixels, or an eager image still not loaded after the wait.
  out.brokenImages = imgs.filter((i) => i.getAttribute('src') && (i.complete ? i.naturalWidth === 0 : i.loading !== 'lazy')).map((i) => i.getAttribute('src'));
  out.fontErrors = document.fonts ? [].slice.call(document.fonts).filter((f) => f.status === 'error').map((f) => f.family) : [];
  return out;
})()`

export const PRESENT_INTERACTIONS_JS = `[...new Set([...document.querySelectorAll('[data-ix]')].map((e) => e.getAttribute('data-ix')))]`
export const FORM_COUNT_JS = 'document.forms.length'

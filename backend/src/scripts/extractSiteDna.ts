import fs from 'node:fs'
import path from 'node:path'
import { LocalRenderer } from '../pitch/qa/localRenderer'

// Reads a live page by code and writes a compact "design DNA" a model can use as context: sections, type, colours,
// buttons, overlays, and the animations that actually run while scrolling. No model is involved.
//   npx tsx src/scripts/extractSiteDna.ts <saved-home.html> <baseUrl> <outDir>

export const DNA_JS = String.raw`(async () => {
  const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
  const W = innerWidth;
  const short = (e) => { if (!e || !e.tagName) return '?'; const cl = [...e.classList].filter((c) => !/^(elementor-element-[a-z0-9]+|elementor-\d+|e-\d+)$/.test(c)).slice(0, 2).join('.'); return e.tagName.toLowerCase() + (e.id && e.id.length < 24 ? '#' + e.id : '') + (cl ? '.' + cl : ''); };
  const vis = (e) => { const r = e.getBoundingClientRect(); const cs = getComputedStyle(e); return r.width > 1 && r.height > 1 && cs.display !== 'none' && cs.visibility !== 'hidden'; };
  const css = (e, p) => getComputedStyle(e)[p];
  const ff = (e) => css(e, 'fontFamily').split(',')[0].replace(/["']/g, '').trim();

  // 1. scroll the page the way a visitor would and record every animation the browser reports
  const anims = new Map(), added = new Map();
  const mo = new MutationObserver((ms) => { for (const m of ms) { const t = m.target; const old = (m.oldValue || '').split(/\s+/); const add = [...t.classList].filter((c) => !old.includes(c) && /animated|fade|slide|zoom|bounce|reveal|in-view|visible|swiper-slide-active/i.test(c)); if (add.length) { const k = add.join(' '); added.set(k, (added.get(k) || 0) + 1); } } });
  mo.observe(document.documentElement, { attributes: true, attributeOldValue: true, subtree: true, attributeFilter: ['class'] });
  const grab = () => { for (const a of document.getAnimations()) { const ef = a.effect; const t = ef && ef.target; if (!t) continue; const tm = ef.getTiming(); const name = a.animationName || a.transitionProperty || 'anim'; const key = name + '|' + short(t); if (anims.has(key)) continue; let kf = []; try { kf = ef.getKeyframes().slice(0, 4).map((k) => { const o = {}; for (const [p, v] of Object.entries(k)) if (!['offset', 'easing', 'composite', 'computedOffset'].includes(p)) o[p] = String(v).slice(0, 36); return o; }); } catch (e) {} anims.set(key, { kind: a.constructor.name, name, target: short(t), duration: tm.duration, delay: tm.delay, easing: tm.easing, iterations: tm.iterations, keyframes: kf }); } };
  const H = document.documentElement.scrollHeight;
  for (let y = 0; y <= H; y += 450) { scrollTo(0, y); await sleep(380); grab(); }
  scrollTo(0, 0); await sleep(300);
  mo.disconnect();

  // 2. sections: descend through wrappers until the page splits into full-width blocks
  // outermost full-width bands from the top, each at most 1700px tall, not overlapping the previous one
  const cands = [...document.querySelectorAll('body *')].map((e) => ({ e, r: e.getBoundingClientRect() })).filter((c) => c.r.width >= W * 0.9 && c.r.height >= 200 && c.r.height <= 1700 && css(c.e, 'display') !== 'none').map((c) => ({ e: c.e, top: c.r.top + scrollY, h: c.r.height })).sort((a, b) => a.top - b.top || b.h - a.h);
  const secs = []; let lastBottom = -1;
  for (const c of cands) { if (c.top >= lastBottom - 20) { secs.push(c.e); lastBottom = c.top + c.h; } }
  const hdr = document.querySelector('header, [role=banner], .elementor-location-header');
  const describe = (s) => {
    const r = s.getBoundingClientRect();
    const heads = [...s.querySelectorAll('h1,h2,h3')].filter(vis).slice(0, 3).map((h) => ({ tag: h.tagName.toLowerCase(), text: h.textContent.replace(/\s+/g, ' ').trim().slice(0, 70), font: ff(h), size: css(h, 'fontSize'), weight: css(h, 'fontWeight'), spacing: css(h, 'letterSpacing'), transform: css(h, 'textTransform'), color: css(h, 'color'), align: css(h, 'textAlign') }));
    const p = [...s.querySelectorAll('p')].find(vis);
    const btns = [...s.querySelectorAll('a,button')].filter((b) => vis(b) && b.textContent.trim().length > 1 && b.textContent.trim().length < 32 && (/btn|button/i.test(b.className) || css(b, 'backgroundColor') !== 'rgba(0, 0, 0, 0)')).slice(0, 3).map((b) => ({ text: b.textContent.replace(/\s+/g, ' ').trim(), bg: css(b, 'backgroundColor'), color: css(b, 'color'), radius: css(b, 'borderRadius'), size: css(b, 'fontSize'), pad: css(b, 'padding') }));
    const overlays = [];
    for (const el of [s, ...s.querySelectorAll('[class*=overlay],[class*=shape]')].slice(0, 6)) for (const ps of [null, '::before', '::after']) { const c = ps ? getComputedStyle(el, ps) : getComputedStyle(el); const bg = c.backgroundColor, bi = c.backgroundImage; if ((bg !== 'rgba(0, 0, 0, 0)' && ps) || (bi !== 'none' && /gradient/.test(bi))) overlays.push({ el: short(el) + (ps || ''), bg: bg, image: bi.slice(0, 90), opacity: c.opacity }); }
    let layout = null;
    const stack = [s]; let depth = 0;
    while (stack.length && !layout && depth < 400) { const d = stack.shift(); depth++; const cs = getComputedStyle(d); if ((cs.display === 'grid' || cs.display === 'flex') && cs.flexDirection !== 'column') { const kids = [...d.children].filter(vis); if (kids.length >= 2 && kids.length <= 6) { const rs = kids.map((k) => k.getBoundingClientRect()); if (new Set(rs.map((q) => Math.round(q.left / 20))).size === kids.length) layout = { type: cs.display, columns: kids.length, widths: rs.map((q) => Math.round((q.width / r.width) * 100) + '%') }; } } stack.push(...[...d.children].slice(0, 12)); }
    return { id: short(s), top: Math.round(r.top + scrollY), height: Math.round(r.height), bg: css(s, 'backgroundColor'), bgImage: css(s, 'backgroundImage').slice(0, 80), padding: css(s, 'padding'), headings: heads, para: p ? { size: css(p, 'fontSize'), color: css(p, 'color'), font: ff(p) } : null, buttons: btns, images: s.querySelectorAll('img').length, videos: s.querySelectorAll('video').length, overlays: overlays.slice(0, 3), layout, sample: s.textContent.replace(/\s+/g, ' ').trim().slice(0, 110) };
  };
  const sections = secs.map(describe);

  // 3. libraries, sliders, scroll effects declared in markup
  const libs = ['gsap', 'ScrollTrigger', 'Swiper', 'AOS', 'WOW', 'jQuery', 'Lenis', 'LocomotiveScroll', 'THREE', 'lottie', 'elementorFrontend', 'Splide'].filter((k) => window[k]);
  const sliders = [...document.querySelectorAll('.swiper, .swiper-container')].slice(0, 6).map((e) => ({ el: short(e), autoplay: !!(e.swiper && e.swiper.params && e.swiper.params.autoplay), effect: e.swiper && e.swiper.params ? e.swiper.params.effect : null, perView: e.swiper && e.swiper.params ? e.swiper.params.slidesPerView : null, loop: !!(e.swiper && e.swiper.params && e.swiper.params.loop), slides: e.querySelectorAll('.swiper-slide').length, sample: e.textContent.replace(/\s+/g, ' ').trim().slice(0, 60) }));
  const fx = new Map();
  for (const e of document.querySelectorAll('[data-settings*="motion_fx"]')) { try { const o = JSON.parse(e.getAttribute('data-settings')); for (const [k, v] of Object.entries(o)) if (/^motion_fx_(scrolling|mouse|devices)|scale_effect|translate_y_effect|opacity_effect|blur_effect|rotate_effect/.test(k) && v === 'yes') fx.set(k, (fx.get(k) || 0) + 1); } catch (e2) {} }
  const sticky = [...document.querySelectorAll('*')].filter((e) => /fixed|sticky/.test(css(e, 'position')) && vis(e) && e.getBoundingClientRect().height > 30 && e.getBoundingClientRect().height < 400).slice(0, 5).map((e) => short(e) + ' ' + css(e, 'position'));
  const header = hdr ? { el: short(hdr), height: Math.round(hdr.getBoundingClientRect().height), bg: css(hdr, 'backgroundColor'), links: [...hdr.querySelectorAll('a')].filter(vis).map((a) => a.textContent.replace(/\s+/g, ' ').trim()).filter((t) => t && t.length < 24).slice(0, 12), logoImg: !!hdr.querySelector('img') } : null;

  // 4. cleaned markup of the hero for structure
  let heroHtml = '';
  if (secs[0]) {
    const c = secs[0].cloneNode(true);
    c.querySelectorAll('script,style,svg,noscript,iframe,link,picture source').forEach((n) => n.remove());
    for (const el of [c, ...c.querySelectorAll('*')]) {
      const keep = {};
      for (const a of [...el.attributes]) { if (['class', 'id', 'href', 'src', 'alt', 'style'].includes(a.name)) keep[a.name] = a.value; if (a.name === 'data-settings' && /animation|motion_fx/.test(a.value)) keep[a.name] = a.value.slice(0, 240); }
      for (const a of [...el.attributes]) el.removeAttribute(a.name);
      if (keep.class) keep.class = keep.class.split(/\s+/).filter((x) => !/^(elementor-element-[a-z0-9]+|elementor-\d+|e-\d+|elementor-widget-|elementor-top-)/.test(x)).join(' ');
      if (keep.id && /^[a-z0-9]{6,8}$/.test(keep.id)) delete keep.id;
      if (keep.src && keep.src.length > 140) keep.src = keep.src.slice(0, 140);
      for (const [k, v] of Object.entries(keep)) if (v) el.setAttribute(k, v);
    }
    heroHtml = c.outerHTML.replace(/\s+/g, ' ').slice(0, 5500);
  }
  return { vw: W, docHeight: H, title: document.title, fonts: [...new Set([...document.fonts].map((f) => f.family.replace(/["']/g, '')))].slice(0, 8), libs, header, sections, animations: [...anims.values()].slice(0, 40), classesAddedOnScroll: [...added.entries()].map(([k, n]) => k + ' x' + n).slice(0, 12), sliders, scrollEffects: [...fx.entries()].map(([k, n]) => k + ' x' + n), sticky, heroHtml };
})()`

type Any = Record<string, any>

export function md(d: Any): string {
  const L: string[] = []
  L.push(`# Design DNA of the page to beat (extracted by code from the live page at ${d.vw}px; ${d.docHeight}px tall)`)
  L.push(`Title: ${d.title}. Fonts loaded: ${d.fonts.join(', ')}. JS libraries present: ${d.libs.join(', ') || 'none'}.`)
  if (d.header) L.push(`Header: ${d.header.height}px tall, background ${d.header.bg}, ${d.header.logoImg ? 'logo image' : 'text logo'}, links: ${d.header.links.join(' | ')}. Fixed or sticky elements: ${d.sticky.join('; ') || 'none'}.`)
  L.push('\n## Sections, top to bottom')
  d.sections.forEach((s: Any, i: number) => {
    L.push(`${i + 1}. ${s.id} at y ${s.top}, ${s.height}px tall. Background ${s.bg}${s.bgImage !== 'none' ? ` + image ${s.bgImage}` : ''}. ${s.images} images, ${s.videos} videos. ${s.layout ? `Layout ${s.layout.type}, ${s.layout.columns} columns (${s.layout.widths.join(' / ')}).` : 'Stacked layout.'}`)
    for (const h of s.headings) L.push(`   ${h.tag} "${h.text}": ${h.font} ${h.size} weight ${h.weight}, tracking ${h.spacing}, ${h.transform}, ${h.align}, colour ${h.color}`)
    if (s.para) L.push(`   body text: ${s.para.font} ${s.para.size}, colour ${s.para.color}`)
    for (const b of s.buttons) L.push(`   button "${b.text}": bg ${b.bg}, text ${b.color}, radius ${b.radius}, ${b.size}, padding ${b.pad}`)
    for (const o of s.overlays) L.push(`   overlay ${o.el}: ${o.bg}${o.image !== 'none' ? ' ' + o.image : ''} opacity ${o.opacity}`)
  })
  L.push('\n## Animations that actually ran while scrolling (the browser\'s own list)')
  for (const a of d.animations) L.push(`- ${a.kind} "${a.name}" on ${a.target}: ${a.duration}ms, delay ${a.delay}, ${a.easing}${a.iterations === Infinity ? ', loops' : ''}; ${JSON.stringify(a.keyframes)}`)
  L.push(`Classes added on scroll: ${d.classesAddedOnScroll.join('; ') || 'none'}.`)
  L.push(`Sliders: ${d.sliders.length ? JSON.stringify(d.sliders) : 'none'}.`)
  L.push(`Scroll effects declared in markup: ${d.scrollEffects.join('; ') || 'none'}.`)
  L.push('\n## Hero markup (cleaned: scripts, svg and builder ids removed)')
  L.push(d.heroHtml)
  return L.join('\n')
}

async function main(): Promise<void> {
  const [file, base, outDir] = process.argv.slice(2)
  if (!file || !base || !outDir) { console.log('usage: extractSiteDna.ts <saved-home.html> <baseUrl> <outDir>'); process.exit(1) }
  fs.mkdirSync(outDir, { recursive: true })
  const html = fs.readFileSync(file, 'utf8').replace(/<head([^>]*)>/i, `<head$1><base href="${base}">`)
  const r = new LocalRenderer()
  try {
    const dna = await r.probe<Any>(html, 1440, DNA_JS, 'light', false)
    fs.writeFileSync(path.join(outDir, 'dna.json'), JSON.stringify(dna, null, 2))
    const text = md(dna)
    fs.writeFileSync(path.join(outDir, 'dna.md'), text)
    console.log(`dna.md: ${text.length} chars (about ${Math.round(text.length / 3.6)} tokens); ${dna.sections.length} sections; ${dna.animations.length} animations; libs ${dna.libs.join(',')}`)
  } finally { r.close() }
}
if (require.main === module) main().catch(e => { console.error('failed:', e instanceof Error ? e.message : e); process.exit(1) })

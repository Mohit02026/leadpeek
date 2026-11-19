// In-page probe for the motion a live page uses: animation libraries and what they are animating, scroll-revealed
// effects that write inline styles (WOW.js, AOS and similar), sliders and custom cursors. No model is involved.
//
// The library detectors (GSAP tweens and ScrollTrigger, Lottie, WebGL, smooth-scroll, Framer, cursors, page transitions)
// are adapted from mcp-animation-inspector, MIT licence, (c) Ak0096, https://github.com/Ak0096/mcp-animation-inspector
// (commit fa10707). The licence text is in vendor/mcp-animation-inspector/LICENSE. The scroll-time style-write sampler,
// the reveal-library checks and the slider checks are our own.

export const MOTION_LIBS_JS = String.raw`(async () => {
  const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
  const short = (e) => { if (!e || !e.tagName) return '?'; const cl = [...e.classList].filter((c) => !/^(elementor-element-[a-z0-9]+|elementor-\d+|e-\d+|wow|animated)$/.test(c)).slice(0, 2).join('.'); return e.tagName.toLowerCase() + (e.id && !/^\d/.test(e.id) && e.id.length < 24 ? '#' + e.id : '') + (cl ? '.' + cl : ''); };
  const W = window;

  // style and class writes while the page is scrolled like a visitor would
  const writes = new Map();
  const mo = new MutationObserver((ms) => {
    for (const m of ms) {
      const t = m.target; if (!t.tagName) continue;
      let what = '';
      if (m.attributeName === 'style') {
        const now = t.getAttribute('style') || '', old = m.oldValue || '';
        const props = ['animation-name', 'animation', 'transform', 'opacity', 'visibility', 'transition'].filter((p) => new RegExp('(^|;|\\s)' + p + '\\s*:').test(now) && now !== old);
        what = props.map((p) => 'style:' + p).join(',');
      } else if (m.attributeName === 'class') {
        const old = (m.oldValue || '').split(/\s+/);
        const add = [...t.classList].filter((c) => !old.includes(c) && /animated|fade|slide|zoom|bounce|reveal|aos-animate|in-view|inview|is-visible|visible|active|show/i.test(c));
        what = add.length ? 'class:' + add.slice(0, 3).join(' ') : '';
      }
      if (!what) continue;
      const key = what + ' on ' + short(t);
      writes.set(key, (writes.get(key) || 0) + 1);
    }
  });
  mo.observe(document.documentElement, { attributes: true, attributeOldValue: true, subtree: true, attributeFilter: ['style', 'class'] });
  const H = document.documentElement.scrollHeight;
  for (let y = 0; y <= H; y += 400) { scrollTo(0, y); await sleep(320); }
  scrollTo(0, 0); await sleep(250);
  mo.disconnect();

  const libs = {};
  // GSAP and ScrollTrigger: read the live timeline
  if (W.gsap && W.gsap.globalTimeline) {
    const tw = [];
    try { for (const t of W.gsap.globalTimeline.getChildren(true, true, false)) for (const el of t.targets()) { if (!(el instanceof Element)) continue; tw.push({ el: short(el), props: t.vars ? Object.keys(t.vars).filter((k) => !['duration', 'delay', 'ease', 'onComplete', 'onStart', 'stagger'].includes(k)).slice(0, 6) : [], duration: t.duration() }); } } catch (e) {}
    libs.gsap = { version: W.gsap.version, tweens: tw.slice(0, 25), tweenCount: tw.length };
    if (W.ScrollTrigger) { try { libs.gsap.scrollTriggers = W.ScrollTrigger.getAll().filter((s) => s.trigger).slice(0, 25).map((s) => ({ el: short(s.trigger), start: s.start, end: s.end })); } catch (e) {} }
  }
  if (W.lottie || W.bodymovin || document.querySelector('lottie-player, dotlottie-player')) libs.lottie = { players: document.querySelectorAll('lottie-player, dotlottie-player').length, global: !!(W.lottie || W.bodymovin) };
  const canv = [...document.querySelectorAll('canvas')].filter((c) => c.width > 1 && c.height > 1);
  if (W.THREE || W.PIXI || W.BABYLON || W.p5 || canv.length) libs.canvas = { engine: ['THREE', 'PIXI', 'BABYLON', 'p5'].filter((k) => W[k]).join(',') || 'unknown', canvases: canv.length, sizes: canv.slice(0, 3).map((c) => c.width + 'x' + c.height) };
  const smooth = [W.__lenis || W.lenis ? 'Lenis' : '', W.LocomotiveScroll || document.querySelector('[data-scroll-container]') ? 'Locomotive' : '', document.querySelector('[data-lenis-prevent]') ? 'Lenis(attr)' : ''].filter(Boolean);
  if (smooth.length) libs.smoothScroll = smooth;
  if (document.querySelector('[data-framer-component-type], [data-motion]') || W.__framer_importFromPackage) libs.framer = true;
  const cursorEls = [...document.querySelectorAll('[class*="cursor" i], [id*="cursor" i]')].filter((e) => /fixed|absolute/.test(getComputedStyle(e).position));
  if (getComputedStyle(document.body).cursor === 'none' || getComputedStyle(document.documentElement).cursor === 'none' || cursorEls.length) libs.customCursor = true;
  const pt = [W.barba || document.querySelector('[data-barba]') ? 'Barba' : '', W.swup || document.querySelector('[data-swup]') ? 'Swup' : ''].filter(Boolean);
  try { if ([...document.styleSheets].some((s) => { try { return [...s.cssRules].some((r) => r.cssText.includes('@view-transition') || r.cssText.includes('view-transition-name')); } catch (e) { return false; } })) pt.push('ViewTransitions(css)'); } catch (e) {}
  if (pt.length) libs.pageTransitions = pt;

  // our own checks: reveal libraries and sliders
  const reveal = [];
  if (W.WOW || document.querySelector('.wow, [data-wow-delay], [data-wow-duration]')) reveal.push('WOW.js (' + document.querySelectorAll('.wow, [data-wow-delay]').length + ' elements)');
  if (W.AOS || document.querySelector('[data-aos]')) reveal.push('AOS (' + document.querySelectorAll('[data-aos]').length + ' elements, e.g. ' + [...new Set([...document.querySelectorAll('[data-aos]')].slice(0, 20).map((e) => e.getAttribute('data-aos')))].slice(0, 4).join('/') + ')');
  if (W.ScrollReveal || document.querySelector('[data-sr-id]')) reveal.push('ScrollReveal');
  if (document.querySelector('.animate__animated, .animated')) reveal.push('Animate.css (' + document.querySelectorAll('.animate__animated, .animated').length + ' elements)');
  if (document.querySelector('[class*="elementor-invisible"], .elementor-invisible')) reveal.push('Elementor entrance animations');
  const sliders = [];
  for (const [name, sel] of [['Swiper', '.swiper, .swiper-container'], ['Slick', '.slick-slider'], ['Flickity', '.flickity-enabled'], ['Splide', '.splide'], ['FlexSlider', '.flexslider'], ['Owl', '.owl-carousel'], ['Glide', '.glide']]) { const n = document.querySelectorAll(sel).length; if (n) sliders.push(name + ' x' + n); }
  const videos = [...document.querySelectorAll('video')].filter((v) => v.autoplay || v.loop).length;
  const vidIframes = [...document.querySelectorAll('iframe')].filter((f) => /vimeo|youtube|wistia/.test(f.src || '')).map((f) => (f.src || '').split('/')[2]);

  return { libs, reveal, sliders, autoplayVideos: videos, videoEmbeds: vidIframes, scrollWrites: [...writes.entries()].map(([k, n]) => k + ' x' + n).slice(0, 25), scrollWriteCount: writes.size };
})()`

export interface MotionLibsProbe {
  libs: Record<string, unknown>
  reveal: string[]
  sliders: string[]
  autoplayVideos: number
  videoEmbeds: string[]
  scrollWrites: string[]
  scrollWriteCount: number
}

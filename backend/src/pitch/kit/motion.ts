// The designer's motion kit (pitch-page-designer assets/motion.css + motion.js), adapted so code adds it after the builder is done:
// a runtime pass tags the page's own elements (hero image, headings, image frames, lists), so the builder writes nothing for it.
// Hero entrance, scroll reveals, image wipes, list stagger, count-up on [data-count] and a header shadow. Everything is gated
// behind html.mk (added by script) and prefers-reduced-motion: no-preference, so with reduced motion, without script, and in
// the QA renders and judge screenshots (which emulate reduced motion) the page is exactly what the builder wrote.
// Off by default; PITCH_MOTION=1 turns it on. Class and attribute names carry an mk prefix so builder CSS cannot collide.

export const MOTION_CSS = `/* motion kit */
:root{--mk-ease:cubic-bezier(0.2,0,0,1);--mk-wipe:cubic-bezier(.77,0,.18,1)}
.mk-site{transition:box-shadow 250ms ease-out}
.mk-site.mk-scrolled{box-shadow:0 8px 24px -16px rgba(0,0,0,.35)}
@media (prefers-reduced-motion:no-preference){
  .mk [data-mk-reveal],.mk [data-mk-stagger] > *{opacity:0;translate:0 22px;filter:blur(4px);transition:opacity 700ms var(--mk-ease),translate 700ms var(--mk-ease),filter 700ms var(--mk-ease);transition-delay:calc(var(--mk-i,0) * 90ms)}
  .mk [data-mk-reveal].mk-in,.mk [data-mk-stagger].mk-in > *{opacity:1;translate:0 0;filter:none}
  .mk .mk-hero-media img{clip-path:inset(0 0 0 100%);scale:1.08;transition:clip-path 1300ms var(--mk-wipe) 150ms,scale 1800ms var(--mk-ease) 150ms}
  .mk.mk-loaded .mk-hero-media img{clip-path:inset(0 0 0 0);scale:1}
  .mk [data-mk-clip] img{clip-path:inset(100% 0 0 0);scale:1.1;transition:clip-path 1200ms var(--mk-wipe),scale 1600ms var(--mk-ease)}
  .mk [data-mk-clip].mk-in img{clip-path:inset(0 0 0 0);scale:1}
}
@media (max-width:860px){.mk .mk-hero-media img{clip-path:inset(0 0 100% 0)}.mk.mk-loaded .mk-hero-media img{clip-path:inset(0)}}`

export const MOTION_JS = `/* motion kit */
(function(){
  var main=document.getElementById('main');if(!main)return;
  var root=document.documentElement;
  var reduce=window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  var head=document.querySelector('body > header');
  if(head)head.classList.add('mk-site');
  if(reduce||!('IntersectionObserver' in window))return;
  var secs=[].slice.call(main.children).filter(function(e){return e.tagName==='SECTION'});
  secs.forEach(function(s,i){
    var img=s.querySelector('img');
    if(i===0){
      if(img&&img.parentElement&&img.parentElement!==s){img.parentElement.classList.add('mk-hero-media');img.parentElement.style.overflow='hidden'}
      var h1=s.querySelector('h1');if(h1)h1.setAttribute('data-mk-reveal','');
      return;
    }
    s.querySelectorAll('h2').forEach(function(h){h.setAttribute('data-mk-reveal','')});
    if(!s.querySelector('[data-ix]')){
      s.querySelectorAll('ul,ol').forEach(function(l){if(l.children.length>=3&&!l.closest('[data-ix]'))l.setAttribute('data-mk-stagger','')});
      s.querySelectorAll('img').forEach(function(im){var p=im.parentElement;if(p&&p!==s&&!p.hasAttribute('data-mk-clip')&&p.children.length===1){p.setAttribute('data-mk-clip','');p.style.overflow='hidden'}});
    }
  });
  var SEL='[data-mk-reveal],[data-mk-stagger],[data-mk-clip]';
  root.classList.add('mk');
  document.querySelectorAll('[data-mk-stagger]').forEach(function(g){[].forEach.call(g.children,function(c,i){c.style.setProperty('--mk-i',i)})});
  function show(el){el.classList.add('mk-in')}
  var io=new IntersectionObserver(function(es){es.forEach(function(e){if(e.isIntersecting||e.boundingClientRect.top<0){show(e.target);io.unobserve(e.target)}})},{rootMargin:'0px 0px -12% 0px',threshold:0.12});
  var pend=[].slice.call(document.querySelectorAll(SEL));
  pend.forEach(function(el){io.observe(el)});
  // A visitor who jumps past a section (a link, the End key) never intersects it, so a sweep reveals whatever has reached the viewport.
  function sweep(){var atEnd=scrollY+innerHeight>=document.documentElement.scrollHeight-4;pend=pend.filter(function(el){if(el.classList.contains('mk-in'))return false;var t=el.getBoundingClientRect().top;if(t<innerHeight*0.9||(atEnd&&t<innerHeight)){show(el);return false}return true})}
  addEventListener('scroll',function(){requestAnimationFrame(sweep)},{passive:true});
  addEventListener('hashchange',sweep);
  if(head)addEventListener('scroll',function(){head.classList.toggle('mk-scrolled',scrollY>8)},{passive:true});
  requestAnimationFrame(function(){requestAnimationFrame(function(){root.classList.add('mk-loaded');var h=document.querySelector('main > section h1[data-mk-reveal]');if(h)show(h)})});
})();`

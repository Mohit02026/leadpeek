// The page's one small script: header rule on scroll, current section in the
// nav, and the brand-tone fallback when a hotlinked photo does not load.
export const FLOOR_SCRIPT = `(function () {
  var top = document.getElementById('top');
  addEventListener('scroll', function () { top.classList.toggle('scrolled', scrollY > 8); }, { passive: true });

  var links = [].slice.call(document.querySelectorAll('.bar nav a'));
  if ('IntersectionObserver' in window && links.length) {
    var io = new IntersectionObserver(function (entries) {
      entries.forEach(function (e) {
        if (!e.isIntersecting) return;
        links.forEach(function (a) { a.removeAttribute('aria-current'); });
        var hit = document.querySelector('.bar nav a[href="#' + e.target.id + '"]');
        if (hit) hit.setAttribute('aria-current', 'true');
      });
    }, { rootMargin: '-40% 0px -55% 0px' });
    [].slice.call(document.querySelectorAll('main section[id]')).forEach(function (s) { io.observe(s); });
  }

  [].slice.call(document.querySelectorAll('img[data-fallback]')).forEach(function (img) {
    var drop = function () { img.remove(); };
    if (img.complete && img.naturalWidth === 0) drop(); else img.addEventListener('error', drop);
  });
})();`

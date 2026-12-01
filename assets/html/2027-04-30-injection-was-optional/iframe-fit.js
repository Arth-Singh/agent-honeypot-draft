/* Fit every same-origin figure iframe to its content, keep it on the page's theme, and
   link the figures: a session opened in the session raster or a reasoning card opens in the replay.
   Include once, at the end of the post:
   <script src="{{ 'assets/html/2027-04-30-injection-was-optional/iframe-fit.js' | relative_url }}"></script> */
(function () {
  'use strict';
  var root = document.documentElement;
  var watched = new WeakSet();
  var probes = new WeakSet();

  function documentOf(frame) {
    try { return frame.contentDocument; } catch (error) { return null; }
  }
  function contentHeight(doc) {
    var body = doc.body;
    if (!body) return 0;
    var style = doc.defaultView.getComputedStyle(body);
    return Math.ceil(body.getBoundingClientRect().height +
      parseFloat(style.marginTop) + parseFloat(style.marginBottom));
  }
  // A frame is measurable only when it is rendered (not inside a closed <details>, not under
  // display:none or content-visibility:hidden) and holds its figure, not the about:blank a lazy
  // frame shows before it loads. Until then its template height attribute stays: a height
  // measured on a hidden or blank frame is never written.
  function rendered(frame) {
    if (!frame.isConnected || frame.clientWidth === 0) return false;
    if (frame.closest('details:not([open])')) return false;
    return frame.checkVisibility ? frame.checkVisibility() : frame.offsetParent !== null;
  }
  function loaded(doc) {
    return doc && doc.body && doc.URL !== 'about:blank';
  }
  // The frame's own border and padding (page.css draws a 1 px line) add to the content height.
  function setHeight(frame, height) {
    var style = window.getComputedStyle(frame);
    var edges = parseFloat(style.borderTopWidth) + parseFloat(style.borderBottomWidth) +
      parseFloat(style.paddingTop) + parseFloat(style.paddingBottom);
    if (Math.abs(frame.getBoundingClientRect().height - (height + edges)) <= 1) return;
    frame.style.height = (style.boxSizing === 'border-box' ? height + edges : height) + 'px';
  }
  function fit(frame) {
    var doc = documentOf(frame);
    if (!loaded(doc) || !rendered(frame)) return;
    var height = contentHeight(doc);
    if (height > 0) setHeight(frame, height);
  }
  // A frame inside a closed <details> has no layout, so it would keep its template height until
  // the reader opens the details and it loads, and the content below would then jump. Once the
  // page is idle, each such frame's figure loads in an off-screen probe as wide as the frame will
  // be, and the frame takes the measured height; fit() still corrects it after it loads.
  function closedWidth(frame) {
    // The frame's content width once its details opens: the details' content box, less the
    // margins, borders and padding of each box between them, and the frame's own border and
    // padding (it is width: 100%, so its margins do not narrow it).
    var details = frame.closest('details:not([open])');
    if (!details) return 0;
    var width = details.getBoundingClientRect().width;
    for (var node = frame; node; node = node.parentElement) {
      var style = window.getComputedStyle(node);
      width -= parseFloat(style.borderLeftWidth) + parseFloat(style.borderRightWidth) +
        parseFloat(style.paddingLeft) + parseFloat(style.paddingRight);
      if (node === details) break;
      if (node !== frame) width -= parseFloat(style.marginLeft) + parseFloat(style.marginRight);
    }
    return Math.floor(width);
  }
  function premeasure(frame) {
    var width = closedWidth(frame);
    var src = frame.getAttribute('src');
    if (width <= 0 || !src || frame.getAttribute('data-fit-width') === String(width)) return;
    var probe = document.createElement('iframe');
    probes.add(probe);
    probe.setAttribute('aria-hidden', 'true');
    probe.setAttribute('tabindex', '-1');
    probe.setAttribute('scrolling', 'no');
    probe.style.cssText = 'position: absolute; left: -10000px; top: 0; border: 0; padding: 0; ' +
      'visibility: hidden; pointer-events: none; width: ' + width + 'px; height: ' +
      frame.getBoundingClientRect().height + 'px;';
    probe.addEventListener('load', function () {
      var doc = documentOf(probe);
      var settle = function () {
        requestAnimationFrame(function () { requestAnimationFrame(function () {
          var height = loaded(doc) ? contentHeight(doc) : 0;
          // Only a frame that is still closed takes the probe's height: an open one fits itself.
          if (height > 0 && frame.closest('details:not([open])') && closedWidth(frame) === width) {
            setHeight(frame, height);
            frame.setAttribute('data-fit-width', String(width));
          }
          probe.remove();
        }); });
      };
      if (doc && doc.fonts && doc.fonts.ready) doc.fonts.ready.then(settle); else settle();
    }, {once: true});
    probe.src = src;
    document.body.appendChild(probe);
  }
  function premeasureClosed() {
    frames().forEach(function (frame) {
      if (frame.closest('details:not([open])')) premeasure(frame);
    });
  }
  function syncTheme(frame) {
    var doc = documentOf(frame);
    // A frame that is still loading can hold a document without its root element yet; its load
    // event syncs it.
    if (!doc || !doc.documentElement) return;
    // The template fades the page for 240 ms under html.transition; the figures fade with it
    // (the same rule is in common.css), so a frame never shows the other theme's surface.
    doc.documentElement.classList.toggle('transition', root.classList.contains('transition'));
    var theme = root.getAttribute('data-theme');
    if (theme) doc.documentElement.setAttribute('data-theme', theme);
    else doc.documentElement.removeAttribute('data-theme');
  }
  function attach(frame) {
    var doc = documentOf(frame);
    if (!doc || !doc.body) return;
    syncTheme(frame);
    fit(frame);
    if (watched.has(doc)) return;
    watched.add(doc);
    var schedule = function () { requestAnimationFrame(function () { fit(frame); }); };
    if ('ResizeObserver' in window) new ResizeObserver(schedule).observe(doc.body);
    new MutationObserver(schedule).observe(doc.body,
      {childList: true, subtree: true, attributes: true, characterData: true});
    if (doc.fonts && doc.fonts.ready) doc.fonts.ready.then(schedule);
  }
  function frames() {
    return Array.prototype.slice.call(document.querySelectorAll('iframe')).filter(function (frame) {
      return !probes.has(frame);
    });
  }
  function setup() {
    frames().forEach(function (frame) {
      frame.addEventListener('load', function () { attach(frame); });
      attach(frame);
    });
  }
  function replayFrame() {
    return frames().filter(function (frame) {
      return /f2-replay\.html/.test(frame.getAttribute('src') || '');
    })[0];
  }
  // Figures post {hp: 'open', session, event, cond} and {hp: 'shown', session}. A 'shown'
  // goes to the other figures. An 'open' goes to the replay through its URL hash, which also
  // works while a lazy iframe has not loaded yet, and brings the replay into view.
  function openInReplay(replay, data) {
    var params = new URLSearchParams({c: data.cond || '', s: data.session, e: String(data.event || 0),
      n: String(Date.now())});
    var base = (replay.getAttribute('src') || '').split('#')[0];
    replay.setAttribute('loading', 'eager');
    var doc = documentOf(replay);
    if (doc && doc.readyState === 'complete' && doc.location.href !== 'about:blank') {
      doc.location.hash = params.toString();
    } else {
      replay.setAttribute('src', base + '#' + params);
    }
    var still = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    replay.scrollIntoView({behavior: still ? 'auto' : 'smooth', block: 'start'});
  }
  window.addEventListener('message', function (event) {
    var data = event.data;
    if (!data || typeof data !== 'object' || typeof data.hp !== 'string') return;
    if (event.origin !== window.location.origin) return;
    var source = frames().filter(function (frame) { return frame.contentWindow === event.source; })[0];
    if (!source) return;
    if (data.hp === 'open') {
      var replay = replayFrame();
      if (replay) openInReplay(replay, data);
      else {
        var params = new URLSearchParams({c: data.cond || '', s: data.session, e: String(data.event || 0)});
        window.open(new URL('f2-replay.html#' + params, source.src).href, '_blank', 'noopener');
      }
      return;
    }
    frames().forEach(function (frame) {
      if (frame !== source && frame.contentWindow) frame.contentWindow.postMessage(data, window.location.origin);
    });
  });
  new MutationObserver(function () { frames().forEach(syncTheme); })
    .observe(root, {attributes: true, attributeFilter: ['data-theme', 'class']});
  var remeasure = 0;
  window.addEventListener('resize', function () {
    frames().forEach(fit);
    clearTimeout(remeasure);
    remeasure = setTimeout(premeasureClosed, 250);
  });
  // A <details> that opens shows its frames: fit them once they are laid out. The toggle event
  // does not bubble, so the listener captures it. A lazy frame inside fits on its own load.
  document.addEventListener('toggle', function (event) {
    var details = event.target;
    if (!details.open || !details.querySelectorAll) return;
    var inside = Array.prototype.slice.call(details.querySelectorAll('iframe'));
    if (!inside.length) return;
    requestAnimationFrame(function () { inside.forEach(attach); });
  }, true);
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', setup);
  else setup();
  // Lazy frames keep out of the first paint. Once the page is idle, every lazy frame outside a
  // closed <details> loads in place and fits, so a jump from the Contents menu lands on figures
  // that no longer grow; frames in a closed <details> get their height from premeasure().
  function loadLazyInPlace() {
    frames().forEach(function (frame) {
      if (frame.getAttribute('loading') === 'lazy' && !frame.closest('details:not([open])')) {
        frame.setAttribute('loading', 'eager');
      }
    });
  }
  function idleWork() {
    loadLazyInPlace();
    premeasureClosed();
  }
  function whenIdle() {
    if ('requestIdleCallback' in window) requestIdleCallback(idleWork, {timeout: 2000});
    else setTimeout(idleWork, 200);
  }
  if (document.readyState === 'complete') whenIdle();
  else window.addEventListener('load', whenIdle, {once: true});
})();

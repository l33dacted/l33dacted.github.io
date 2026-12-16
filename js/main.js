/* L33DACTED — firmware lab
   Motion is driven by anime.js v4 (window.anime, UMD build loaded before this file).
   Everything degrades: without anime or with prefers-reduced-motion the page is simply static. */

(function () {
  'use strict';

  document.addEventListener('DOMContentLoaded', function () {
    initTheme();
    var A = window.anime;
    var html = document.documentElement;
    var reduce = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    var motion = !!(A && A.animate && !reduce && html.classList.contains('anim'));
    if (!motion) html.classList.remove('anim');

    initNavActive();
    initMobileNav();
    initLogoDecode(reduce);
    initCodeBlocks(A, motion);
    initShare(A, motion);
    initTables();
    initLightbox(A, motion);
    initTOC();
    initProgress();

    var page = document.body.getAttribute('data-page') || 'page';
    if (page === 'notfound') {
      var np = document.getElementById('nf-path');
      if (np) np.textContent = window.location.pathname || '/404';
    }

    if (!motion) return;

    if (page === 'notfound') init404(A);

    /* pin the initial hidden state inline so it no longer depends on the .anim class */
    var pinned = $all('[data-reveal]');
    if (pinned.length) A.utils.set(pinned, { opacity: 0 });

    var lazy = initIntro(A, page);
    initScrollReveals(A, lazy);
  });

  /* ------------------------------------------------------------------ helpers */

  function $all(sel, root) { return Array.prototype.slice.call((root || document).querySelectorAll(sel)); }

  /* ------------------------------------------------------------------ wordmark */

  /* The wordmark sits at [REDACTED] and decodes to [L33DACTED] while hovered or
     focused, one character at a time, with the unresolved tail churning through
     glyphs. Leaving reverses the same way. Under prefers-reduced-motion the two
     states still swap, just without the churn. */
  function initLogoDecode(reduce) {
    var logo = document.getElementById('logo');
    var text = logo && logo.querySelector('.logo-text');
    if (!text) return;

    var FROM = logo.getAttribute('data-redacted') || '[REDACTED]';
    var TO = logo.getAttribute('data-revealed') || '[L33DACTED]';
    var NOISE = '!<>-_\\/[]{}=+*^?#01';
    var STEP_MS = 34;          /* one frame of churn */
    var LOCK_EVERY = 2;        /* frames between locking the next character */

    var timer = null;
    var frame = 0;
    var target = FROM;

    function render(locked) {
      var out = '';
      for (var i = 0; i < target.length; i++) {
        if (i < locked) out += target[i];
        else if (target[i] === '[' || target[i] === ']') out += target[i];
        else out += NOISE[(frame * 7 + i * 13) % NOISE.length];
      }
      text.textContent = out;
    }

    function run(next) {
      if (target === next) return;
      target = next;
      if (reduce) { text.textContent = next; return; }
      clearInterval(timer);
      frame = 0;
      timer = setInterval(function () {
        frame += 1;
        var locked = Math.floor(frame / LOCK_EVERY);
        render(locked);
        if (locked >= target.length) {
          clearInterval(timer);
          timer = null;
          text.textContent = target;
        }
      }, STEP_MS);
    }

    logo.addEventListener('mouseenter', function () { run(TO); });
    logo.addEventListener('mouseleave', function () { run(FROM); });
    logo.addEventListener('focus', function () { run(TO); });
    logo.addEventListener('blur', function () { run(FROM); });
    /* a tab switch mid-churn would otherwise leave noise frozen on screen */
    document.addEventListener('visibilitychange', function () {
      if (document.hidden && timer) { clearInterval(timer); timer = null; text.textContent = target; }
    });
  }

  function initTheme() {
    var button = document.getElementById('theme-toggle');
    var root = document.documentElement;
    var themeColor = document.querySelector('meta[name="theme-color"]');
    if (!button) return;

    function apply(theme) {
      var dark = theme === 'dark';
      var label = 'Switch to ' + (dark ? 'light' : 'dark') + ' mode';
      root.setAttribute('data-theme', theme);
      button.setAttribute('aria-label', label);
      button.setAttribute('aria-pressed', String(dark));
      button.title = label;
      /* the browser chrome follows the page ground, which on a post is the desk */
      if (themeColor) themeColor.setAttribute('content', window.getComputedStyle(document.body).backgroundColor || (dark ? '#0b0b0d' : '#ffffff'));
    }

    apply(root.getAttribute('data-theme') || 'light');
    button.addEventListener('click', function () {
      var next = root.getAttribute('data-theme') === 'dark' ? 'light' : 'dark';
      try { localStorage.setItem('l33dacted-theme', next); } catch (e) { /* storage can be disabled */ }
      apply(next);
    });

    if (window.matchMedia) {
      var preference = window.matchMedia('(prefers-color-scheme: dark)');
      var onPreferenceChange = function (event) {
        try { if (localStorage.getItem('l33dacted-theme')) return; } catch (e) { /* use system setting */ }
        apply(event.matches ? 'dark' : 'light');
      };
      if (preference.addEventListener) preference.addEventListener('change', onPreferenceChange);
      else if (preference.addListener) preference.addListener(onPreferenceChange);
    }
  }

  function inViewport(el) {
    var r = el.getBoundingClientRect();
    return r.top < window.innerHeight && r.bottom > 0;
  }

  /* Split the text nodes of a heading into per-character spans.
     Words are wrapped in inline-block spans so line wrapping still happens at word boundaries. */
  function splitChars(el) {
    var chars = [];
    var nodes = Array.prototype.slice.call(el.childNodes);
    nodes.forEach(function (node) {
      if (node.nodeType === 1) { chars.push.apply(chars, splitChars(node)); return; }
      if (node.nodeType !== 3) return;
      var frag = document.createDocumentFragment();
      var parts = node.textContent.split(/(\s+)/);
      parts.forEach(function (part) {
        if (!part) return;
        if (/^\s+$/.test(part)) { frag.appendChild(document.createTextNode(' ')); return; }
        var word = document.createElement('span');
        word.className = 'split-word';
        word.style.display = 'inline-block';
        Array.prototype.forEach.call(part, function (ch) {
          var c = document.createElement('span');
          c.className = 'split-char';
          c.textContent = ch;
          word.appendChild(c);
          chars.push(c);
        });
        frag.appendChild(word);
      });
      el.replaceChild(frag, node);
    });
    return chars;
  }

  /* ------------------------------------------------------------------ typed title */

  /* Strike the title one key at a time. The characters are already laid out and only
     hidden, so nothing reflows while it types. The rhythm is uneven on purpose: a small
     drift per key and a longer beat between words. Returns how long the typing takes. */
  function typeTitle(chars, start) {
    var step = Math.max(13, Math.min(29, 1020 / chars.length));
    var at = start;
    var prevWord = null;
    chars.forEach(function (c, i) {
      var word = c.parentNode;
      // the jitter and the pause between words stay proportional to the step,
      // so a faster cadence does not turn into a flat machine rhythm
      at += step * (1 + (((i * 37) % 15) - 7) / 24)
          + (prevWord && word !== prevWord ? step * 1.15 : 0);
      prevWord = word;
      setTimeout(function () {
        if (i) chars[i - 1].classList.remove('is-caret');
        c.style.opacity = '1';
        c.classList.add('is-caret');
      }, at);
    });
    var last = chars[chars.length - 1];
    setTimeout(function () { last.classList.add('is-resting'); }, at + 60);
    setTimeout(function () { last.classList.remove('is-caret', 'is-resting'); }, at + 1020);
    return at - start + 80;
  }

  /* ------------------------------------------------------------------ regraded marking */

  /* The head marking is regraded in front of the reader: the pen crosses the original
     grade in two passes. What the file became is the stamp's job. The foot marking is
     left alone, it is the same text and sits far below the fold. Returns the duration. */
  function strikeMarking(A, start) {
    var mark = document.querySelector('.marking:not(.marking-foot)');
    if (!mark || !inViewport(mark)) return 0;
    var paths = $all('.marking-strike path', mark);
    if (!paths.length) return 0;

    /* Draw each pen pass by pulling its own length back off the dash offset.
       The length has to be measured on screen, not with getTotalLength(): the strike
       is stretched by preserveAspectRatio="none" and stroked with a non-scaling stroke,
       which makes the dash pattern resolve in screen pixels while getTotalLength()
       reports viewBox units. On a long marking the two differ by a factor of two and
       the line would stop halfway through the word. */
    paths.forEach(function (path, i) {
      var len = Math.ceil(path.getBoundingClientRect().width || path.getTotalLength()) + 24;
      path.style.strokeDasharray = len;
      path.style.strokeDashoffset = len;
      A.animate(path, {
        strokeDashoffset: [len, 0],
        duration: i ? 180 : 220,
        delay: start + i * 120,
        ease: 'outQuad',
        onComplete: function () {
          /* back to a plain solid line, so a later resize cannot reopen the dash gap */
          path.style.strokeDasharray = '';
          path.style.strokeDashoffset = '';
        }
      });
    });
    return 120 + 180;
  }

  /* ------------------------------------------------------------------ intro timeline */

  function initIntro(A, page) {
    var tl = A.createTimeline({ defaults: { ease: 'outCubic', duration: 520 } });
    var stagger = A.stagger;
    var t = 60;
    var lazy = [];

    /* 1. back link on articles */
    var back = document.querySelector('.back-link[data-reveal]');
    if (back) { tl.add(back, { opacity: [0, 1], x: [-8, 0], duration: 380 }, t); t += 60; }

    /* 2. the file is regraded: the original grade is struck through */
    t += strikeMarking(A, t);

    /* 3. title characters */
    var title = document.querySelector('[data-split="title"]');
    if (title) {
      var chars = splitChars(title);
      if (chars.length) {
        A.utils.set(chars, { opacity: 0 });
        if (page === 'post' && inViewport(title)) {
          /* a file's subject line is typed, not faded in */
          t += typeTitle(chars, t);
        } else if (inViewport(title)) {
          tl.add(chars, { opacity: [0, 1], y: [12, 0], duration: 460, delay: stagger(14) }, t);
          t += Math.min(700, 120 + chars.length * 14);
        } else {
          title._chars = chars;
          lazy.push(title);
        }
      }
    }

    /* 4. remaining tagged elements: in view -> timeline, below the fold -> lazy */
    var stamp = document.querySelector('.stamp[data-reveal]');
    var rest = $all('[data-reveal]').filter(function (el) { return el !== back && el !== stamp; });
    var visible = [], entries = [];
    rest.forEach(function (el) {
      if (!inViewport(el)) { lazy.push(el); return; }
      if (el.getAttribute('data-reveal') === 'entry') entries.push(el); else visible.push(el);
    });
    if (visible.length) { tl.add(visible, { opacity: [0, 1], y: [8, 0], delay: stagger(70) }, t); t += 120; }
    if (entries.length) { tl.add(entries, { opacity: [0, 1], x: [-12, 0], duration: 560, delay: stagger(80) }, t); t += 120; }

    /* the stamp is the one struck thing on a released file: it comes down oversized
       and hits after the title has resolved. Its tilt lives in the CSS rotate property,
       so the scale written here does not flatten it. */
    if (stamp) {
      if (inViewport(stamp)) tl.add(stamp, { opacity: [0, 1], scale: [1.45, 1], duration: 260, ease: 'outExpo' }, t + 60);
      else lazy.push(stamp);
    }

    /* 4. article body blocks: first screen staggers in, rest reveal on scroll */
    if (page === 'post' || page === 'page') {
      var blocks = $all('#post-content > *');
      var firstScreen = [];
      blocks.forEach(function (el) { (inViewport(el) ? firstScreen : lazy).push(el); });
      if (firstScreen.length) {
        A.utils.set(firstScreen, { opacity: 0 });
        tl.add(firstScreen, { opacity: [0, 1], y: [10, 0], delay: stagger(55) }, t);
      }
      var toc = document.getElementById('toc-sidebar');
      if (toc) {
        var tocItems = [toc.querySelector('.toc-label')].concat($all('.toc-link', toc)).filter(Boolean);
        A.utils.set(tocItems, { opacity: 0 });
        tl.add(tocItems, { opacity: [0, 1], x: [-6, 0], duration: 380, delay: stagger(30) }, t);
      }
    }

    var pin = lazy.filter(function (el) { return !el._chars; });
    if (pin.length) A.utils.set(pin, { opacity: 0 });
    return lazy;
  }

  /* ------------------------------------------------------------------ scroll reveals */

  function initScrollReveals(A, lazy) {
    if (!lazy.length) return;
    if (!('IntersectionObserver' in window)) {
      A.utils.set(lazy, { opacity: 1 });
      return;
    }
    var io = new IntersectionObserver(function (items) {
      items.forEach(function (item) {
        if (!item.isIntersecting) return;
        io.unobserve(item.target);
        var el = item.target;
        if (el._chars) {
          A.animate(el._chars, { opacity: [0, 1], y: [12, 0], duration: 460, ease: 'outCubic', delay: A.stagger(14) });
          return;
        }
        var isEntry = el.getAttribute('data-reveal') === 'entry';
        A.animate(el, {
          opacity: [0, 1],
          x: isEntry ? [-12, 0] : 0,
          y: isEntry ? 0 : [14, 0],
          duration: 560,
          ease: 'outCubic'
        });
      });
    }, { rootMargin: '0px 0px -8% 0px', threshold: 0.05 });
    lazy.forEach(function (el) { io.observe(el); });
  }

  /* ------------------------------------------------------------------ 404 glitch */

  function init404(A) {
    var a = document.querySelector('.nf-layer-a');
    var b = document.querySelector('.nf-layer-b');
    var main = document.querySelector('.nf-main');
    if (!a || !b || !main) return;
    var r = A.utils.random;

    function burst() {
      var tl = A.createTimeline({ defaults: { ease: 'linear' }, onComplete: schedule });
      tl.add(a, { opacity: [0, 0.85], x: [0, r(-10, -4)], duration: 70 }, 0)
        .add(a, { opacity: 0, x: 0, duration: 50 }, 130)
        .add(b, { opacity: [0, 0.85], x: [0, r(4, 10)], duration: 70 }, 30)
        .add(b, { opacity: 0, x: 0, duration: 50 }, 170)
        .add(main, { x: r(-3, 3), duration: 60 }, 20)
        .add(main, { x: 0, duration: 60 }, 110);
    }
    function schedule() { setTimeout(burst, r(900, 2600)); }
    setTimeout(burst, 500);
  }

  /* ------------------------------------------------------------------ reading progress */

  function initProgress() {
    var bar = document.getElementById('progress-bar');
    if (!bar || document.body.getAttribute('data-page') !== 'post') return;
    var ticking = false;
    function update() {
      ticking = false;
      var doc = document.documentElement;
      var max = doc.scrollHeight - window.innerHeight;
      var p = max > 0 ? Math.min(1, Math.max(0, window.scrollY / max)) : 0;
      bar.style.transform = 'scaleX(' + p.toFixed(4) + ')';
    }
    window.addEventListener('scroll', function () {
      if (!ticking) { ticking = true; requestAnimationFrame(update); }
    }, { passive: true });
    update();
  }

  /* ------------------------------------------------------------------ nav */

  function initNavActive() {
    var path = window.location.pathname;
    $all('.nav-link').forEach(function (link) {
      var href = link.getAttribute('href');
      if (!href) return;
      var isHome = href === '/' && (path === '/' || path === '/index.html');
      var isOther = href !== '/' && path.indexOf(href) === 0;
      if (isHome || isOther) {
        link.classList.add('active');
        link.setAttribute('aria-current', 'page');
      }
    });
  }

  function initMobileNav() {
    var button = document.getElementById('menu-toggle');
    var nav = document.getElementById('site-nav');
    if (!button || !nav) return;
    function setOpen(open) {
      nav.classList.toggle('is-open', open);
      button.setAttribute('aria-expanded', String(open));
    }
    button.addEventListener('click', function () {
      setOpen(button.getAttribute('aria-expanded') !== 'true');
    });
    document.addEventListener('click', function (event) {
      if (!button.contains(event.target) && !nav.contains(event.target)) setOpen(false);
    });
    document.addEventListener('keydown', function (event) {
      if (event.key === 'Escape' && button.getAttribute('aria-expanded') === 'true') {
        setOpen(false);
        button.focus();
      }
    });
    window.addEventListener('resize', function () { if (window.innerWidth > 720) setOpen(false); });
  }

  /* ------------------------------------------------------------------ code blocks */

  /* highlight.js writes the language as a second class: <code class="hljs c"> */
  function codeLanguage(code) {
    if (!code) return '';
    var name = '';
    code.className.split(/\s+/).forEach(function (cls) {
      if (!cls || cls === 'hljs' || cls === 'plaintext' || cls === 'undefined') return;
      if (!name) name = cls.replace(/^(lang|language)-/, '');
    });
    return name;
  }

  function initCodeBlocks(A, motion) {
    $all('.post-content pre').forEach(function (pre) {
      if (pre.closest('.code-block')) return;
      var code = pre.querySelector('code');

      var wrapper = document.createElement('div');
      wrapper.className = 'code-block';

      var head = document.createElement('div');
      head.className = 'code-head';
      var lang = document.createElement('span');
      lang.className = 'code-lang';
      lang.textContent = codeLanguage(code);
      head.appendChild(lang);

      var copyBtn = document.createElement('button');
      copyBtn.className = 'code-copy';
      copyBtn.type = 'button';
      copyBtn.textContent = 'copy';
      copyBtn.setAttribute('aria-label', 'Copy code');
      head.appendChild(copyBtn);

      function flash(label, copied) {
        copyBtn.textContent = label;
        copyBtn.classList.toggle('is-copied', !!copied);
        if (copied && motion) {
          A.animate(copyBtn, { scale: [1, 1.12], duration: 120, ease: 'outQuad',
            onComplete: function () { A.animate(copyBtn, { scale: 1, duration: 200, ease: 'outQuad' }); } });
        }
        setTimeout(function () {
          copyBtn.textContent = 'copy';
          copyBtn.classList.remove('is-copied');
        }, 1400);
      }

      /* select the block as a fallback where the clipboard API is unavailable or refused */
      function selectBlock() {
        try {
          var range = document.createRange();
          range.selectNodeContents(code || pre);
          var selection = window.getSelection();
          selection.removeAllRanges();
          selection.addRange(range);
          flash('selected');
        } catch (e) { /* nothing more to offer */ }
      }

      copyBtn.addEventListener('click', function () {
        var text = code ? code.innerText : pre.innerText;
        if (!navigator.clipboard || !navigator.clipboard.writeText) { selectBlock(); return; }
        navigator.clipboard.writeText(text).then(function () { flash('copied', true); }, selectBlock);
      });

      pre.parentNode.insertBefore(wrapper, pre);
      wrapper.appendChild(head);
      wrapper.appendChild(pre);
    });
  }

  /* ------------------------------------------------------------------ dissemination */

  /* Sharing is a stamp on the cover form and a routing slip that slides out from under
     it. Choosing a channel crosses its box with the pen; copying the link is the one
     action that finishes on the page, so that one gets the slip stamped. The slip is a
     menu and answers to the keyboard like one: arrows move, Escape and a click outside
     close it and hand focus back. The strokes and the stamp are CSS transitions, so
     they still happen, instantly, for a reader who asked for no motion. */
  function initShare(A, motion) {
    $all('.dissem').forEach(function (root) {
      var leak = root.querySelector('.leak');
      var slip = root.querySelector('.slip');
      if (!leak || !slip) return;
      var rows = $all('.slip-row', slip);
      var copyRow = slip.querySelector('.slip-copy');
      var copyName = copyRow && copyRow.querySelector('.slip-name');
      var copyResting = copyName ? copyName.textContent : '';
      var isOpen = false;
      var timers = [];

      function later(fn, ms) { timers.push(setTimeout(fn, ms)); }

      /* a fresh slip every time: no cross, no stamp, the original wording */
      function reset() {
        timers.forEach(clearTimeout);
        timers = [];
        rows.forEach(function (row) { row.classList.remove('is-checked'); });
        slip.classList.remove('is-stamped');
        if (copyName) copyName.textContent = copyResting;
      }

      function open() {
        if (isOpen) return;
        isOpen = true;
        reset();
        slip.hidden = false;
        leak.setAttribute('aria-expanded', 'true');
        if (motion) A.animate(slip, { opacity: [0, 1], translateY: [-14, 0], rotate: [-2, 1.6], duration: 240, ease: 'outCubic' });
        document.addEventListener('keydown', onKey);
        document.addEventListener('click', onOutside, true);
      }

      function close(refocus) {
        if (!isOpen) return;
        isOpen = false;
        leak.setAttribute('aria-expanded', 'false');
        document.removeEventListener('keydown', onKey);
        document.removeEventListener('click', onOutside, true);
        /* hide only once the slip is back under the stamp, otherwise it blinks out mid-slide */
        if (motion) {
          A.animate(slip, { opacity: [1, 0], translateY: [0, -10], duration: 130, ease: 'outQuad',
            onComplete: function () { if (!isOpen) { slip.hidden = true; reset(); } } });
        } else {
          slip.hidden = true;
          reset();
        }
        if (refocus) leak.focus();
      }

      function onKey(e) {
        if (e.key === 'Escape') { close(true); return; }
        if (e.key !== 'ArrowDown' && e.key !== 'ArrowUp') return;
        e.preventDefault();
        var next = rows.indexOf(document.activeElement) + (e.key === 'ArrowDown' ? 1 : -1);
        if (next < 0) next = rows.length - 1;
        if (next >= rows.length) next = 0;
        rows[next].focus();
      }

      function onOutside(e) { if (!root.contains(e.target)) close(false); }

      leak.addEventListener('click', function () {
        if (isOpen) { close(false); return; }
        open();
      });

      rows.forEach(function (row) {
        if (row === copyRow) return;
        /* these two hand the file to a composer in another tab or another program, so
           the page stays put: cross the box, leave it readable for a moment, put it away */
        row.addEventListener('click', function () {
          row.classList.add('is-checked');
          later(function () { close(false); }, 1100);
        });
      });

      if (copyRow) {
        copyRow.addEventListener('click', function () {
          if (copyRow.classList.contains('is-checked')) return;
          function refused() {
            /* the clipboard API is absent over plain http and can be refused outright,
               so say so rather than leaving the reader to wonder whether it took */
            if (copyName) copyName.textContent = 'no access';
            later(function () { if (copyName) copyName.textContent = copyResting; }, 1400);
          }
          var url = copyRow.getAttribute('data-share-url');
          if (!url || !navigator.clipboard || !navigator.clipboard.writeText) { refused(); return; }
          navigator.clipboard.writeText(url).then(function () {
            copyRow.classList.add('is-checked');
            /* the stamp comes down after the pen has finished its second stroke */
            later(function () { slip.classList.add('is-stamped'); }, 300);
            later(function () { close(false); }, 1700);
          }, refused);
        });
      }
    });
  }

  /* ------------------------------------------------------------------ tables */

  function initTables() {
    $all('.post-content table').forEach(function (table) {
      if (table.parentNode.classList.contains('table-wrapper')) return;
      var wrapper = document.createElement('div');
      wrapper.className = 'table-wrapper';
      table.parentNode.insertBefore(wrapper, table);
      wrapper.appendChild(table);
      var hint = document.createElement('p');
      hint.className = 'table-scroll-hint';
      hint.textContent = 'Scroll to see full table \u2192';
      hint.hidden = true;
      wrapper.parentNode.insertBefore(hint, wrapper);
      function updateOverflow() {
        var overflow = wrapper.scrollWidth > wrapper.clientWidth + 1;
        hint.hidden = !overflow;
        wrapper.tabIndex = overflow ? 0 : -1;
        if (overflow) {
          wrapper.setAttribute('role', 'region');
          wrapper.setAttribute('aria-label', 'Scrollable table');
        } else {
          wrapper.removeAttribute('role');
          wrapper.removeAttribute('aria-label');
        }
      }
      requestAnimationFrame(updateOverflow);
      window.addEventListener('resize', updateOverflow);
    });
  }

  /* ------------------------------------------------------------------ lightbox */

  function initLightbox(A, motion) {
    $all('.post-content img').forEach(function (img) {
      if (img.closest('a')) return;
      var button = document.createElement('button');
      button.type = 'button';
      button.className = 'image-zoom';
      button.setAttribute('aria-label', 'Enlarge image: ' + (img.alt || 'article image'));
      img.parentNode.insertBefore(button, img);
      button.appendChild(img);
      button.addEventListener('click', function () {
        openLightbox(A, motion, img.src, img.alt || '', button);
      });
    });
  }

  function openLightbox(A, motion, src, alt, trigger) {
    var overlay = document.createElement('div');
    overlay.className = 'lb-overlay';
    overlay.setAttribute('role', 'dialog');
    overlay.setAttribute('aria-modal', 'true');
    overlay.setAttribute('aria-label', 'Expanded image');
    var imgEl = document.createElement('img');
    imgEl.className = 'lb-img';
    imgEl.src = src;
    imgEl.alt = alt;
    var closeBtn = document.createElement('button');
    closeBtn.className = 'lb-close';
    closeBtn.type = 'button';
    closeBtn.textContent = 'Close';
    overlay.appendChild(imgEl);
    overlay.appendChild(closeBtn);
    document.body.appendChild(overlay);
    var previousOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    closeBtn.focus();

    var BG = 'rgba(6, 7, 8, 0.94)';
    if (motion) {
      A.animate(overlay, { backgroundColor: ['rgba(6, 7, 8, 0)', BG], duration: 220, ease: 'outQuad' });
      A.animate(imgEl, { opacity: [0, 1], scale: [0.96, 1], duration: 260, ease: 'outCubic' });
    } else {
      overlay.style.backgroundColor = BG;
      imgEl.style.opacity = '1';
    }

    var zoomed = false, tx = 0, ty = 0, skipClick = false;

    function clamp(x, y) {
      var maxX = Math.max(0, imgEl.offsetWidth - overlay.clientWidth / 2);
      var maxY = Math.max(0, imgEl.offsetHeight - overlay.clientHeight / 2);
      return { x: Math.max(-maxX, Math.min(maxX, x)), y: Math.max(-maxY, Math.min(maxY, y)) };
    }

    function applyTransform(animated) {
      imgEl.style.transition = animated ? 'transform 0.22s ease' : 'none';
      imgEl.style.transform = zoomed ? 'translate(' + tx + 'px, ' + ty + 'px) scale(2)' : 'scale(1)';
      if (animated) imgEl.style.cursor = zoomed ? 'grab' : 'zoom-in';
    }

    imgEl.addEventListener('click', function (e) {
      e.stopPropagation();
      if (skipClick) { skipClick = false; return; }
      zoomed = !zoomed;
      if (!zoomed) { tx = 0; ty = 0; }
      applyTransform(true);
    });

    imgEl.addEventListener('mousedown', function (e) {
      if (!zoomed) return;
      e.preventDefault();
      var moved = false, ox = e.clientX - tx, oy = e.clientY - ty;
      imgEl.style.cursor = 'grabbing';
      function onMove(e) { moved = true; var c = clamp(e.clientX - ox, e.clientY - oy); tx = c.x; ty = c.y; applyTransform(false); }
      function onUp() {
        window.removeEventListener('mousemove', onMove);
        window.removeEventListener('mouseup', onUp);
        imgEl.style.cursor = 'grab';
        if (moved) skipClick = true;
      }
      window.addEventListener('mousemove', onMove);
      window.addEventListener('mouseup', onUp);
    });

    var t0x, t0y, t0tx, t0ty;
    imgEl.addEventListener('touchstart', function (e) {
      if (!zoomed || e.touches.length !== 1) return;
      t0x = e.touches[0].clientX; t0y = e.touches[0].clientY; t0tx = tx; t0ty = ty;
    }, { passive: true });
    imgEl.addEventListener('touchmove', function (e) {
      if (!zoomed || e.touches.length !== 1) return;
      e.preventDefault();
      var c = clamp(t0tx + e.touches[0].clientX - t0x, t0ty + e.touches[0].clientY - t0y);
      tx = c.x; ty = c.y; applyTransform(false);
    }, { passive: false });

    var closing = false;
    function remove() {
      if (overlay.parentNode) overlay.parentNode.removeChild(overlay);
      document.body.style.overflow = previousOverflow;
      if (trigger && trigger.isConnected) trigger.focus();
    }
    function close() {
      if (closing) return;
      closing = true;
      document.removeEventListener('keydown', onKey);
      if (motion) {
        A.animate(overlay, { opacity: 0, duration: 180, ease: 'outQuad', onComplete: remove });
      } else {
        remove();
      }
    }
    closeBtn.addEventListener('click', close);
    overlay.addEventListener('click', function (e) { if (e.target === overlay) close(); });
    function onKey(e) {
      if (e.key === 'Escape') close();
      if (e.key === 'Tab') { e.preventDefault(); closeBtn.focus(); }
    }
    document.addEventListener('keydown', onKey);
  }

  /* ------------------------------------------------------------------ TOC */

  function initTOC() {
    var tocLinks = $all('.toc-sidebar .toc-link');
    if (!tocLinks.length) return;
    var headings = $all('.post-content h1, .post-content h2, .post-content h3');
    if (!headings.length) return;

    function update() {
      var y = window.scrollY + 120;
      var active = null;
      headings.forEach(function (h) { if (h.getBoundingClientRect().top + window.scrollY <= y) active = h; });
      var id = active ? active.getAttribute('id') : null;
      tocLinks.forEach(function (link) {
        link.classList.toggle('active', !!id && link.getAttribute('href') === '#' + id);
      });
    }
    window.addEventListener('scroll', update, { passive: true });
    update();
  }
})();

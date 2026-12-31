/* ==========================================================
   가로 스크롤 레이아웃 (Horizontal layout)
   - 화면이 충분히 높으면 각 섹션을 화면 높이에 맞는 "칸"으로
     나눠 오른쪽으로 이어 붙입니다. 내용은 그대로, 배치만 바꿉니다.
   - 마우스 휠(세로) → 가로 이동, 키보드 ←→ ↑↓ PageUp/Down Home/End,
     터치 스와이프, 트랙패드 가로 밀기 모두 지원합니다.
   - "동작 줄이기" 설정이면 부드러운 이동·등장 효과를 끕니다.
   - ?layout=v 를 붙이면 기존 세로 페이지로 봅니다.
   ========================================================== */
(function () {
  'use strict';
  var root = document.documentElement;
  var main = document.getElementById('main');
  var footer = document.querySelector('body > footer');
  if (!main) { root.classList.remove('hx-pending'); return; }

  var reduceMotion = false;
  try { reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches; } catch (e) {}
  var forceVertical = false;
  try { forceVertical = new URLSearchParams(location.search).get('layout') === 'v'; } catch (e) {}

  var pristine = main.innerHTML;      // 원래 내용 (다시 배치할 때 출발점)
  var footerHome = footer ? footer.parentNode : null;
  var active = false;                  // 지금 가로 모드인지
  var papersOpen = false;              // "전체 논문" 펼침 상태
  var firstBuild = true;
  var lastW = 0, lastH = 0;

  /* ---------- 칸 나누기 규칙 ---------- */
  // 안을 열어 자식들을 하나씩 칸에 넣을 묶음
  var FLATTEN = '.wrap,.hero-grid,.about-grid,.research-grid,.subgrid,.awards,.methods,.quotes,' +
                '.papers-grid,.projects,.skills,.papers,div.reveal:has(> .research-projects)';
  // 길면 여러 칸으로 이어서 나눌 목록
  var SPLIT = '.t-list,.prose';

  function safeMatches(el, sel) {
    try { return el.matches(sel); } catch (e) {
      // :has() 를 모르는 브라우저
      return el.matches(sel.replace(/,?div\.reveal:has\([^)]*\)\)/, '')) ||
             (sel.indexOf(':has(') > -1 && el.tagName === 'DIV' && el.classList.contains('reveal') &&
              !!el.querySelector(':scope > .research-projects'));
    }
  }

  function flatten(el, out) {
    var kids = Array.prototype.slice.call(el.children);
    for (var i = 0; i < kids.length; i++) {
      if (safeMatches(kids[i], FLATTEN)) flatten(kids[i], out);
      else out.push(kids[i]);
    }
    return out;
  }

  function overflows(col) { return col.scrollHeight > col.clientHeight + 2; }
  function isHeading(el) { return el && /^H[1-6]$/.test(el.tagName); }

  function packSection(section) {
    var units = flatten(section, []);
    // 섹션 비우기 (units 는 따로 들고 있음)
    while (section.firstChild) section.removeChild(section.firstChild);
    section.classList.remove('hx-has-cover');

    var col = null;
    function newCol(cls) {
      col = document.createElement('div');
      col.className = 'hx-col' + (cls ? ' ' + cls : '');
      section.appendChild(col);
      return col;
    }
    function ensureCol() { if (!col) newCol(); return col; }
    function carryHeading(from) {
      // 칸 맨 아래 남은 소제목은 다음 칸으로 같이 넘김
      var last = from.lastElementChild;
      if (isHeading(last) && from.children.length > 1) { from.removeChild(last); return last; }
      return null;
    }

    function splitInto(items, makeShell) {
      var shell = makeShell(true);
      ensureCol().appendChild(shell.outer);
      for (var i = 0; i < items.length; i++) {
        shell.inner.appendChild(items[i]);
        if (overflows(col) && (shell.inner.children.length > 1 || col.children.length > 1)) {
          shell.inner.removeChild(items[i]);
          var carry = null;
          if (shell.inner.children.length === 0) {
            col.removeChild(shell.outer);
            carry = carryHeading(col);
            shell = makeShell(true);
          } else {
            shell = makeShell(false);
          }
          var prev = col;
          newCol();
          if (prev.children.length === 0) section.removeChild(prev);
          if (carry) col.appendChild(carry);
          col.appendChild(shell.outer);
          shell.inner.appendChild(items[i]);
        }
      }
    }

    for (var u = 0; u < units.length; u++) {
      var unit = units[u];
      if (unit.tagName === 'A' && !unit.textContent.trim()) continue;
      if (!unit.classList.contains('sec-head') && !unit.classList.contains('reveal')) unit.classList.add('reveal');

      // 섹션 제목 → 표지 칸
      if (unit.classList.contains('sec-head')) {
        if (!col || col.children.length) newCol('cover'); else col.className = 'hx-col cover';
        col.appendChild(unit);
        if (section.firstElementChild === col) section.classList.add('hx-has-cover');
        col = null;
        continue;
      }

      // 넓은 칸 (첫 화면 소개, 연락 상자)
      var wide = unit.matches('.hero-grid > div, .contact');
      var center = unit.matches('.hero-grid > div, .hero-grid > aside, .contact');
      if (wide || center) {
        newCol((wide ? 'wide' : '') + (center ? ' center' : ''));
        col.appendChild(unit);
        col = null;
        continue;
      }

      // 길면 이어지는 목록
      if (unit.matches(SPLIT)) {
        var items = Array.prototype.slice.call(unit.children);
        var proto = unit.cloneNode(false);
        splitInto(items, function (first) {
          var s = proto.cloneNode(false);
          if (!first) s.classList.add('cont');
          return { outer: s, inner: s };
        });
        continue;
      }

      // "전체 논문" — 펼쳐져 있으면 여러 칸으로 이어서
      if (unit.matches('details.all') && papersOpen) {
        var summary = unit.querySelector('summary');
        var body = unit.querySelector('.all-body');
        var bodyItems = Array.prototype.slice.call(body.children);
        var dProto = unit.cloneNode(false);
        var bProto = body.cloneNode(false);
        splitInto(bodyItems, function (first) {
          if (first) {
            var d = dProto.cloneNode(false);
            d.open = true;
            d.appendChild(summary);
            var b = bProto.cloneNode(false);
            d.appendChild(b);
            return { outer: d, inner: b };
          }
          var w = document.createElement('div');
          w.className = 'all all-cont';
          var b2 = bProto.cloneNode(false);
          w.appendChild(b2);
          return { outer: w, inner: b2 };
        });
        continue;
      }

      // 보통 덩어리
      ensureCol().appendChild(unit);
      if (overflows(col) && col.children.length > 1) {
        col.removeChild(unit);
        var carried = carryHeading(col);
        newCol();
        if (carried) col.appendChild(carried);
        col.appendChild(unit);
      }
    }
    // 목록 등장 순서(지연) 칸마다 다시 매기기
    Array.prototype.forEach.call(section.querySelectorAll('.t-list'), function (list) {
      for (var j = 0; j < list.children.length; j++) list.children[j].style.setProperty('--d', String(j * 38));
    });
    // 빈 칸 정리
    Array.prototype.slice.call(section.querySelectorAll(':scope > .hx-col')).forEach(function (c) {
      if (!c.children.length) section.removeChild(c);
    });
  }

  /* ---------- 언어 다시 입히기 ---------- */
  function applyLang(scope) {
    var lang = root.lang === 'en' ? 'en' : 'ko';
    var nodes = scope.querySelectorAll('[data-ko]');
    for (var i = 0; i < nodes.length; i++) {
      var v = nodes[i].getAttribute('data-' + lang);
      if (v !== null) nodes[i].textContent = v;
    }
  }

  /* ---------- 등장 효과 ---------- */
  var revealIO = null;
  function observeReveals(immediate) {
    if (revealIO) revealIO.disconnect();
    var els = main.querySelectorAll('.reveal');
    if (immediate || reduceMotion || !('IntersectionObserver' in window)) {
      for (var i = 0; i < els.length; i++) els[i].classList.add('in');
      return;
    }
    revealIO = new IntersectionObserver(function (entries) {
      entries.forEach(function (en) {
        if (en.isIntersecting) { en.target.classList.add('in'); revealIO.unobserve(en.target); }
      });
    }, { threshold: 0.04 });
    for (var j = 0; j < els.length; j++) {
      if (!els[j].classList.contains('in')) revealIO.observe(els[j]);
    }
  }

  /* ---------- 위치 기억/복원 ---------- */
  function sections() { return Array.prototype.slice.call(main.querySelectorAll(':scope > section')); }
  function rememberPos() {
    if (!active) return null;
    var x = main.scrollLeft, secs = sections();
    for (var i = secs.length - 1; i >= 0; i--) {
      if (secs[i].offsetLeft <= x + 1) {
        return { id: secs[i].id, frac: secs[i].offsetWidth ? (x - secs[i].offsetLeft) / secs[i].offsetWidth : 0 };
      }
    }
    return null;
  }
  function restorePos(pos) {
    if (!pos) return;
    var s = document.getElementById(pos.id);
    if (s && s.parentNode === main) setX(s.offsetLeft + pos.frac * s.offsetWidth);
  }

  /* ---------- 배치 만들기 / 되돌리기 ---------- */
  function build(keepPos) {
    var pos = keepPos ? rememberPos() : null;
    var focusSummary = document.activeElement && document.activeElement.matches &&
                       document.activeElement.matches('details.all summary');
    if (footer && footer.parentNode === main) main.removeChild(footer);
    if (!firstBuild) {
      main.innerHTML = pristine;
      applyLang(main);
    }
    var d = main.querySelector('details.all');
    if (d) d.open = papersOpen;

    root.classList.add('hx', 'hx-measuring');
    if (footer && footer.parentNode !== main) main.appendChild(footer);
    sections().forEach(packSection);
    root.classList.remove('hx-measuring');

    active = true;
    observeReveals(!firstBuild);
    firstBuild = false;
    lastW = window.innerWidth; lastH = window.innerHeight;
    if (pos) restorePos(pos);
    if (focusSummary) {
      var s = main.querySelector('details.all summary');
      if (s) s.focus({ preventScroll: true });
    }
    update();
  }

  function teardown() {
    if (!active) return;
    if (footer && footer.parentNode === main) main.removeChild(footer);
    main.innerHTML = pristine;
    applyLang(main);
    var d = main.querySelector('details.all');
    if (d) d.open = papersOpen;
    if (footer && footerHome) footerHome.insertBefore(footer, main.nextSibling);
    root.classList.remove('hx');
    active = false;
    firstBuild = false;
    observeReveals(true);
    update();
  }

  function wantHorizontal() {
    if (forceVertical) return false;
    return window.innerHeight >= 520 && window.innerWidth >= 320;
  }

  /* ---------- 부드러운 가로 이동 ---------- */
  var target = null, raf = 0;
  function maxX() { return Math.max(0, main.scrollWidth - main.clientWidth); }
  function clamp(x) { return Math.min(maxX(), Math.max(0, x)); }
  function setX(x) {
    cancelAnim(); snapOff();
    main.scrollLeft = clamp(x);
    requestAnimationFrame(snapOn);
  }
  // 움직이는 동안에는 터치용 "칸 맞춤"을 잠시 끔 (안 그러면 중간에 걸려 멈춤)
  function snapOff() { main.style.scrollSnapType = 'none'; }
  function snapOn() { main.style.scrollSnapType = ''; }
  function cancelAnim() { if (raf) cancelAnimationFrame(raf); raf = 0; target = null; snapOn(); }
  function step() {
    var cur = main.scrollLeft, d = target - cur;
    if (Math.abs(d) < 1) { main.scrollLeft = target; raf = 0; target = null; snapOn(); return; }
    var mv = d * 0.18;
    if (Math.abs(mv) < 1) mv = d > 0 ? 1 : -1;
    main.scrollLeft = cur + mv;
    raf = requestAnimationFrame(step);
  }
  function glideTo(x) {
    x = clamp(x);
    if (reduceMotion) { setX(x); return; }
    target = x;
    snapOff();
    if (!raf) raf = requestAnimationFrame(step);
  }
  function glideBy(dx) { glideTo((target !== null ? target : main.scrollLeft) + dx); }

  function colStep() {
    var c = main.querySelector('.hx-col');
    var gap = parseFloat(getComputedStyle(root).getPropertyValue('--gap')) || 32;
    return c ? c.offsetWidth + gap : main.clientWidth * 0.4;
  }

  // 휠: 세로 굴림 → 가로 이동 (칸 안에 세로 스크롤이 남아 있으면 그쪽 먼저)
  function canScrollY(el, dy, stop) {
    while (el && el !== stop) {
      if (el.scrollHeight > el.clientHeight + 1) {
        var oy = getComputedStyle(el).overflowY;
        if (oy === 'auto' || oy === 'scroll') {
          if (dy > 0 && el.scrollTop + el.clientHeight < el.scrollHeight - 1) return true;
          if (dy < 0 && el.scrollTop > 0) return true;
        }
      }
      el = el.parentElement;
    }
    return false;
  }
  window.addEventListener('wheel', function (e) {
    if (!active || e.ctrlKey) return;
    var dx = e.deltaX, dy = e.deltaY;
    if (Math.abs(dx) >= Math.abs(dy)) { cancelAnim(); return; }   // 트랙패드 가로 밀기 → 기본 동작
    if (canScrollY(e.target, dy, main)) return;
    e.preventDefault();
    var unit = e.deltaMode === 1 ? 18 : e.deltaMode === 2 ? main.clientWidth : 1;
    var delta = dy * unit;
    if (e.deltaMode === 0 && Math.abs(dy) < 40) { setX(main.scrollLeft + delta); return; } // 트랙패드
    glideBy(delta * 1.1);
  }, { passive: false });

  ['pointerdown', 'touchstart'].forEach(function (t) {
    main.addEventListener(t, function () { cancelAnim(); }, { passive: true });
  });

  // 키보드
  document.addEventListener('keydown', function (e) {
    if (!active || e.defaultPrevented || e.altKey || e.ctrlKey || e.metaKey) return;
    var t = e.target;
    if (t && (t.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(t.tagName))) return;
    var k = e.key, dx = null;
    var colEl = t && t.closest ? t.closest('.hx-col') : null;
    if (k === 'ArrowRight') dx = colStep();
    else if (k === 'ArrowLeft') dx = -colStep();
    else if (k === 'ArrowDown' || k === 'ArrowUp') {
      var dir = k === 'ArrowDown' ? 1 : -1;
      if (colEl && canScrollY(colEl, dir, main)) return;
      dx = dir * colStep();
    }
    else if (k === 'PageDown') dx = main.clientWidth * 0.85;
    else if (k === 'PageUp') dx = -main.clientWidth * 0.85;
    else if (k === ' ' || k === 'Spacebar') {
      if (t && /^(A|BUTTON|SUMMARY)$/.test(t.tagName)) return;
      dx = (e.shiftKey ? -1 : 1) * main.clientWidth * 0.85;
    }
    else if (k === 'Home') { e.preventDefault(); glideTo(0); return; }
    else if (k === 'End') { e.preventDefault(); glideTo(maxX()); return; }
    if (dx === null) return;
    e.preventDefault();
    glideBy(dx);
  });

  // 메뉴·버튼의 #링크 → 가로로 이동
  function goTo(id, instant) {
    if (id === 'top' || id === '') { instant ? setX(0) : glideTo(0); return true; }
    var el = document.getElementById(id);
    if (!el || !main.contains(el)) return false;
    var sec = el.closest('main > section') || el;
    var col = el.closest('.hx-col');
    var x = (el === sec || !col) ? sec.offsetLeft : col.offsetLeft - parseFloat(getComputedStyle(root).getPropertyValue('--gap') || 0);
    instant ? setX(x) : glideTo(x);
    return true;
  }
  document.addEventListener('click', function (e) {
    if (!active) return;
    var a = e.target.closest && e.target.closest('a[href^="#"]');
    if (!a) return;
    var id = a.getAttribute('href').slice(1);
    if (a.classList.contains('skip')) return;
    if (goTo(id)) {
      e.preventDefault();
      try { history.replaceState(null, '', id && id !== 'top' ? '#' + id : location.pathname + location.search); } catch (err) {}
    }
  });

  // 맨 처음으로
  var toTop = document.getElementById('totop');
  if (toTop) toTop.addEventListener('click', function () { if (active) glideTo(0); });

  // "전체 논문" 펼치기/접기 → 다시 배치
  main.addEventListener('toggle', function (e) {
    var d = e.target;
    if (!d.matches || !d.matches('details.all')) return;
    if (papersOpen === d.open) return;
    papersOpen = d.open;
    if (active) build(true);
  }, true);

  /* ---------- 진행 막대·메뉴 표시·안내 ---------- */
  var bar = document.getElementById('progress');
  var navEl = document.getElementById('nav');
  var hint = document.getElementById('hxHint');
  var links = {};
  Array.prototype.forEach.call(document.querySelectorAll('.nav-links a'), function (a) {
    var h = a.getAttribute('href') || '';
    if (h.charAt(0) === '#') links[h.slice(1)] = a;
  });
  var spyIds = ['about', 'teaching', 'research', 'projects', 'contact'];
  var ticking = false;
  function update() {
    ticking = false;
    if (!active) { if (hint) hint.classList.add('gone'); return; }
    var x = main.scrollLeft, m = maxX();
    if (bar) bar.style.transform = 'scaleX(' + (m > 0 ? Math.min(1, x / m) : 0) + ')';
    if (navEl) navEl.classList.toggle('scrolled', x > 8);
    if (toTop) toTop.classList.toggle('show', x > 640);
    if (hint) hint.classList.toggle('gone', x > 60);
    var cur = null, edge = x + main.clientWidth * 0.4;
    for (var i = 0; i < spyIds.length; i++) {
      var s = document.getElementById(spyIds[i]);
      if (s && s.parentNode === main && s.offsetLeft <= edge) cur = spyIds[i];
    }
    if (x >= m - 4) cur = 'contact';
    for (var k in links) links[k].classList.toggle('active', k === cur);
  }
  main.addEventListener('scroll', function () {
    if (!ticking) { ticking = true; requestAnimationFrame(update); }
  }, { passive: true });

  /* ---------- 언어 바꿀 때 다시 배치 ---------- */
  if (typeof window.setLang === 'function') {
    var origSetLang = window.setLang;
    window.setLang = function (lang) {
      var pos = rememberPos();
      origSetLang(lang);
      if (active) { build(false); restorePos(pos); }
    };
  }

  /* ---------- 화면 크기 바뀔 때 ---------- */
  var rt = 0;
  window.addEventListener('resize', function () {
    clearTimeout(rt);
    rt = setTimeout(function () {
      var want = wantHorizontal();
      if (want && !active) { build(false); return; }
      if (!want && active) { teardown(); return; }
      if (active && (window.innerWidth !== lastW || Math.abs(window.innerHeight - lastH) > 110)) build(true);
    }, 160);
  });
  window.addEventListener('beforeprint', function () { teardown(); });
  window.addEventListener('afterprint', function () { if (wantHorizontal()) build(false); });

  /* ---------- 시작 ---------- */
  try {
    if (wantHorizontal()) {
      build(false);
      if (location.hash) goTo(decodeURIComponent(location.hash.slice(1)), true);
      if (document.fonts && document.fonts.status !== 'loaded') {
        document.fonts.ready.then(function () { if (active) build(true); });
      }
    }
  } finally {
    root.classList.remove('hx-pending');
  }
})();

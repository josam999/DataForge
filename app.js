/* DataForge app: routing, progress, practice widgets, placement test. */
(function () {
  'use strict';
  var DF = window.DF || {};
  var COURSE = DF.COURSE || { stages: [] };
  var GLOSS = DF.GLOSSARY || [];
  var PLACE = DF.PLACEMENT || { topics: [], questions: [] };
  var KEY = 'dataforge.progress.v1';

  /* ---------------- state ---------------- */
  var stateUnreadable = false;
  var S = load();
  function load() {
    var text = null;
    try { text = localStorage.getItem(KEY); } catch (e) {}
    try {
      if (text) {
        var o = JSON.parse(text);
        /* parseable is not the same as usable: a record whose lessons map is a string or a number
           used to load as-is, and then every attempt to mark a lesson threw and nothing was ever
           saved again, with no warning. Treat a wrong shape like an unreadable record: keep the
           bytes, say so, start fresh. */
        if (!o || typeof o !== 'object' || Object.prototype.toString.call(o) === '[object Array]') throw new Error('bad shape');
        if (o.lessons != null && (typeof o.lessons !== 'object' || Object.prototype.toString.call(o.lessons) === '[object Array]')) throw new Error('bad lessons');
        o.lessons = o.lessons || {};
        return o;
      }
    } catch (e) {
      stateUnreadable = true;
      try { localStorage.setItem(KEY + '.unreadable', text); } catch (err) {}
    }
    return { lessons: {}, placement: null, last: null, started: Date.now() };
  }
  var saveWarned = false;
  /* a toast would be overwritten by whatever message the caller shows next, so the
     warning gets its own line that stays until the page is reloaded */
  function warnBar(text) {
    var n = document.getElementById('saveWarn');
    if (!n) {
      n = document.createElement('div');
      n.id = 'saveWarn';
      n.style.cssText = 'position:fixed;inset-inline:12px;bottom:12px;z-index:99;background:#7f1d1d;color:#fff;padding:10px 14px;border-radius:10px;font-size:14px;box-shadow:0 6px 20px rgba(0,0,0,.35)';
      document.body.appendChild(n);
    }
    n.textContent = text;
  }
  function warnSave() { warnBar('مش قادر يحفظ تقدمك على الجهاز ده: المساحة مليانة أو التخزين مقفول.'); }
  /* Rendering marks the open lesson as last-visited, and the cross-tab handler re-renders, so an
     unguarded save wrote on every render and two open tabs ping-ponged writes endlessly. Skip the
     write when nothing changed since the last one. */
  var lastWritten = null;
  function save() {
    var json = JSON.stringify(S);
    if (json === lastWritten) return;
    try { localStorage.setItem(KEY, json); lastWritten = json; }
    catch (e) { if (!saveWarned) { saveWarned = true; try { warnSave(); } catch (err) {} } }
  }
  /* Two tabs each hold S in memory and write the whole thing back, so the last
     writer erases the other's lessons. Merge what arrives instead. */
  function mergeIncoming(raw) {
    var before = JSON.stringify(S);
    var r = raw || {};
    var rl = r.lessons || {};
    Object.keys(rl).forEach(function (id) {
      var mine = L(id), theirs = rl[id] || {};
      mine.read = !!(mine.read || theirs.read);
      mine.practice = !!(mine.practice || theirs.practice);
      /* the higher ratio wins, not the higher numbers: taking max(correct) and
         max(total) separately invented a score nobody got (3/5 here and 4/4 in the
         other tab was stored as 4/5). Same rule the import merge uses. */
      var mq = mine.quiz, tq = theirs.quiz;
      var mo = mq && typeof mq === 'object' && typeof mq.s === 'number' && typeof mq.t === 'number';
      var to = tq && typeof tq === 'object' && typeof tq.s === 'number' && typeof tq.t === 'number';
      if (mo && to) {
        var rm = mq.t > 0 ? mq.s / mq.t : 0, rt = tq.t > 0 ? tq.s / tq.t : 0;
        mine.quiz = rt > rm ? { s: tq.s, t: tq.t } : { s: mq.s, t: mq.t };
      } else if (to) mine.quiz = { s: tq.s, t: tq.t };
      else if (mo) mine.quiz = { s: mq.s, t: mq.t };
      else delete mine.quiz;
    });
    if (r.placement && (!S.placement || (r.placement.at || 0) > (S.placement.at || 0))) S.placement = r.placement;
    if (r.last && !S.last) S.last = r.last;
    if (r.started && (!S.started || r.started < S.started)) S.started = r.started;
    return JSON.stringify(S) !== before;
  }
  window.addEventListener('storage', function (e) {
    if (e.key !== KEY || !e.newValue) return;
    var raw;
    try { raw = JSON.parse(e.newValue); } catch (err) { return; }
    /* Write back only when the merge added something: comparing our serialised state with the
       incoming string never converges, and two open tabs then rewrote each other endlessly. */
    if (mergeIncoming(raw)) {
      var json = JSON.stringify(S);
      try { localStorage.setItem(KEY, json); lastWritten = json; } catch (err) { saveWarned = true; }
    }
    try { if (typeof route === 'function') route(); } catch (err) {}
  });
  function L(id) {
    var v = S.lessons[id];
    if (!v || typeof v !== 'object' || Object.prototype.toString.call(v) === '[object Array]') { v = {}; S.lessons[id] = v; }
    return v;
  }

  /* ---------------- lesson index ---------------- */

/* Screen readers read the letter key first, so an option announced itself as
   "A …" before the answer. The letter stays visible and leaves the accessibility
   tree; the button's name becomes the answer text alone. */
function labelOptions(root) {
  (root || document).querySelectorAll('button').forEach(function (b) {
    var key = b.querySelector('.key, .k');
    if (!key || b.getAttribute('aria-label')) return;
    var full = (b.textContent || '').trim();
    var letter = (key.textContent || '').trim();
    var text = full.indexOf(letter) === 0 ? full.slice(letter.length).trim() : full;
    if (!text) return;
    key.setAttribute('aria-hidden', 'true');
    b.setAttribute('aria-label', text);
  });
}

  var LESSONS = [], BYID = {}, STAGE_BY_ID = {};
  COURSE.stages.forEach(function (st) {
    STAGE_BY_ID[st.id] = st;
    st.lessons.forEach(function (ls, i) {
      ls.stage = st.id; ls.stageNum = st.num; ls.stageTitle = st.title; ls.idx = i + 1;
      LESSONS.push(ls); BYID[ls.id] = ls;
    });
  });

  function isDone(id) {
    var st = S.lessons[id];
    if (!st) return false;
    var q = st.quiz || { s: 0, t: 1 };
    return !!(st.read && st.practice && q.s >= Math.ceil(q.t * 0.6));
  }
  function stageStats(st) {
    var done = 0;
    st.lessons.forEach(function (ls) { if (isDone(ls.id)) done++; });
    return { done: done, total: st.lessons.length, pct: st.lessons.length ? Math.round(done / st.lessons.length * 100) : 0 };
  }
  function overall() {
    var done = 0; LESSONS.forEach(function (ls) { if (isDone(ls.id)) done++; });
    return { done: done, total: LESSONS.length, pct: LESSONS.length ? Math.round(done / LESSONS.length * 100) : 0 };
  }
  function nextLesson() {
    for (var i = 0; i < LESSONS.length; i++) if (!isDone(LESSONS[i].id)) return LESSONS[i];
    return LESSONS[0];
  }

  /* ---------------- dom helpers ---------------- */
  function esc(s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }
  function el(tag, attrs, html) {
    var e = document.createElement(tag);
    if (attrs) for (var k in attrs) { if (k === 'class') e.className = attrs[k]; else if (k === 'text') e.textContent = attrs[k]; else e.setAttribute(k, attrs[k]); }
    if (html != null) e.innerHTML = html;
    return e;
  }
  var toastTimer = null;
  function toast(msg) {
    var t = document.getElementById('toast');
    t.textContent = msg; t.className = 'toast show';
    clearTimeout(toastTimer);
    toastTimer = setTimeout(function () { t.className = 'toast'; }, 2200);
  }
  function view() { return document.getElementById('view'); }
  function setView(html) { var v = view(); v.innerHTML = html; labelOptions(v); window.scrollTo(0, 0); }

  /* ---------------- routing ---------------- */
  function route() {
    var hash = location.hash || '#/';
    setTimeout(function () { labelOptions(document.getElementById('view')); }, 0);
    var parts = hash.replace(/^#\/?/, '').split('/');
    var nav = document.querySelectorAll('.topnav a');
    for (var i = 0; i < nav.length; i++) {
      var href = nav[i].getAttribute('href');
      var on = (href === '#/' && (hash === '#/' || hash === '' || hash === '#')) || (href !== '#/' && hash.indexOf(href) === 0);
      nav[i].className = on ? 'on' : '';
    }
    if (parts[0] === 'stage' && parts[1]) return renderStage(parts[1]);
    if (parts[0] === 'lesson' && parts[1]) return renderLesson(parts[1]);
    if (parts[0] === 'glossary') return renderGlossary();
    if (parts[0] === 'placement') return renderPlacement();
    if (parts[0] === 'progress') return renderProgress();
    return renderHome();
  }
  window.addEventListener('hashchange', route);

  /* ---------------- home ---------------- */
  function renderHome() {
    var ov = overall(), nx = nextLesson(), pl = S.placement;
    var html = '';
    html += '<section class="hero">';
    html += '<div class="hero-badges"><span class="pill">مجاني بالكامل</span><span class="pill">' + LESSONS.length + ' درس تفاعلي</span><span class="pill">من الصفر للاحترافية</span></div>';
    html += '<h1>كورس تحليل بيانات كامل، تتعلمه بإيدك مش بالمشاهدة</h1>';
    html += '<p class="lead">شرح مبسط بالعربي، وبعده تمرين بتعمله جوه الصفحة نفسها: معادلة Excel حقيقية بتتحسب، واستعلام SQL بيشتغل على قاعدة بيانات حقيقية، وإحصاء بأرقام حقيقية. وبعد كل جزء اختبار صغير.</p>';
    html += '<div class="row">';
    html += '<a class="btn mint" href="#/lesson/' + esc(nx.id) + '">' + (ov.done ? 'كمّل من حيث وقفت' : 'ابدأ الدرس الأول') + '</a>';
    html += '<a class="btn ghost" href="#/placement">اختبار تحديد المستوى</a>';
    html += '</div>';
    html += '</section>';

    html += '<div class="grid two">';
    html += '<div class="card"><div class="spread"><b>تقدمك</b><span class="pill">' + ov.done + ' / ' + ov.total + ' درس</span></div><div class="bar"><i style="width:' + ov.pct + '%"></i></div>';
    if (pl) html += '<p class="small muted" style="margin:10px 0 0">آخر تحديد مستوى: <b style="color:#e9eefb">' + esc(pl.label) + '</b> — <a href="#/placement">شوف التقرير</a></p>';
    else html += '<p class="small muted" style="margin:10px 0 0">لسه معملتش اختبار تحديد المستوى. عشر دقايق وهتعرف تبدأ منين.</p>';
    html += '<p class="small muted" style="margin:8px 0 0"><a href="#/progress">نسخة احتياطية من تقدمك</a></p>';
    html += '</div>';
    html += '<div class="card"><div class="spread"><b>المصطلحات</b><span class="pill">' + GLOSS.length + ' مصطلح</span></div><p class="small muted" style="margin:8px 0 10px">كل مصطلح بالعربي والإنجليزي، بتعريف ومثال، مرتب على المراحل ومتظبط بالبحث.</p><a class="btn ghost sm" href="#/glossary">افتح قسم المصطلحات</a></div>';
    html += '</div>';

    html += '<h2>المراحل</h2><div class="grid">';
    COURSE.stages.forEach(function (st) {
      var ss = stageStats(st);
      html += '<a class="stage-card" href="#/stage/' + esc(st.id) + '" style="--c:' + esc(st.color || '#4f8cff') + '"><span class="num"></span>';
      html += '<h3>' + st.num + '. ' + esc(st.title) + ' <span class="small muted" style="direction:ltr">' + esc(st.en || '') + '</span></h3>';
      html += '<p>' + esc(st.desc) + '</p>';
      html += '<div class="bar"><i style="width:' + ss.pct + '%"></i></div>';
      html += '<p class="small muted" style="margin:7px 0 0">' + ss.done + ' من ' + ss.total + ' دروس' + (st.project ? ' + مشروع المرحلة' : '') + '</p>';
      html += '</a>';
    });
    html += '</div>';
    setView(html);
  }

  /* ---------------- stage ---------------- */
  function renderStage(id) {
    var st = STAGE_BY_ID[id];
    if (!st) return renderHome();
    var ss = stageStats(st);
    var html = '<div class="crumbs"><a href="#/">الرئيسية</a> / ' + esc(st.title) + '</div>';
    html += '<h1>' + st.num + '. ' + esc(st.title) + '</h1>';
    html += '<p class="muted">' + esc(st.desc) + '</p>';
    html += '<div class="card tight"><div class="spread"><span class="small muted">' + ss.done + ' من ' + ss.total + ' دروس خلصتها</span><span class="pill' + (ss.pct === 100 ? ' done' : '') + '">' + ss.pct + '%</span></div><div class="bar"><i style="width:' + ss.pct + '%"></i></div></div>';
    html += '<div class="card">';
    st.lessons.forEach(function (ls, i) {
      var done = isDone(ls.id);
      html += '<a class="lesson-item' + (done ? ' done' : '') + '" href="#/lesson/' + esc(ls.id) + '">';
      html += '<span class="n">' + (done ? '✓' : (i + 1)) + '</span>';
      html += '<span class="t"><b>' + esc(ls.title) + '</b><span>' + esc(ls.en || '') + ' · ' + (ls.min || 10) + ' دقيقة</span></span>';
      html += '<span class="pill small">' + esc(practiceLabel(ls)) + '</span>';
      html += '</a>';
    });
    html += '</div>';
    if (st.project) {
      html += '<div class="card"><div class="spread"><b>مشروع المرحلة</b><span class="pill">' + (st.project.tasks ? st.project.tasks.length : 0) + ' خطوات</span></div>';
      html += '<h2 style="margin-top:8px;font-size:16.5px">' + esc(st.project.title) + '</h2><p class="muted small">' + esc(st.project.desc) + '</p>';
      html += '<ol class="small" style="padding-inline-start:20px;color:#dbe4f6">';
      (st.project.tasks || []).forEach(function (t) { html += '<li>' + esc(t) + '</li>'; });
      html += '</ol>';
      if (st.project.note) html += '<div class="note small">' + esc(st.project.note) + '</div>';
      html += '</div>';
    }
    setView(html);
  }
  function practiceLabel(ls) {
    var p = ls.practice || {};
    return { excel: 'تمرين شيت', sql: 'تمرين SQL', number: 'تمرين حسابي', text: 'تمرين كتابة', order: 'ترتيب خطوات' }[p.type] || 'تمرين';
  }

  /* ---------------- lesson ---------------- */
  function renderLesson(id) {
    var ls = BYID[id];
    if (!ls) return renderHome();
    S.last = id; save();
    var st = S.lessons[id] || {};
    var html = '<div class="crumbs"><a href="#/">الرئيسية</a> / <a href="#/stage/' + esc(ls.stage) + '">' + esc(ls.stageTitle) + '</a> / الدرس ' + ls.idx + '</div>';
    html += '<div class="lesson-head"><h1>' + esc(ls.title) + '</h1>';
    html += '<p class="muted small" style="direction:ltr;text-align:start">' + esc(ls.en || '') + '</p></div>';
    if (ls.goals && ls.goals.length) {
      html += '<div class="goals"><b>بعد الدرس ده هتقدر:</b><ul>';
      ls.goals.forEach(function (g) { html += '<li>' + esc(g) + '</li>'; });
      html += '</ul></div>';
    }
    html += '<div id="explain">';
    (ls.explain || []).forEach(function (b) { html += blockHTML(b); });
    html += '</div>';

    html += '<div class="row" style="margin:16px 0"><button class="btn ghost sm" id="markRead">' + (st.read ? '✓ الشرح اتقرأ' : 'خلصت الشرح') + '</button><span class="small muted">الشرح مش بيتقفل، بس التسجيل بيمشي تقدمك.</span></div>';

    html += '<div id="practiceHost"></div><div id="quizHost"></div>';
    html += '<div class="row" style="margin:22px 0 10px" id="lessonNav"></div>';
    setView(html);

    document.getElementById('markRead').addEventListener('click', function () {
      var s = L(id); s.read = 1; save();
      this.textContent = '✓ الشرح اتقرأ'; this.classList.add('mint'); toast('اتسجل إنك خلصت الشرح');
    });
    if (st.read) { var mr = document.getElementById('markRead'); mr.textContent = '✓ الشرح اتقرأ'; }

    mountPractice(document.getElementById('practiceHost'), ls);
    mountQuiz(document.getElementById('quizHost'), ls);

    var nav = document.getElementById('lessonNav');
    var i = LESSONS.indexOf(ls);
    var prev = LESSONS[i - 1], next = LESSONS[i + 1];
    nav.innerHTML = (prev ? '<a class="btn ghost sm" href="#/lesson/' + esc(prev.id) + '">→ الدرس السابق</a>' : '') +
      (next ? '<a class="btn sm" href="#/lesson/' + esc(next.id) + '">الدرس التالي ←</a>' : '<a class="btn sm" href="#/progress">شوف تقدمك</a>');
  }

  function blockHTML(b) {
    var h = '';
    if (b.h) h += '<h2>' + esc(b.h) + '</h2>';
    if (b.h3) h += '<h3>' + esc(b.h3) + '</h3>';
    if (b.p) h += '<p>' + esc(b.p) + '</p>';
    if (b.ul) { h += '<ul>'; b.ul.forEach(function (x) { h += '<li>' + esc(x) + '</li>'; }); h += '</ul>'; }
    if (b.ol) { h += '<ol>'; b.ol.forEach(function (x) { h += '<li>' + esc(x) + '</li>'; }); h += '</ol>'; }
    if (b.note) h += '<div class="note"><b>خلّي بالك:</b> ' + esc(b.note) + '</div>';
    if (b.warn) h += '<div class="note warn"><b>غلطة شائعة:</b> ' + esc(b.warn) + '</div>';
    if (b.code) h += '<pre><code>' + esc(b.code) + '</code></pre>';
    if (b.table) {
      h += '<table class="tbl"><thead><tr>';
      b.table.head.forEach(function (c) { h += '<th>' + esc(c) + '</th>'; });
      h += '</tr></thead><tbody>';
      b.table.rows.forEach(function (r) {
        h += '<tr>';
        r.forEach(function (c) { h += '<td>' + esc(c) + '</td>'; });
        h += '</tr>';
      });
      h += '</tbody></table>';
    }
    if (b.ex) h += '<div class="example"><span class="lab">مثال محلول</span><p>' + esc(b.ex.title || '') + '</p>' + (b.ex.body ? '<p>' + esc(b.ex.body) + '</p>' : '') + (b.ex.code ? '<pre><code>' + esc(b.ex.code) + '</code></pre>' : '') + '</div>';
    return h;
  }

  /* ---------------- practice ---------------- */
  function practiceShell(p) {
    var h = '<div class="practice"><div class="ptitle"><span class="dot"></span>تمرين عملي</div>';
    h += '<div class="prompt">' + esc(p.prompt) + '</div>';
    return h;
  }
  function mountPractice(host, ls) {
    var p = ls.practice;
    if (!p) { host.innerHTML = ''; return; }
    var st = L(ls.id);
    var html = practiceShell(p);
    if (p.type === 'excel') html += excelHTML(p);
    else if (p.type === 'sql') html += sqlHTML(p);
    else if (p.type === 'number') html += numberHTML(p);
    else if (p.type === 'text') html += textHTML(p);
    else if (p.type === 'order') html += orderHTML(p);
    html += '<div class="row" style="margin-top:10px"><button class="btn mint sm" id="pCheck">تحقق من الحل</button>' +
      (p.type === 'sql' ? '<button class="btn ghost sm" id="pRun">شغّل الاستعلام</button>' : '') +
      '<button class="btn ghost sm" id="pHint">تلميح</button></div>';
    html += '<div id="pFb" class="fb" style="display:none"></div>';
    if (st.practice) html += '<div class="fb ok" style="margin-top:10px">✓ التمرين ده اتحل قبل كده. جرّب تاني لو عايز.</div>';
    html += '</div>';
    host.innerHTML = html;

    var fb = document.getElementById('pFb');
    var tries = 0;
    function show(cls, msg, sol) {
      fb.style.display = 'block';
      fb.className = 'fb ' + cls;
      fb.innerHTML = msg + (sol ? '<div class="sol"><b>الحل:</b> <code>' + esc(sol) + '</code></div>' : '');
    }
    document.getElementById('pHint').addEventListener('click', function () {
      show('no', 'تلميح: ' + esc(p.hint || 'راجع الشرح فوق، وركّز في المطلوب بالظبط.'));
    });
    if (p.type === 'excel') bindExcel(p, show, function () { st.practice = 1; save(); });
    if (p.type === 'sql') bindSQL(p, show, function () { st.practice = 1; save(); });
    if (p.type === 'number') bindNumber(p, show, function () { st.practice = 1; save(); });
    if (p.type === 'text') bindText(p, show, function () { st.practice = 1; save(); });
    if (p.type === 'order') bindOrder(p, show, function () { st.practice = 1; save(); });
    document.getElementById('pCheck').addEventListener('click', function () {
      tries++;
      var ok = window.__dfCheck ? window.__dfCheck(tries) : false;
      if (ok) { show('ok', '✓ صح. كده بالظبط.'); return; }
      if (tries >= 2 && p.solution) {
        var cur = fb.innerHTML;
        fb.innerHTML = cur + '<div class="sol" style="margin-top:8px"><b>الحل الصح:</b> <code>' + esc(p.solution) + '</code></div>';
      }
    });
  }

  /* excel */
  function sheetCells(p) {
    var cells = {};
    var head = p.sheet.head, rows = p.sheet.rows;
    rows.forEach(function (r, ri) {
      r.forEach(function (v, ci) { if (v !== null && v !== '' && v !== undefined) cells[head[ci] + (ri + 1)] = v; });
    });
    return cells;
  }
  function excelHTML(p) {
    var head = p.sheet.head, rows = p.sheet.rows;
    var targets = p.cells || [{ cell: p.cell, expect: p.expect }];
    var tset = {};
    targets.forEach(function (t) { tset[t.cell] = t; });
    var h = '<div class="sheetwrap"><table class="sheet"><thead><tr><th></th>';
    head.forEach(function (c) { h += '<th>' + esc(c) + '</th>'; });
    h += '</tr></thead><tbody>';
    rows.forEach(function (r, ri) {
      var n = ri + 1;
      h += '<tr><td class="rh">' + n + '</td>';
      for (var ci = 0; ci < head.length; ci++) {
        var ref = head[ci] + n;
        if (tset[ref]) {
          h += '<td class="target"><input data-cell="' + esc(ref) + '" inputmode="text" autocomplete="off" spellcheck="false" placeholder="=' + esc(ref) + '"><i class="cellval"></i></td>';
        } else {
          var v = r[ci];
          var isNum = typeof v === 'number';
          h += '<td class="' + (isNum ? 'num' : '') + '">' + (v === null || v === undefined ? '' : esc(v)) + '</td>';
        }
      }
      h += '</tr>';
    });
    h += '</tbody></table></div>';
    if (p.cellHint) h += '<p class="small muted" style="margin:-4px 0 10px">' + esc(p.cellHint) + '</p>';
    return h;
  }
  function numEq(a, b) {
    if (typeof a === 'number' && typeof b === 'number') return Math.abs(a - b) < 1e-9;
    if (a === null && b === null) return true;
    return String(a).trim() === String(b).trim();
  }
  function bindExcel(p, show, onOk) {
    var targets = p.cells || [{ cell: p.cell, expect: p.expect }];
    /* a spreadsheet shows the value of the cell you are typing in, not just the
       formula. Without this the learner never saw whether the formula worked
       until they pressed check. */
    function paintValues() {
      var base = sheetCells(p);
      var inputs = document.querySelectorAll('table.sheet input');
      var learner = {};
      for (var i = 0; i < inputs.length; i++) {
        var ref = inputs[i].getAttribute('data-cell');
        var v = inputs[i].value.trim();
        if (v) learner[ref] = v;
      }
      var sheet = null, broken = false;
      try { sheet = new DF.Sheet(Object.assign({}, base, learner)); } catch (e) { broken = true; }
      for (var j = 0; j < inputs.length; j++) {
        var ref2 = inputs[j].getAttribute('data-cell');
        var slot = inputs[j].parentNode.querySelector('.cellval');
        if (!slot) continue;
        if (!learner[ref2]) { slot.textContent = ''; slot.className = 'cellval'; continue; }
        if (broken) { slot.textContent = 'مش عارف يحسبها'; slot.className = 'cellval bad'; continue; }
        try {
          var out = sheet.value(ref2);
          slot.textContent = '= ' + fmt(out);
          slot.className = 'cellval';
        } catch (e) {
          slot.textContent = e && e.message ? e.message : 'خطأ في المعادلة';
          slot.className = 'cellval bad';
        }
      }
    }
    var sheetInputs = document.querySelectorAll('table.sheet input');
    for (var si = 0; si < sheetInputs.length; si++) sheetInputs[si].addEventListener('input', paintValues);
    window.__dfCheck = function () {
      var base = sheetCells(p);
      var inputs = document.querySelectorAll('table.sheet input');
      if (!inputs.length) return false;
      var all = true, msg = '', learner = {};
      for (var i = 0; i < inputs.length; i++) {
        var ref = inputs[i].getAttribute('data-cell');
        var val = inputs[i].value.trim();
        if (!val) { all = false; msg = 'لسه فاضي: خلية ' + ref + '.'; continue; }
        if (p.requireFormula && val.charAt(0) !== '=') { all = false; msg = 'اكتب معادلة تبدأ بـ =، مش رقم محسوب بإيدك.'; continue; }
        learner[ref] = val;
      }
      if (!all) { show('no', msg); return false; }
      var okAll = true;
      for (var t = 0; t < targets.length; t++) {
        var tg = targets[t], cells = Object.assign({}, base), got = null, exp = null;
        try {
          var sheet = new DF.Sheet(Object.assign({}, base, (function () { var o = {}; o[tg.cell] = learner[tg.cell]; return o; })()));
          got = sheet.value(tg.cell);
        } catch (e) {
          show('no', 'المعادلة فيها خطأ: ' + esc(e.message));
          return false;
        }
        try { exp = DF.evalFormula(base, tg.expect); } catch (e) { exp = null; }
        if (!numEq(got, exp)) {
          okAll = false;
          show('no', 'خلية <b>' + esc(tg.cell) + '</b> طلعت <code>' + esc(fmt(got)) + '</code>، والمطلوب رقم مختلف. راجع الأعمدة اللي اخترتها جوه المعادلة.');
          return false;
        }
      }
      if (okAll) { onOk(); show('ok', '✓ صح. المعادلة طلعت <code>' + esc(fmt(DF.evalFormula(Object.assign({}, base, learner), targets[0].expect))) + '</code> زي المطلوب.'); return true; }
      return false;
    };
  }
  function fmt(v) {
    if (v === null || v === undefined) return '';
    if (typeof v === 'number') return (Math.round(v * 100) / 100).toString();
    return String(v);
  }

  /* sql */
  function sqlHTML(p) {
    var h = '';
    if (p.tables) {
      h += '<div class="small muted" style="margin-bottom:8px">الجداول المتاحة:</div>';
      p.tables.forEach(function (tn) {
        var t = null;
        for (var k in DF.SAMPLE_DB) if (k.toLowerCase() === tn.toLowerCase()) t = DF.SAMPLE_DB[k];
        if (!t) return;
        h += '<div class="small" style="margin-bottom:6px;direction:ltr;text-align:left"><code>' + esc(tn) + '(' + t.cols.map(esc).join(', ') + ')</code></div>';
      });
    }
    h += '<textarea class="sqlbox" id="sqlIn" spellcheck="false" placeholder="SELECT ..."></textarea>';
    h += '<div id="sqlOut"></div>';
    return h;
  }
  function runSQL(sql) {
    var r = DF.runSQL(DF.SAMPLE_DB, sql);
    return r;
  }
  function normRows(rows) {
    return rows.map(function (r) {
      return r.map(function (v) {
        if (v === null || v === undefined) return '∅';
        if (typeof v === 'number') return String(Math.round(v * 1e6) / 1e6);
        return String(v).trim();
      });
    });
  }
  function sameResult(a, b, ordered) {
    var A = normRows(a.rows), B = normRows(b.rows);
    if (a.columns.length !== b.columns.length) return false;
    if (A.length !== B.length) return false;
    var key = function (r) { return r.join('\u0001'); };
    if (ordered) { for (var i = 0; i < A.length; i++) if (key(A[i]) !== key(B[i])) return false; return true; }
    var sa = A.map(key).sort(), sb = B.map(key).sort();
    for (var j = 0; j < sa.length; j++) if (sa[j] !== sb[j]) return false;
    return true;
  }
  /* Arabic counted noun: 1 → واحد, 2 → dual, 3–10 → plural, 11+ → singular accusative */
  function arCount(n, one, two, few, many) {
    n = Math.abs(Math.round(+n || 0));
    if (n === 0) return 'صفر ' + few;
    if (n === 1) return one;
    if (n === 2) return two;
    if (n >= 3 && n <= 10) return n + ' ' + few;
    return n + ' ' + many;
  }
  function arRows(n) { return arCount(n, 'صف واحد', 'صفين', 'صفوف', 'صفًا'); }
  function arCols(n) { return arCount(n, 'عمود واحد', 'عمودين', 'أعمدة', 'عمودًا'); }
  function arResults(n) { return arCount(n, 'نتيجة واحدة', 'نتيجتين', 'نتائج', 'نتيجة'); }
  function resultTable(r, limit) {
    var h = '<div class="result-tbl"><table class="tbl"><thead><tr>';
    r.columns.forEach(function (c) { h += '<th>' + esc(c) + '</th>'; });
    h += '</tr></thead><tbody>';
    var rows = limit ? r.rows.slice(0, limit) : r.rows;
    rows.forEach(function (row) {
      h += '<tr>';
      row.forEach(function (v) { h += '<td>' + esc(v === null ? '' : v) + '</td>'; });
      h += '</tr>';
    });
    h += '</tbody></table></div>';
    if (limit && r.rows.length > limit) h += '<div class="small muted">معروض أول ' + limit + ' صف من ' + r.rows.length + '</div>';
    return h;
  }
  function bindSQL(p, show, onOk) {
    var ta = document.getElementById('sqlIn');
    var out = document.getElementById('sqlOut');
    var runBtn = document.getElementById('pRun');
    function run(compare) {
      var sql = ta.value.trim();
      if (!sql) { show('no', 'اكتب استعلام الأول.'); return false; }
      var got;
      try { got = runSQL(sql); } catch (e) { show('no', 'خطأ في الاستعلام: ' + esc(e.message)); return false; }
      var exp;
      try { exp = runSQL(p.expect); } catch (e) { show('no', 'في مشكلة في التمرين نفسه، بلّغني.'); return false; }
      out.innerHTML = '<div class="small muted" style="margin-top:10px">نتيجة استعلامك (' + arRows(got.rows.length) + '):</div>' + resultTable(got, 12);
      if (!compare) return true;
      if (sameResult(got, exp, !!p.ordered)) { onOk(); show('ok', '✓ صح. النتيجة مطابقة (' + arRows(exp.rows.length) + ').'); return true; }
      if (sameResult(got, exp, false) && p.ordered) { show('no', 'النتيجة نفسها بالظبط، بس الترتيب مش مظبوط. استخدم ORDER BY في آخر الاستعلام.'); return false; }
      var msg = 'النتيجة مش مطابقة. استعلامك رجّع ' + arRows(got.rows.length) + ' و' + arCols(got.columns.length) + '.';
      if (got.columns.length !== exp.columns.length) msg += ' المطلوب ' + arCols(exp.columns.length) + '.';
      show('no', msg);
      return false;
    }
    if (runBtn) runBtn.addEventListener('click', function () { run(false); });
    window.__dfCheck = function () { return run(true); };
  }

  /* number */
  function numberHTML(p) {
    return '<div class="row"><input class="input" id="numIn" inputmode="decimal" autocomplete="off" placeholder="' + esc(p.placeholder || 'اكتب الرقم') + '">' + (p.unit ? '<span class="muted small">' + esc(p.unit) + '</span>' : '') + '</div>';
  }
  function bindNumber(p, show, onOk) {
    window.__dfCheck = function () {
      var v = parseFloat(String(document.getElementById('numIn').value).replace(/,/g, ''));
      if (isNaN(v)) { show('no', 'اكتب رقم.'); return false; }
      var tol = p.tol == null ? 0.01 : p.tol;
      if (Math.abs(v - p.expect) <= tol) { onOk(); show('ok', '✓ صح.'); return true; }
      show('no', 'الرقم مش مظبوط. راجع الحساب وحاول تاني.');
      return false;
    };
  }

  /* text */
  function normText(s) {
    return String(s == null ? '' : s).toLowerCase()
      .replace(/[\u064B-\u0652\u0640]/g, '')
      .replace(/[أإآ]/g, 'ا').replace(/ى/g, 'ي').replace(/ة/g, 'ه')
      .replace(/[^\w\u0600-\u06FF ]/g, ' ')
      .replace(/\s+/g, ' ').trim();
  }
  function textHTML(p) {
    return '<div class="row"><input class="input" id="txtIn" autocomplete="off" placeholder="' + esc(p.placeholder || 'اكتب الإجابة') + '"></div>';
  }
  function bindText(p, show, onOk) {
    window.__dfCheck = function () {
      var v = normText(document.getElementById('txtIn').value);
      var ok = (p.accept || []).some(function (a) { return normText(a) === v; });
      if (ok) { onOk(); show('ok', '✓ صح.'); return true; }
      show('no', 'الإجابة مش مظبوطة. جرب صياغة تانية، أو شوف التلميح.');
      return false;
    };
  }

  /* order */
  function orderHTML(p) {
    var h = '<ul class="ordlist" id="ordList">';
    p.items.forEach(function (it, i) {
      h += '<li data-i="' + i + '"><span class="idx">' + (i + 1) + '</span><span class="tx">' + esc(it) + '</span><button class="mv" data-dir="-1" aria-label="لأعلى">↑</button><button class="mv" data-dir="1" aria-label="لأسفل">↓</button></li>';
    });
    h += '</ul>';
    return h;
  }
  function bindOrder(p, show, onOk) {
    var list = document.getElementById('ordList');
    list.addEventListener('click', function (e) {
      var b = e.target.closest('.mv');
      if (!b) return;
      var li = b.closest('li'), dir = +b.getAttribute('data-dir');
      var sib = dir < 0 ? li.previousElementSibling : li.nextElementSibling;
      if (!sib) return;
      if (dir < 0) list.insertBefore(li, sib); else list.insertBefore(sib, li);
      renumber();
    });
    function renumber() {
      Array.prototype.forEach.call(list.children, function (li, i) { li.querySelector('.idx').textContent = i + 1; });
    }
    window.__dfCheck = function () {
      var cur = Array.prototype.map.call(list.children, function (li) { return +li.getAttribute('data-i'); });
      if (cur.join(',') === p.expect.join(',')) { onOk(); show('ok', '✓ الترتيب صح.'); return true; }
      show('no', 'الترتيب لسه مش مظبوط. فكر في الخطوات من الأول للآخر.');
      return false;
    };
  }

  /* ---------------- quiz ---------------- */
  function mountQuiz(host, ls) {
    var qs = ls.quiz || [];
    if (!qs.length) { host.innerHTML = ''; return; }
    var st = L(ls.id);
    var html = '<div class="quiz"><div class="ptitle" style="display:flex;align-items:center;gap:8px;font-weight:700;margin-bottom:4px"><span class="dot" style="width:9px;height:9px;border-radius:50%;background:#3ddc97"></span>اختبار الدرس</div>';
    html += '<p class="small muted">' + qs.length + ' أسئلة قصيرة. الإجابة بتتصحح فوراً ومعه السبب.</p>';
    qs.forEach(function (q, qi) {
      html += '<div class="qitem" data-q="' + qi + '"><div class="qt">' + (qi + 1) + '. ' + esc(q.q) + '</div>';
      q.opts.forEach(function (o, oi) {
        html += '<button class="opt" data-o="' + oi + '"><span class="k">' + 'أبجد'[oi] + '</span><span>' + esc(o) + '</span></button>';
      });
      html += '<div class="why" style="display:none"></div></div>';
    });
    html += '<div id="quizScore" class="small muted"></div></div>';
    host.innerHTML = html;

    var answered = {}, correct = 0;
    host.addEventListener('click', function (e) {
      var b = e.target.closest('.opt');
      if (!b) return;
      var item = b.closest('.qitem'), qi = +item.getAttribute('data-q');
      if (answered[qi]) return;
      var oi = +b.getAttribute('data-o'), q = qs[qi];
      answered[qi] = true;
      var opts = item.querySelectorAll('.opt');
      opts[q.a].classList.add('ok');
      if (oi === q.a) { correct++; } else { b.classList.add('bad'); }
      var why = item.querySelector('.why');
      why.style.display = 'block';
      why.innerHTML = (oi === q.a ? '<b style="color:#3ddc97">صح.</b> ' : '<b style="color:#ff6b6b">مش صح.</b> ') + esc(q.why || '');
      var n = Object.keys(answered).length;
      if (n === qs.length) {
        var s = L(ls.id); s.quiz = { s: correct, t: qs.length }; save();
        var pct = Math.round(correct / qs.length * 100);
        document.getElementById('quizScore').innerHTML = '<b style="color:' + (pct >= 60 ? '#3ddc97' : '#ffb84d') + '">نتيجتك: ' + correct + ' من ' + qs.length + ' (' + pct + '%)</b>' + (pct >= 60 ? ' — الدرس اتحسب في تقدمك.' : ' — محتاج 60% عشان الدرس يتحسب. اقرأ الشرح تاني وجرب.');
      }
    });
  }

  /* ---------------- glossary ---------------- */
  var gState = { q: '', stage: 'all' };
  function renderGlossary() {
    var stages = [{ id: 'all', title: 'الكل' }].concat(COURSE.stages.map(function (s) { return { id: s.id, title: s.title }; }));
    var html = '<div class="crumbs"><a href="#/">الرئيسية</a> / المصطلحات</div>';
    html += '<h1>مصطلحات تحليل البيانات</h1>';
    html += '<p class="muted">' + GLOSS.length + ' مصطلح بالعربي والإنجليزي، بتعريف ومثال عملي، ومرتب على المراحل. ابحث بالعربي أو الإنجليزي.</p>';
    html += '<input class="search" id="gSearch" placeholder="ابحث عن مصطلح… مثال: JOIN أو متوسط" value="' + esc(gState.q) + '">';
    html += '<div class="chips" id="gChips">';
    stages.forEach(function (s) { html += '<button class="chip' + (gState.stage === s.id ? ' on' : '') + '" data-s="' + s.id + '">' + esc(s.title) + '</button>'; });
    html += '</div><div id="gList"></div>';
    setView(html);
    document.getElementById('gSearch').addEventListener('input', function () { gState.q = this.value; drawGloss(); });
    document.getElementById('gChips').addEventListener('click', function (e) {
      var b = e.target.closest('.chip'); if (!b) return;
      gState.stage = b.getAttribute('data-s');
      Array.prototype.forEach.call(this.children, function (c) { c.className = 'chip' + (c.getAttribute('data-s') === gState.stage ? ' on' : ''); });
      drawGloss();
    });
    drawGloss();
  }
  function drawGloss() {
    var q = normText(gState.q), out = [];
    GLOSS.forEach(function (t) {
      if (gState.stage !== 'all' && t.stage !== gState.stage) return;
      if (q && normText(t.ar + ' ' + t.en + ' ' + t.def + ' ' + (t.ex || '')).indexOf(q) < 0) return;
      out.push(t);
    });
    var html = '<p class="small muted">' + arResults(out.length) + '</p>';
    out.slice(0, 400).forEach(function (t) {
      var st = STAGE_BY_ID[t.stage];
      html += '<div class="term"><div class="h"><b>' + esc(t.ar) + '</b><span>' + esc(t.en) + '</span>' + (st ? '<span class="pill small" style="margin-inline-start:auto">' + esc(st.title) + '</span>' : '') + '</div>';
      html += '<div class="d">' + esc(t.def) + '</div>';
      if (t.ex) html += '<div class="e"><b>مثال:</b> ' + esc(t.ex) + '</div>';
      html += '</div>';
    });
    if (!out.length) html += '<div class="card muted">مفيش نتائج للبحث ده. جرب كلمة أقصر.</div>';
    document.getElementById('gList').innerHTML = html;
  }

  /* ---------------- placement ---------------- */
  var P = null;
  /* The placement test lives in memory only: a refresh at question 10 of 30 threw
     away every answer. Mirror it to sessionStorage and resume. */
  var PLACE_RUN_KEY = 'dataforge.placementrun.v1';
  function savePlacementRun() {
    try {
      if (P && P.answers && P.answers.length) sessionStorage.setItem(PLACE_RUN_KEY, JSON.stringify(P));
      else sessionStorage.removeItem(PLACE_RUN_KEY);
    } catch (e) {}
  }
  function loadPlacementRun() {
    try {
      var r = JSON.parse(sessionStorage.getItem(PLACE_RUN_KEY) || 'null');
      return r && typeof r.i === 'number' && Array.isArray(r.answers) && r.topics ? r : null;
    } catch (e) { return null; }
  }
  function renderPlacement() {
    if (P) return drawQuestion();
    /* a run interrupted by a refresh resumes straight away, without making the
       learner press start again */
    var saved = loadPlacementRun();
    if (saved) { P = saved; return drawQuestion(); }
    if (S.placement && S.placement.done) return drawReport(S.placement);
    var html = '<div class="crumbs"><a href="#/">الرئيسية</a> / تحديد المستوى</div>';
    html += '<div class="card"><h1 style="margin-top:0">اختبار تحديد المستوى</h1>';
    html += '<p>الاختبار بيقيس مستواك في خمس حاجات: أساسيات التحليل، Excel، SQL، الإحصاء، وPower BI. حوالي 30 سؤال، والأسئلة بتصعّب لما تجاوب صح وتهدى لما تغلط، عشان يوصل لمستواك الحقيقي بسرعة.</p>';
    html += '<p class="small muted">في الآخر بيطلعلك تقرير: مستواك فين، إيه القوي عندك، إيه الناقص، والترتيب اللي تذاكر بيه — بلينكات على الدروس على طول. الاختبار مش امتحان، جاوب بصراحة عشان التقرير يفيدك.</p>';
    html += '<div class="row"><button class="btn mint" id="plStart">ابدأ الاختبار</button>' + (S.placement ? '<span class="small muted">عندك نتيجة محفوظة، الاختبار الجديد هيستبدلها.</span>' : '') + '</div></div>';
    setView(html);
    document.getElementById('plStart').addEventListener('click', startTest);
  }
  function startTest() {
    var run = loadPlacementRun();
    if (run) { P = run; drawQuestion(); return; }
    P = { asked: [], answers: [], topics: {}, i: 0, max: 30 };
    PLACE.topics.forEach(function (t) { P.topics[t.id] = { asked: 0, correct: 0, ability: 1.6 }; });
    savePlacementRun();
    drawQuestion();
  }
  function pickQuestion() {
    var pool = PLACE.questions.filter(function (q) { return P.asked.indexOf(q.id) < 0; });
    if (!pool.length) return null;
    // topic with fewest asked
    var order = PLACE.topics.slice().sort(function (a, b) { return P.topics[a.id].asked - P.topics[b.id].asked; });
    for (var i = 0; i < order.length; i++) {
      var tid = order[i].id, cand = pool.filter(function (q) { return q.topic === tid; });
      if (!cand.length) continue;
      var ab = P.topics[tid].ability;
      cand.sort(function (a, b) { return Math.abs(a.level - ab) - Math.abs(b.level - ab); });
      return cand[0];
    }
    return pool[0];
  }
  function drawQuestion() {
    if (P.i >= P.max) return finishTest();
    var q = pickQuestion();
    if (!q) return finishTest();
    P.cur = q;
    var topic = PLACE.topics.filter(function (t) { return t.id === q.topic; })[0];
    var html = '<div class="crumbs"><a href="#/">الرئيسية</a> / تحديد المستوى</div>';
    html += '<div class="qmeta"><span>سؤال ' + (P.i + 1) + ' من ' + P.max + '</span><span>' + esc(topic ? topic.ar : '') + '</span></div>';
    html += '<div class="qprog"><i style="width:' + Math.round(P.i / P.max * 100) + '%"></i></div>';
    html += '<div class="card"><div class="qt" style="font-weight:600;font-size:16.5px;margin-bottom:12px">' + esc(q.q) + '</div><div id="plOpts">';
    q.opts.forEach(function (o, i) {
      html += '<button class="opt" data-o="' + i + '"><span class="k">' + 'أبجد'[i] + '</span><span>' + esc(o) + '</span></button>';
    });
    html += '</div><div id="plFb" class="fb" style="display:none"></div></div>';
    setView(html);
    var answered = false;
    document.getElementById('plOpts').addEventListener('click', function (e) {
      var b = e.target.closest('.opt'); if (!b || answered) return;
      /* one tap answers one question: a second tap used to record a phantom
         answer and skip the next question, which skewed the whole report */
      answered = true;
      Array.prototype.forEach.call(this.querySelectorAll('.opt'), function (o) { o.disabled = true; });
      var oi = +b.getAttribute('data-o');
      var ok = oi === q.a;
      Array.prototype.forEach.call(this.querySelectorAll('.opt'), function (o, i) {
        if (i === q.a) o.classList.add('ok'); else if (i === oi) o.classList.add('bad');
      });
      var ts = P.topics[q.topic];
      ts.asked++; if (ok) ts.correct++;
      ts.ability = ok ? Math.min(3, q.level + 0.6) : Math.max(1, q.level - 0.7);
      P.asked.push(q.id); P.answers.push({ id: q.id, topic: q.topic, level: q.level, ok: ok });
      var fb = document.getElementById('plFb');
      fb.style.display = 'block';
      fb.className = 'fb ' + (ok ? 'ok' : 'no');
      fb.innerHTML = (ok ? '<b>صح.</b> ' : '<b>الإجابة الصح: ' + esc(q.opts[q.a]) + '.</b> ') + esc(q.why || '');
      P.i++;
      savePlacementRun();
      var btn = el('button', { class: 'btn sm', style: 'margin-top:10px' }, P.i >= P.max ? 'شوف التقرير' : 'السؤال التالي');
      btn.addEventListener('click', drawQuestion);
      fb.appendChild(btn);
    });
  }
  function finishTest() {
    var topics = {}, totalPts = 0, gotPts = 0;
    PLACE.topics.forEach(function (t) { topics[t.id] = { asked: 0, correct: 0 }; });
    P.answers.forEach(function (a) {
      topics[a.topic].asked++;
      if (a.ok) { topics[a.topic].correct++; gotPts += a.level; }
      totalPts += a.level;
    });
    var pct = totalPts ? Math.round(gotPts / totalPts * 100) : 0;
    var label = pct < 35 ? 'مبتدئ — تبدأ من الصفر' : pct < 55 ? 'أساسي — عندك أساس بسيط' : pct < 75 ? 'متوسط — فاهم ومحتاج تدريب' : 'متقدم — جاهز لشغل حقيقي';
    S.placement = { done: true, at: Date.now(), pct: pct, label: label, topics: topics, answers: P.answers };
    save();
    P = null;
    savePlacementRun();
    drawReport(S.placement);
  }
  function topicScore(pl, id) {
    var t = pl.topics[id] || { asked: 0, correct: 0 };
    return t.asked ? Math.round(t.correct / t.asked * 100) : 0;
  }
  function drawReport(pl) {
    var html = '<div class="crumbs"><a href="#/">الرئيسية</a> / تحديد المستوى</div>';
    html += '<div class="card"><span class="pill">تقرير تحديد المستوى</span>';
    html += '<div class="lvl" style="color:' + (pl.pct >= 55 ? '#3ddc97' : '#ffb84d') + '">' + pl.pct + '%</div>';
    html += '<h1 style="margin-top:0;font-size:19px">' + esc(pl.label) + '</h1>';
    html += '<p class="small muted">اتحسب من ' + (pl.answers ? pl.answers.length : 0) + ' سؤال، ووزن كل سؤال حسب صعوبته.</p></div>';

    html += '<div class="card"><h2 style="margin-top:0;font-size:16.5px">مستواك في كل جزء</h2>';
    var gaps = [];
    PLACE.topics.forEach(function (t) {
      var sc = topicScore(pl, t.id);
      var cls = sc < 50 ? 'low' : sc < 75 ? 'mid' : '';
      html += '<div class="score-row"><span class="nm">' + esc(t.ar) + '</span><span class="b"><i class="' + cls + '" style="width:' + sc + '%"></i></span><span class="v">' + sc + '%</span></div>';
      if (sc < 75) gaps.push({ id: t.id, ar: t.ar, sc: sc, stage: t.stage });
    });
    html += '</div>';

    html += '<div class="grid two">';
    html += '<div class="card"><h2 style="margin-top:0;font-size:16.5px">القوي عندك</h2>';
    var strong = PLACE.topics.filter(function (t) { return topicScore(pl, t.id) >= 75; });
    if (strong.length) { html += '<ul style="padding-inline-start:18px;margin:0">'; strong.forEach(function (t) { html += '<li>' + esc(t.ar) + ' (' + topicScore(pl, t.id) + '%)</li>'; }); html += '</ul>'; }
    else html += '<p class="small muted">لسه مفيش جزء وصل 75%. طبيعي لو مبتدئ، وهيتغير بعد أول مرحلتين.</p>';
    html += '</div>';
    html += '<div class="card"><h2 style="margin-top:0;font-size:16.5px">الناقص عندك</h2>';
    if (gaps.length) { html += '<ul style="padding-inline-start:18px;margin:0">'; gaps.forEach(function (g) { html += '<li>' + esc(g.ar) + ' (' + g.sc + '%)</li>'; }); html += '</ul>'; }
    else html += '<p class="small muted">مفيش جزء تحت 75%. روّح على المشروع النهائي ومراجعة المقابلات.</p>';
    html += '</div></div>';

    html += '<div class="card"><h2 style="margin-top:0;font-size:16.5px">ترتيب المذاكرة المقترح</h2>';
    var order = PLACE.order.slice();
    var plan = order.map(function (id) { return { id: id, sc: topicScore(pl, id) }; });
    var i = 0;
    html += '<ol style="padding-inline-start:20px">';
    plan.forEach(function (p) {
      var t = PLACE.topics.filter(function (x) { return x.id === p.id; })[0];
      var st = STAGE_BY_ID[p.stage || (t && t.stage)];
      if (!t) return;
      var why = p.sc >= 75 ? 'قوي — مراجعة سريعة بس' : p.sc >= 50 ? 'نص نص — محتاج تدريب على التمارين' : 'ابدأ من هنا: الأساس لسه مش ثابت';
      html += '<li style="margin-bottom:8px"><b>' + esc(t.ar) + '</b> — ' + esc(why);
      if (st) html += ' · <a href="#/stage/' + esc(st.id) + '">مرحلة ' + esc(st.title) + '</a>';
      html += '</li>';
    });
    html += '</ol>';
    html += '<p class="small muted">القاعدة: متسيبش جزء تحت 75% وتعدّي للي بعده، لأن كل مرحلة بتعتمد على اللي قبلها.</p></div>';
    html += '<div class="row"><a class="btn mint" href="#/lesson/' + esc(nextLesson().id) + '">ابدأ من أول درس ناقص</a><button class="btn ghost" id="plAgain">أعد الاختبار</button></div>';
    setView(html);
    document.getElementById('plAgain').addEventListener('click', function () { S.placement = null; save(); startTest(); });
  }

  /* ---------------- backup: export / import ---------------- */
  var EXPORT_KIND = 'dataforge-progress';
  var EXPORT_VERSION = 1;

  function pad2(n) { return (n < 10 ? '0' : '') + n; }
  function fileStamp(d) {
    return d.getFullYear() + '-' + pad2(d.getMonth() + 1) + '-' + pad2(d.getDate()) + '-' + pad2(d.getHours()) + pad2(d.getMinutes());
  }
  function exportText() {
    return JSON.stringify({
      app: 'DataForge',
      kind: EXPORT_KIND,
      version: EXPORT_VERSION,
      exportedAt: new Date().toISOString(),
      lessonsInCourse: LESSONS.length,
      state: S
    }, null, 2);
  }
  function downloadProgress() {
    var name = 'dataforge-progress-' + fileStamp(new Date()) + '.json';
    try {
      var text = exportText();
      var blob = new Blob([text], { type: 'application/json' });
      var url = URL.createObjectURL(blob);
      var a = document.createElement('a');
      a.href = url;
      a.download = name;
      a.rel = 'noopener';
      document.body.appendChild(a);
      a.click();
      setTimeout(function () { try { URL.revokeObjectURL(url); } catch (e) {} if (a.parentNode) a.parentNode.removeChild(a); }, 5000);
      toast('نزلت النسخة: ' + name);
    } catch (e) {
      toast('مقدرتش أنزل الملف. جرّب من متصفح تاني.');
    }
  }

  function num(v) { return typeof v === 'number' && isFinite(v) ? v : 0; }
  function isObj(v) { return !!v && typeof v === 'object' && !Array.isArray(v); }

  /* Turn whatever came out of the file into a clean state, keeping only fields
     the app understands. Returns null when the payload is not usable at all. */
  function cleanState(raw) {
    if (!isObj(raw)) return null;
    if (!isObj(raw.lessons)) return null;
    var out = { lessons: {}, placement: null, last: null, started: num(raw.started) || Date.now() };
    var kept = 0, skipped = 0, id;
    for (id in raw.lessons) {
      if (!Object.prototype.hasOwnProperty.call(raw.lessons, id)) continue;
      if (!BYID[id]) { skipped++; continue; }
      var l = raw.lessons[id];
      if (!isObj(l)) { skipped++; continue; }
      var c = {};
      if (l.read) c.read = 1;
      if (l.practice) c.practice = 1;
      if (isObj(l.quiz)) {
        var s = Math.max(0, Math.floor(num(l.quiz.s)));
        var t = Math.max(0, Math.floor(num(l.quiz.t)));
        if (t > 0) c.quiz = { s: Math.min(s, t), t: t };
      }
      if (Object.keys(c).length) { out.lessons[id] = c; kept++; }
    }
    if (typeof raw.last === 'string' && BYID[raw.last]) out.last = raw.last;
    var p = raw.placement;
    if (isObj(p) && p.done) {
      var topics = {};
      if (isObj(p.topics)) {
        for (var k in p.topics) {
          if (!Object.prototype.hasOwnProperty.call(p.topics, k)) continue;
          var tt = p.topics[k];
          if (isObj(tt)) topics[k] = { asked: Math.max(0, Math.floor(num(tt.asked))), correct: Math.max(0, Math.floor(num(tt.correct))) };
        }
      }
      var answers = [];
      if (Array.isArray(p.answers)) p.answers.forEach(function (a) {
        if (isObj(a)) answers.push({ id: String(a.id == null ? '' : a.id), level: num(a.level), correct: a.correct ? 1 : 0, topic: a.topic == null ? null : String(a.topic) });
      });
      out.placement = {
        done: true,
        at: num(p.at) || Date.now(),
        pct: Math.min(100, Math.max(0, Math.round(num(p.pct)))),
        label: String(p.label == null ? '' : p.label).slice(0, 120),
        topics: topics,
        answers: answers
      };
    }
    return { state: out, kept: kept, skipped: skipped };
  }

  /* Read a backup file. Nothing here touches S: a bad file cannot change progress. */
  function readBackup(text) {
    if (typeof text !== 'string' || !text.length) return { error: 'الملف فاضي.' };
    if (text.length > 4 * 1024 * 1024) return { error: 'الملف كبير أكتر من أي نسخة تقدم.' };
    var obj;
    try { obj = JSON.parse(text); } catch (e) { return { error: 'الملف مش مقروء، ممكن يكون ناقص أو مش JSON.' }; }
    if (!isObj(obj)) return { error: 'محتوى الملف مش نسخة من DataForge.' };
    if (obj.kind !== EXPORT_KIND) return { error: 'الملف ده مش نسخة تقدم من DataForge.' };
    var v = Math.floor(num(obj.version));
    if (v < 1) return { error: 'الملف مالوش إصدار صالح.' };
    if (v > EXPORT_VERSION) return { error: 'الملف من إصدار أحدث من التطبيق.' };
    var cleaned = cleanState(obj.state);
    if (!cleaned) return { error: 'بيانات التقدم جوه الملف ناقصة أو مش سليمة.' };
    return { state: cleaned.state, kept: cleaned.kept, skipped: cleaned.skipped, exportedAt: obj.exportedAt || null };
  }

  function mergeLesson(a, b) {
    var out = {};
    if ((a && a.read) || (b && b.read)) out.read = 1;
    if ((a && a.practice) || (b && b.practice)) out.practice = 1;
    var qa = a && a.quiz, qb = b && b.quiz;
    if (qa && qb) {
      var ra = qa.t ? qa.s / qa.t : 0, rb = qb.t ? qb.s / qb.t : 0;
      out.quiz = rb > ra ? { s: qb.s, t: qb.t } : { s: qa.s, t: qa.t };
    } else if (qa) out.quiz = { s: qa.s, t: qa.t };
    else if (qb) out.quiz = { s: qb.s, t: qb.t };
    return out;
  }

  function sameQuiz(a, b) {
    if (!a && !b) return true;
    if (!a || !b) return false;
    return a.s === b.s && a.t === b.t;
  }
  function lessonChanged(before, after) {
    return !!(after.read && !before.read) ||
      !!(after.practice && !before.practice) ||
      !sameQuiz(before.quiz, after.quiz);
  }

  /* Merge: never delete, never go backwards. Per lesson the further-along value
     wins (read/practice stick, the higher quiz ratio wins); the newer placement
     report wins; the earliest start date is kept. */
  function mergeState(incoming) {
    var out = {
      lessons: {},
      placement: S.placement,
      last: S.last || incoming.last || null,
      started: Math.min(num(S.started) || Date.now(), num(incoming.started) || Date.now())
    };
    var added = 0, improved = 0, ids = {}, id;
    for (id in S.lessons) if (Object.prototype.hasOwnProperty.call(S.lessons, id)) ids[id] = 1;
    for (id in incoming.lessons) if (Object.prototype.hasOwnProperty.call(incoming.lessons, id)) ids[id] = 1;
    for (id in ids) {
      if (!BYID[id]) continue;
      var mine = S.lessons[id], theirs = incoming.lessons[id];
      var merged = mergeLesson(mine, theirs);
      out.lessons[id] = merged;
      if (!mine && theirs) added++;
      else if (mine && lessonChanged(mine, merged)) improved++;
    }
    var pa = S.placement, pb = incoming.placement;
    if (pb && (!pa || num(pb.at) > num(pa.at))) out.placement = pb;
    return { state: out, added: added, improved: improved };
  }

  function rejectImport(msg) {
    toast('اتلغى: ' + msg);
    var note = document.getElementById('importNote');
    if (note) { note.textContent = 'الملف اترفض: ' + msg + ' تقدمك زي ما هو، مفيش حاجة اتغيرت.'; note.className = 'fb bad'; note.style.display = ''; }
  }
  function importProgress(file) {
    if (!file) return;
    if (file.size > 4 * 1024 * 1024) { rejectImport('الملف كبير أكتر من أي نسخة تقدم.'); return; }
    var fr = new FileReader();
    fr.onerror = function () { rejectImport('مقدرتش أقرا الملف.'); };
    fr.onload = function () {
      var res = readBackup(String(fr.result || ''));
      if (res.error) { rejectImport(res.error); return; }
      var st = res.state;
      var nLessons = Object.keys(st.lessons).length;
      var when = res.exportedAt ? new Date(res.exportedAt) : null;
      var lines = [];
      lines.push('الملف فيه تقدم في ' + nLessons + ' درس' + (st.placement ? '، ونتيجة تحديد مستوى ' + st.placement.pct + '%' : '') + '.');
      if (when && !isNaN(when.getTime())) lines.push('تاريخ النسخة: ' + when.toLocaleDateString('ar-EG'));
      if (res.skipped) lines.push(res.skipped + ' عنصر في الملف مش موجود في الكورس وهيتجاهل.');
      lines.push('هيتضاف على تقدمك الحالي، ومفيش حاجة هتتمسح: لكل درس هيتحفظ الأبعد (الشرح والتمرين ثابتين، والنتيجة الأعلى هي اللي تفضل).');
      lines.push('نكمّل؟');
      if (!confirm(lines.join('\n\n'))) { toast('اتلغى الاستيراد، تقدمك زي ما هو'); return; }
      var m = mergeState(st);
      S = m.state;
      save();
      toast('تم الاستيراد: ' + m.added + ' درس اتضاف' + (m.improved ? '، و' + m.improved + ' نتيجة اتحسنت' : ''));
      route();
    };
    fr.readAsText(file);
  }

  /* ---------------- progress ---------------- */
  function renderProgress() {
    var ov = overall();
    var html = '<div class="crumbs"><a href="#/">الرئيسية</a> / تقدمي</div><h1>تقدمي</h1>';
    html += '<div class="card"><div class="spread"><b>' + ov.done + ' من ' + ov.total + ' درس مكتمل</b><span class="pill">' + ov.pct + '%</span></div><div class="bar"><i style="width:' + ov.pct + '%"></i></div>';
    html += '<p class="small muted" style="margin:10px 0 0">الدرس بيتحسب لما تقرا الشرح، وتحل التمرين، وتجيب 60% في اختباره.</p></div>';
    html += '<div class="card">';
    COURSE.stages.forEach(function (st) {
      var ss = stageStats(st);
      html += '<div class="score-row"><span class="nm"><a href="#/stage/' + esc(st.id) + '">' + esc(st.title) + '</a></span><span class="b"><i style="width:' + ss.pct + '%"></i></span><span class="v">' + ss.done + '/' + ss.total + '</span></div>';
    });
    html += '</div>';
    if (S.placement) {
      html += '<div class="card"><div class="spread"><b>تحديد المستوى</b><span class="pill">' + esc(S.placement.label) + '</span></div><p class="small muted" style="margin:8px 0 10px">آخر اختبار: ' + esc(S.placement.pct) + '% — <a href="#/placement">شوف التقرير كامل</a></p></div>';
    }
    html += '<div class="card"><h2 style="margin-top:0;font-size:16.5px">بياناتك</h2><p class="small muted">كل حاجة محفوظة على جهازك في المتصفح. مفيش حساب ولا سيرفر، ومفيش حاجة بتترفع. لو مسحت بيانات المتصفح أو غيّرت الجهاز، التقدم بيضيع — عشان كده فيه نسخة احتياطية.</p>';
    html += '<div class="row" style="margin:4px 0 10px"><button class="btn mint sm" id="exportBtn">نزّل نسخة احتياطية</button><button class="btn ghost sm" id="importBtn">استورد نسخة</button></div>';
    html += '<p class="small muted" style="margin:0 0 12px">النسخة ملف صغير فيه كل تقدمك ونتيجة تحديد المستوى. الاستيراد بيضيف على اللي عندك ومش بيمسح حاجة.</p>';
    html += '<p class="fb" id="importNote" style="display:none"></p>';
    html += '<input type="file" id="importFile" accept="application/json,.json" style="display:none">';
    html += '<button class="btn ghost sm" id="reset">مسح التقدم والبدء من جديد</button></div>';
    setView(html);
    document.getElementById('exportBtn').addEventListener('click', downloadProgress);
    var importFile = document.getElementById('importFile');
    document.getElementById('importBtn').addEventListener('click', function () { importFile.value = ''; importFile.click(); });
    importFile.addEventListener('change', function () { if (importFile.files && importFile.files[0]) importProgress(importFile.files[0]); });
    document.getElementById('reset').addEventListener('click', function () {
      if (!confirm('متأكد إنك عايز تمسح كل التقدم؟ الخطوة دي مش بترجع.')) return;
      S = { lessons: {}, placement: null, last: null, started: Date.now() }; save();
      toast('اتمسح التقدم'); route();
    });
  }

  /* ---------------- init ---------------- */
  if (!location.hash) location.hash = '#/';
  route();
  if (stateUnreadable) setTimeout(function () { warnBar('تقدمك المحفوظ مقروء غلط، فبدأنا من الأول. النص القديم محفوظ في المتصفح.'); }, 300);
})();

/* ui/hwk/hwk.js —— 作业编辑器：先写本地，再谈上云
 * ---------------------------------------------------------------
 * 这个窗口不加载站点（断网也能用），所以它只跟主进程打交道：
 *   hwk.action('list'|'read'|'save'|'snapshot'|'sync'|'flush'|'close'…)
 * 「保存到本地」写 userData/hwk；「同步到云端」先在本机出快照再上传，
 * 上传失败会自动进队列，下次点一下就好。
 *
 * 「常用内容」：每科可以点「＋ 常用」用控件填一条（作业本 / 试卷 / 错题 /
 * 背诵…），插入的是格式.js 定义的**标记行**（磁盘上人也能看懂），显示时
 * 再解析回结构，画成 icon + 文字。编辑中的结构以 JSON 存在 localStorage
 * 草稿里 —— 手动「保存到本地」成功后草稿即删除。
 */
(function () {
  'use strict';

  var $ = function (id) { return document.getElementById(id); };
  var F = window.HwkFmt;
  var P = window.HwkPresets;
  var DRAFT_KEY = 'hwk.draft.v1';
  var state = null;
  var current = { date: '', id: '', title: '' };
  var dirty = false;

  function act(name, payload) {
    return window.hwk.action(name, payload);
  }

  function setStatus(text, kind) {
    var el = $('status');
    el.textContent = text || '';
    el.className = 'status' + (kind ? ' ' + kind : '');
  }

  function pad(n) { return String(n).padStart(2, '0'); }
  function todayStr() {
    var d = new Date();
    return d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate());
  }
  function idFromDate(date) {
    var m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(date || ''));
    return m ? 'n' + m[1].slice(2) + m[2] + m[3] : '';
  }

  /* ── 图标（inline SVG，颜色跟随 token） ── */
  var ICONS = {
    book: '<svg viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.3" stroke-linecap="round" stroke-linejoin="round"><path d="M3.5 3h6A1.5 1.5 0 0 1 11 4.5V13H5a1.5 1.5 0 0 1-1.5-1.5z"/><path d="M3.5 11.5A1.5 1.5 0 0 1 5 10h6"/></svg>',
    paper: '<svg viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.3" stroke-linecap="round" stroke-linejoin="round"><rect x="3.5" y="2.5" width="9" height="11" rx="1.2"/><path d="M5.8 5.6h4.4M5.8 8h4.4M5.8 10.4h2.8"/></svg>',
    pen: '<svg viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.3" stroke-linecap="round" stroke-linejoin="round"><path d="M3 13l1-3.2 6.6-6.6 2.2 2.2L6.2 12z"/><path d="M9.6 4.6l1.8 1.8"/></svg>',
    recite: '<svg viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.3" stroke-linecap="round" stroke-linejoin="round"><path d="M8 2.6a2.1 2.1 0 0 1 2.1 2.1v3.4a2.1 2.1 0 0 1-4.2 0V4.7A2.1 2.1 0 0 1 8 2.6z"/><path d="M4.7 7.4a3.3 3.3 0 0 0 6.6 0M8 10.7v2.4M6.2 13.4h3.6"/></svg>',
    dictate: '<svg viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.3" stroke-linecap="round" stroke-linejoin="round"><path d="M3 13l1-3 6.5-6.5 2 2L6 12z"/><path d="M4 13h9"/></svg>',
    open: '<svg viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.3" stroke-linecap="round" stroke-linejoin="round"><path d="M2.5 4.2h3.6L8 6h5.5v7.3h-11z"/><path d="M2.5 4.2v9.1"/></svg>',
    text: '<svg viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.3" stroke-linecap="round" stroke-linejoin="round"><path d="M3.5 4.2h9M8 4.2v8.3M5.8 12.5h4.4"/></svg>',
  };

  /* ── 草稿：任何编辑都自动进 localStorage，手动保存成功后删除 ── */
  var draftTimer = null;
  function readDraft() {
    try {
      var raw = localStorage.getItem(DRAFT_KEY);
      if (!raw) return null;
      var d = JSON.parse(raw);
      return d && d.form && typeof d.form === 'object' ? d : null;
    } catch (e) { return null; }
  }
  function writeDraftNow() {
    try {
      localStorage.setItem(DRAFT_KEY, JSON.stringify({ form: collect(), at: Date.now() }));
    } catch (e) { /* 配额满了也不挡编辑 */ }
  }
  function saveDraft() {
    clearTimeout(draftTimer);
    draftTimer = setTimeout(writeDraftNow, 350);
  }
  function clearDraft() {
    clearTimeout(draftTimer);
    try { localStorage.removeItem(DRAFT_KEY); } catch (e) {}
  }

  /* ── 科目行 ── */
  function iconEl(kind) {
    var s = document.createElement('span');
    s.className = 'ic';
    s.innerHTML = ICONS[kind] || ICONS.text;
    return s;
  }

  function removeLine(ta, index) {
    var lines = ta.value.split(/\r?\n/);
    lines.splice(index, 1);
    ta.value = lines.join('\n');
    markDirty();
    ta.dispatchEvent(new Event('input'));
  }

  function renderItems(ta, list, countEl) {
    list.textContent = '';
    var lines = ta.value.split(/\r?\n/);
    var shown = 0;
    lines.forEach(function (line, i) {
      if (!line.trim()) return;
      var item = F.parseLine(line);
      if (!item) return;
      shown++;
      var li = document.createElement('li');
      li.className = 'item';
      li.appendChild(iconEl(F.iconKey(item)));
      var tx = document.createElement('span');
      tx.className = 'tx';
      tx.textContent = F.renderItem(item);
      tx.title = tx.textContent;
      li.appendChild(tx);
      var rm = document.createElement('button');
      rm.type = 'button';
      rm.className = 'rm';
      rm.textContent = '×';
      rm.title = '删掉这一条';
      rm.setAttribute('aria-label', '删掉这一条');
      rm.addEventListener('click', function () { removeLine(ta, i); });
      li.appendChild(rm);
      list.appendChild(li);
    });
    countEl.textContent = shown ? shown + ' 条' : '';
  }

  function subjectRow(name, text) {
    var row = document.createElement('div');
    row.className = 'subj';

    var n = document.createElement('input');
    n.type = 'text';
    n.value = name || '';
    n.setAttribute('aria-label', '科目名');
    n.addEventListener('input', markDirty);

    var main = document.createElement('div');
    main.className = 'subj-main';

    var t = document.createElement('textarea');
    t.rows = 2;
    t.value = text || '';
    t.placeholder = '这一科的作业内容；也可以点下面「＋ 常用」用控件填';
    t.setAttribute('aria-label', (name || '科目') + '的内容');

    var tools = document.createElement('div');
    tools.className = 'subj-tools';
    var add = document.createElement('button');
    add.type = 'button';
    add.className = 'mini';
    add.innerHTML = '<svg viewBox="0 0 16 16" width="13" height="13" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" aria-hidden="true"><path d="M8 3.2v9.6M3.2 8h9.6"/></svg>常用';
    add.title = '用控件填一条常用内容';
    var cnt = document.createElement('span');
    cnt.className = 'subj-count';
    tools.appendChild(add);
    tools.appendChild(cnt);

    var list = document.createElement('ul');
    list.className = 'items';

    main.appendChild(t);
    main.appendChild(tools);
    main.appendChild(list);

    var del = document.createElement('button');
    del.type = 'button';
    del.className = 'del';
    del.title = '删掉这一科';
    del.setAttribute('aria-label', '删掉这一科');
    del.textContent = '×';
    del.addEventListener('click', function () { row.remove(); markDirty(); });

    row.appendChild(n);
    row.appendChild(main);
    row.appendChild(del);

    function refresh() { renderItems(t, list, cnt); }
    t.addEventListener('input', function () { refresh(); markDirty(); });
    add.addEventListener('click', function () { openTpl(t); });
    refresh();
    return row;
  }

  function addSubject(name, text) {
    var row = subjectRow(name, text);
    $('subjects').appendChild(row);
    return row;
  }

  function collect() {
    var subjects = [];
    Array.prototype.forEach.call($('subjects').querySelectorAll('.subj'), function (row) {
      var inputs = row.querySelectorAll('input, textarea');
      var name = inputs[0].value.trim();
      var text = inputs[1].value;
      if (!name || !text.trim()) return;
      subjects.push({ name: name, text: text });
    });
    return {
      date: $('date').value,
      title: $('title').value.trim(),
      subjects: subjects,
      notes: $('notes').value,
    };
  }

  function markDirty() {
    dirty = true;
    setStatus('改过了 · 还没保存到本地', '');
    saveDraft();
  }

  /* ── 渲染 ── */
  /* 列表只显示「哪一天 + 标题」：不显示有没有同步过（用户要求） */
  function renderDays() {
    var list = $('days');
    list.textContent = '';
    $('count').textContent = state ? state.records.length + ' 天' : '';
    (state && state.records ? state.records : []).forEach(function (r) {
      var li = document.createElement('li');
      var b = document.createElement('button');
      b.type = 'button';
      if (r.id === current.id) b.className = 'on';

      var t = document.createElement('b');
      t.textContent = (r.date || r.id);
      var s = document.createElement('em');
      s.textContent = r.title || '(没有标题)';
      b.appendChild(t);
      b.appendChild(s);
      b.addEventListener('click', function () { loadDay(r.id); });
      li.appendChild(b);
      list.appendChild(li);
    });
  }

  function fill(form) {
    $('date').value = form.date || todayStr();
    $('title').value = form.title || '';
    $('notes').value = form.notes || '';
    $('subjects').textContent = '';
    var subs = (form.subjects && form.subjects.length) ? form.subjects : ((state && state.defaultSubjects) || []).map(function (n) { return { name: n, text: '' }; });
    subs.forEach(function (s) { addSubject(s.name, s.text); });
    $('hintId').textContent = 'id：' + (form.id || idFromDate($('date').value) || '（按日期生成）');
    dirty = false;
  }

  function blank() {
    clearDraft();
    current = { date: todayStr(), id: '', title: '' };
    fill({ date: todayStr(), subjects: [], notes: '' });
    setStatus('新的一天 · 还没保存', '');
    renderDays();
  }

  function loadDay(id) {
    act('read', { id: id }).then(function (res) {
      if (!res || res.error || !res.form) { setStatus('读不到这一天：' + id, 'bad'); return; }
      clearDraft();
      current = { date: res.form.date, id: res.id, title: res.form.title };
      fill(res.form);
      setStatus('已载入 ' + (res.form.date || res.id), '');
      renderDays();
    }).catch(function (e) { setStatus('读失败：' + e.message, 'bad'); });
  }

  /* ── 动作 ── */
  function saveLocal() {
    var input = collect();
    if (!input.date) { setStatus('先选日期', 'bad'); return Promise.resolve(); }
    $('btnSave').disabled = true;
    return act('save', { input: input }).then(function (res) {
      $('btnSave').disabled = false;
      if (res && res.error) { setStatus('保存失败：' + res.error, 'bad'); return; }
      clearDraft();
      if (res && res.notes && res.notes.length) setStatus(res.notes.join('；'), '');
      if (res && res.state) { state = res.state; }
      current = { date: input.date, id: (res && res.record && res.record.id) || idFromDate(input.date), title: (res && res.record && res.record.title) || '' };
      dirty = false;
      setStatus('已保存到本地', 'ok');
      renderDays();
    }).catch(function (e) { $('btnSave').disabled = false; setStatus('保存失败：' + e.message, 'bad'); });
  }

  function syncCloud() {
    $('btnSync').disabled = true;
    setStatus('正在同步…', '');
    act('sync').then(function (res) {
      $('btnSync').disabled = false;
      if (res && res.state) state = res.state;
      if (res && res.ok) {
        setStatus('已提交到云端收件箱（' + (res.uploaded ? res.uploaded.count : 0) + ' 个文件）', 'ok');
      } else if (res && res.queued) {
        setStatus('现在连不上云端，已放进本机队列（' + res.queued.files.length + ' 个文件），联网后点这里再试', 'bad');
      } else {
        setStatus('同步没成功：' + ((res && (res.error || res.reason)) || '未知原因'), 'bad');
      }
      renderDays();
    }).catch(function (e) { $('btnSync').disabled = false; setStatus('同步失败：' + e.message, 'bad'); });
  }

  /* 「应用」：本机 → 内置静态站点副本（离线浏览 / 打包用的是那份），并重建作业清单 */
  function shortPath(p) {
    var parts = String(p || '').split(/[\\/]+/).filter(Boolean);
    return parts.length > 3 ? '…/' + parts.slice(-3).join('/') : String(p || '');
  }

  function applyBundled() {
    var btn = $('btnApply');
    btn.disabled = true;
    setStatus('正在写进内置站点…', '');
    var first = dirty ? saveLocal() : Promise.resolve();
    first.then(function () {
      return act('apply');
    }).then(function (res) {
      btn.disabled = false;
      if (res && res.state) state = res.state;
      var statusEl = $('status');
      if (res && res.ok) {
        statusEl.title = res.dir || '';
        setStatus('已应用 ' + res.copied.length + ' 天 → ' + shortPath(res.dir)
          + '（清单：' + ((res.manifests && res.manifests.length) ? res.manifests.join('、') : '无变化') + '）', 'ok');
      } else {
        setStatus('应用没成功：' + ((res && (res.reason || res.error)) || '未知原因'), 'bad');
      }
      renderDays();
    }).catch(function (e) {
      btn.disabled = false;
      setStatus('应用失败：' + e.message, 'bad');
    });
  }

  function flush() {
    act('flush').then(function (res) {
      if (res && res.state) state = res.state;
      if (res && res.ok && res.done && res.done.length) setStatus('队列已传完（' + res.done.length + ' 份）', 'ok');
      renderDays();
    }).catch(function () {});
  }

  /* ═══════════════════════════════════════════════════
     常用内容：内置模板 / 自定义预设 → 控件 → 标记行
     ═══════════════════════════════════════════════════ */

  var TEMPLATES = [
    { id: '作业本', label: '作业本', kind: 'book', book: '作业本' },
    { id: '名师面对面', label: '名师面对面', kind: 'book', book: '名师面对面' },
    { id: '精彩练习', label: '精彩练习', kind: 'book', book: '精彩练习' },
    { id: '试卷', label: '试卷完成', kind: 'paper' },
    { id: '错题', label: '做错题', kind: 'mistakes' },
    { id: '试卷数量', label: '试卷完成＋数量', kind: 'paper', withCount: true },
    { id: '背诵', label: '记忆并背诵', kind: 'recite' },
    { id: '默写', label: '记忆并默写', kind: 'dictate' },
    { id: '教材', label: '完成教材', kind: 'textbook' },
    { id: '自定义', label: '自定义', kind: 'custom' },
  ];

  var KIND_LABELS = {
    book: '作业本 / 名师面对面 / 精彩练习',
    paper: '试卷完成',
    mistakes: '做错题',
    recite: '记忆并背诵',
    dictate: '记忆并默写',
    textbook: '完成教材',
    custom: '自定义',
  };

  /* 自定义预设：存 localStorage（不是作业数据，保存/应用都不会清掉） */
  var PRESET_KEY = 'hwk.presets.v1';

  function loadPresets() {
    try {
      var raw = localStorage.getItem(PRESET_KEY);
      if (!raw) return [];
      var d = JSON.parse(raw);
      return P.normalizeList(d && d.list ? d.list : d);
    } catch (e) { return []; }
  }
  function savePresets() {
    try { localStorage.setItem(PRESET_KEY, JSON.stringify({ list: presets })); } catch (e) {}
  }
  var presets = loadPresets();

  function presetTemplates() {
    return presets.map(function (p) {
      return { id: 'p:' + p.id, label: p.label, kind: p.kind, book: p.book, preset: p };
    });
  }
  function allTemplates() { return TEMPLATES.concat(presetTemplates()); }

  /* 内置模板默认带自己的书名（名师面对面 / 精彩练习不能被统一成作业本） */
  function blankState(kind, book) {
    return {
      kind: kind, subject: '无', subjectText: '',
      book: book || '作业本', vol: '①', volText: '', p1: '', p2: '', name: '', done: '', count: '',
      qnums: [], qtext: '', text: '', fills: {}, paren: false, note: '',
      label: '', icon: P.iconForKind(kind),
    };
  }
  function stateFromPreset(p) {
    return {
      kind: p.kind, subject: p.subject, subjectText: p.subjectText,
      book: p.book, vol: p.vol, volText: p.volText,
      p1: p.p1, p2: p.p2, name: p.name, done: p.done,
      count: p.count, qnums: (p.qnums || []).slice(), qtext: p.qtext, text: p.text,
      fills: {}, paren: !!p.paren, note: p.note || '',
      label: p.label, icon: p.icon,
    };
  }

  var tplState = {};
  TEMPLATES.forEach(function (t) { tplState[t.id] = blankState(t.kind, t.book); });

  var tplTarget = null;
  var tplActive = '作业本';
  var tplReturnFocus = null;

  function tplById(id) {
    if (id === 'new') {
      var ns = tplState['new'] || blankState('book');
      return { id: 'new', label: '新建预设', kind: ns.kind, book: ns.book };
    }
    var list = allTemplates();
    for (var i = 0; i < list.length; i++) if (list[i].id === id) return list[i];
    return TEMPLATES[0];
  }

  function activeState() {
    var t = tplById(tplActive);
    if (!tplState[t.id]) tplState[t.id] = t.preset ? stateFromPreset(t.preset) : blankState(t.kind, t.book);
    return tplState[t.id];
  }

  function buildTplItem() {
    var t = tplById(tplActive);
    var st = activeState();
    var note = st.paren ? String(st.note || '').trim() : '';
    var vol = P.volLabel(st);
    switch (t.kind) {
      case 'book':
        return {
          kind: 'book', book: st.book || t.book || '作业本',
          vol: vol, pages: F.normalizePages(st.p1, st.p2),
          qs: String(st.qtext || '').trim()
            ? { nums: [], text: String(st.qtext).trim() }
            : { nums: (st.qnums || []).slice(), text: '' },
          note: note,
        };
      case 'paper':
        return {
          kind: 'paper', name: String(st.name || '').trim(),
          done: (t.withCount || t.preset || tplActive === 'new') ? String(st.done || '').trim() : '',
          note: note,
        };
      case 'mistakes':
        return { kind: 'mistakes', count: F.toNum(st.count) || '', note: note };
      case 'recite':
      case 'dictate':
      case 'textbook':
        return {
          kind: t.kind,
          pages: F.normalizePages(st.p1, st.p2),
          qs: String(st.qtext || '').trim()
            ? { nums: [], text: String(st.qtext).trim() }
            : { nums: (st.qnums || []).slice(), text: '' },
          note: note,
        };
      default:
        return { kind: 'custom', text: P.applyFills(st.text, st.fills || {}), note: note };
    }
  }

  function previewText() {
    var line = F.renderItem(buildTplItem());
    return line || '（把上面的空填一下）';
  }

  function refreshPreview() {
    var st = activeState();
    var item = buildTplItem();
    var ok = !!F.renderItem(item);
    /* 错题必须有个数量，不然插进去是「做 道错题」 */
    if (item.kind === 'mistakes') ok = ok && !!item.count;
    /* 自定义模板里有 %a 还没填：先别让插，免得插进去一个 [a] */
    var missing = item.kind === 'custom' ? P.missingFills(st.text, st.fills || {}) : [];
    if (missing.length) ok = false;
    if (tplActive === 'new') ok = false; /* 正在编辑预设，不能「插入」 */
    $('tplIcon').innerHTML = ICONS[F.iconKey(item)] || ICONS.text;
    $('tplPreview').textContent = previewText();
    $('tplInsert').disabled = !ok;
    $('tplInsert').title = missing.length ? '先填：' + missing.join('、') : '';
  }

  /* ── 控件 ── */
  function textInput(placeholder, onInput, value) {
    var i = document.createElement('input');
    i.type = 'text';
    i.placeholder = placeholder || '';
    i.value = value == null ? '' : value;
    i.addEventListener('input', onInput);
    return i;
  }

  function span(cls, text) {
    var s = document.createElement('span');
    s.className = cls;
    if (text != null) s.textContent = text;
    return s;
  }

  function mkBtn(label, cls, onClick) {
    var b = document.createElement('button');
    b.type = 'button';
    b.className = 'mini' + (cls ? ' ' + cls : '');
    b.textContent = label;
    b.addEventListener('click', onClick);
    return b;
  }

  function pageInputs(st) {
    var row = document.createElement('div');
    row.className = 'f-row';
    row.appendChild(span('f-tag', 'P'));
    var a = textInput('12', function () { st.p1 = a.value; refreshPreview(); }, st.p1);
    a.className = 'num';
    a.inputMode = 'numeric';
    a.setAttribute('aria-label', '起始页');
    var dash = span('f-dash', '–');
    var b = textInput('14', function () { st.p2 = b.value; refreshPreview(); }, st.p2);
    b.className = 'num';
    b.inputMode = 'numeric';
    b.setAttribute('aria-label', '结束页');
    row.appendChild(a);
    row.appendChild(dash);
    row.appendChild(b);
    row.appendChild(span('f-hint', '留空/相同只显示一个，倒着写会自动排'));
    return row;
  }

  function questionPicker(st) {
    var wrap = document.createElement('div');
    wrap.className = 'f-col';
    var chips = document.createElement('div');
    chips.className = 'qchips';
    for (var n = 1; n <= 10; n++) {
      (function (num) {
        var b = document.createElement('button');
        b.type = 'button';
        b.textContent = '①②③④⑤⑥⑦⑧⑨⑩'[num - 1];
        b.title = '第 ' + num + ' 题';
        if ((st.qnums || []).indexOf(num) >= 0) b.className = 'on';
        b.addEventListener('click', function () {
          st.qnums = st.qnums || [];
          var at = st.qnums.indexOf(num);
          if (at >= 0) st.qnums.splice(at, 1); else st.qnums.push(num);
          st.qnums.sort(function (x, y) { return x - y; });
          b.classList.toggle('on', st.qnums.indexOf(num) >= 0);
          refreshPreview();
        });
        chips.appendChild(b);
      })(n);
    }
    var txt = textInput('或用文字，如 1-5 / 全部背', function () { st.qtext = txt.value; refreshPreview(); }, st.qtext);
    wrap.appendChild(chips);
    wrap.appendChild(txt);
    return wrap;
  }

  function volRow(st) {
    var row = document.createElement('div');
    row.className = 'f-row';
    row.appendChild(span('f-tag', '卷次'));
    var seg = document.createElement('div');
    seg.className = 'seg';
    P.VOLS.forEach(function (v) {
      var b = document.createElement('button');
      b.type = 'button';
      b.textContent = v;
      b.className = (v === '自定义' ? 'wide' : '') + ((st.vol || '①') === v ? ' on' : '');
      b.addEventListener('click', function () {
        st.vol = v;
        if (v !== '自定义') st.volText = '';
        renderTplForm();
      });
      seg.appendChild(b);
    });
    row.appendChild(seg);
    if (st.vol === '自定义') {
      var custom = textInput('如 上册 / C', function () { st.volText = custom.value; refreshPreview(); }, st.volText);
      custom.className = 'num';
      custom.style.width = '110px';
      row.appendChild(custom);
    }
    return row;
  }

  function bookRow(st) {
    var row = document.createElement('div');
    row.className = 'f-row';
    row.appendChild(span('f-tag', '作业本'));
    var sel = document.createElement('select');
    F.BOOKS.forEach(function (b) {
      var o = document.createElement('option');
      o.value = b; o.textContent = b;
      if ((st.book || '作业本') === b) o.selected = true;
      sel.appendChild(o);
    });
    sel.addEventListener('change', function () { st.book = sel.value; refreshPreview(); });
    row.appendChild(sel);
    return row;
  }

  /** 科目：只作为预设的分组 / 标签，不写进作业正文（正文上方已经有科目名） */
  function presetSubjectRow(st) {
    var row = document.createElement('div');
    row.className = 'f-row';
    row.appendChild(span('f-tag', '科目'));
    var sel = document.createElement('select');
    P.SUBJECTS.forEach(function (s) {
      var o = document.createElement('option');
      o.value = s; o.textContent = s;
      if ((st.subject || '无') === s) o.selected = true;
      sel.appendChild(o);
    });
    sel.addEventListener('change', function () {
      st.subject = sel.value;
      if (sel.value !== '自定义') st.subjectText = '';
      renderTplForm();
    });
    row.appendChild(sel);
    if (st.subject === '自定义') {
      var custom = textInput('科目名', function () { st.subjectText = custom.value; }, st.subjectText);
      custom.className = 'grow';
      row.appendChild(custom);
    }
    return row;
  }

  function syncFills(st) {
    var letters = P.placeholders(st.text);
    var next = {};
    st.fills = st.fills || {};
    letters.forEach(function (k) { next[k] = st.fills[k] || ''; });
    st.fills = next;
    return letters;
  }

  function renderFillInto(host, st) {
    host.textContent = '';
    var letters = syncFills(st);
    var row = document.createElement('div');
    row.className = 'f-row';
    row.appendChild(span('f-tag', '填空'));
    if (!letters.length) {
      row.appendChild(span('f-hint', '模板里写 %p、%e 这样的占位符，会在这里生成填空'));
      host.appendChild(row);
      return;
    }
    letters.forEach(function (k) {
      row.appendChild(span('f-fill-lab', k + '='));
      var inp = textInput('', function () { st.fills[k] = inp.value; refreshPreview(); }, st.fills[k]);
      inp.className = 'num';
      inp.setAttribute('aria-label', '填空 ' + k);
      row.appendChild(inp);
    });
    host.appendChild(row);
    host.appendChild(span('f-hint', '%字母 = 插入前填的空；%% 是百分号本身'));
  }

  function fillBlock(st) {
    var wrap = document.createElement('div');
    wrap.className = 'f-col';
    renderFillInto(wrap, st);
    return wrap;
  }

  function noteRow(st) {
    var row = document.createElement('div');
    row.className = 'f-row';
    var lab = document.createElement('label');
    lab.className = 'f-check';
    var cb = document.createElement('input');
    cb.type = 'checkbox';
    cb.checked = !!st.paren;
    var inp = textInput('如 八上 / 九上', function () { st.note = inp.value; refreshPreview(); }, st.note);
    inp.className = 'grow';
    inp.disabled = !cb.checked;
    cb.addEventListener('change', function () {
      st.paren = cb.checked;
      inp.disabled = !cb.checked;
      refreshPreview();
    });
    lab.appendChild(cb);
    lab.appendChild(span('', '允许括号备注'));
    row.appendChild(lab);
    row.appendChild(inp);
    row.appendChild(span('f-hint', '写成（八上），解析时前后都认'));
    return row;
  }

  /* 预设头部：名称 / 图标 /（新建时）类型 */
  function presetHead(st, isNew) {
    var wrap = document.createElement('div');
    wrap.className = 'f-head';

    var nameRow = document.createElement('div');
    nameRow.className = 'f-row';
    nameRow.appendChild(span('f-tag', '名称'));
    var name = textInput('预设名称（留空自动取内容）', function () { st.label = name.value; }, st.label);
    name.className = 'grow';
    nameRow.appendChild(name);
    wrap.appendChild(nameRow);

    var iconRow = document.createElement('div');
    iconRow.className = 'f-row';
    iconRow.appendChild(span('f-tag', '图标'));
    P.ICONS.forEach(function (k) {
      var b = document.createElement('button');
      b.type = 'button';
      b.className = 'icbtn' + ((st.icon || '') === k ? ' on' : '');
      b.innerHTML = ICONS[k] || ICONS.text;
      b.title = k;
      b.setAttribute('aria-label', '图标 ' + k);
      b.addEventListener('click', function () { st.icon = k; renderTplForm(); });
      iconRow.appendChild(b);
    });
    wrap.appendChild(iconRow);

    wrap.appendChild(presetSubjectRow(st));

    if (isNew) {
      var kindRow = document.createElement('div');
      kindRow.className = 'f-row';
      kindRow.appendChild(span('f-tag', '类型'));
      var sel = document.createElement('select');
      P.KINDS.forEach(function (k) {
        var o = document.createElement('option');
        o.value = k; o.textContent = KIND_LABELS[k];
        if (st.kind === k) o.selected = true;
        sel.appendChild(o);
      });
      sel.addEventListener('change', function () {
        var next = blankState(sel.value);
        next.label = st.label;
        next.icon = st.icon || P.iconForKind(sel.value);
        next.book = st.book || '作业本';
        next.subject = st.subject;
        next.subjectText = st.subjectText;
        next.vol = st.vol;
        next.volText = st.volText;
        next.note = st.note;
        next.paren = st.paren;
        tplState['new'] = next;
        renderTplForm();
      });
      kindRow.appendChild(sel);
      wrap.appendChild(kindRow);
    }

    return wrap;
  }

  function renderTplForm() {
    var t = tplById(tplActive);
    var st = activeState();
    var form = $('tplForm');
    form.textContent = '';

    if (tplActive === 'new') form.appendChild(presetHead(st, true));
    else if (t.preset) form.appendChild(presetHead(st, false));

    if (t.kind === 'book') {
      if (tplActive === 'new' || t.preset) form.appendChild(bookRow(st));
      form.appendChild(volRow(st));
      form.appendChild(pageInputs(st));
      form.appendChild(questionPicker(st));
    } else if (t.kind === 'paper') {
      var nameRow = document.createElement('div');
      nameRow.className = 'f-row';
      nameRow.appendChild(span('f-tag', '试卷'));
      var name = textInput('名称，可空（如 期中）', function () { st.name = name.value; refreshPreview(); }, st.name);
      name.className = 'grow';
      nameRow.appendChild(name);
      form.appendChild(nameRow);
      if (t.withCount || t.preset || tplActive === 'new') {
        var doneRow = document.createElement('div');
        doneRow.className = 'f-row';
        doneRow.appendChild(span('f-tag', '完成'));
        var done = textInput('数量 / 第几套', function () { st.done = done.value; refreshPreview(); }, st.done);
        done.className = 'num';
        doneRow.appendChild(done);
        form.appendChild(doneRow);
      }
    } else if (t.kind === 'mistakes') {
      var row = document.createElement('div');
      row.className = 'f-row';
      row.appendChild(span('f-tag', '做'));
      var cnt = textInput('10', function () { st.count = cnt.value; refreshPreview(); }, st.count);
      cnt.className = 'num';
      cnt.inputMode = 'numeric';
      row.appendChild(cnt);
      row.appendChild(span('f-tail', '道错题'));
      form.appendChild(row);
    } else if (t.kind === 'custom') {
      var fillHost = fillBlock(st);
      var ta = document.createElement('textarea');
      ta.rows = 3;
      ta.placeholder = '自己写一条，比如：数学卷子两张；也可以用 %p、%e 填空';
      ta.value = st.text || '';
      ta.addEventListener('input', function () {
        st.text = ta.value;
        renderFillInto(fillHost, st);
        refreshPreview();
      });
      form.appendChild(ta);
      form.appendChild(fillHost);
    } else {
      var head = document.createElement('div');
      head.className = 'f-row';
      head.appendChild(span('f-tag', t.kind === 'textbook' ? '完成教材' : (t.kind === 'recite' ? '背诵' : '默写')));
      form.appendChild(head);
      form.appendChild(pageInputs(st));
      form.appendChild(questionPicker(st));
    }

    form.appendChild(noteRow(st));

    /* 预设操作栏 */
    var actions = document.createElement('div');
    actions.className = 'f-actions';
    if (tplActive === 'new') {
      actions.appendChild(mkBtn('创建预设', 'primary', createNewPreset));
      actions.appendChild(mkBtn('放弃', '', closePresetEditor));
    } else if (t.preset) {
      actions.appendChild(mkBtn('更新预设', '', updateActivePreset));
      actions.appendChild(mkBtn('存为副本', '', duplicateActivePreset));
      actions.appendChild(mkBtn('删除', 'danger', deleteActivePreset));
      actions.appendChild(mkBtn('↑', '', function () { movePreset(-1); }));
      actions.appendChild(mkBtn('↓', '', function () { movePreset(1); }));
    } else {
      actions.appendChild(mkBtn('存为预设', '', saveAsPreset));
    }
    form.appendChild(actions);

    refreshPreview();
  }

  function chip(label, active, onClick, extra) {
    var b = document.createElement('button');
    b.type = 'button';
    b.className = (active ? 'on' : '') + (extra ? ' ' + extra : '');
    b.textContent = label;
    b.addEventListener('click', onClick);
    return b;
  }

  function renderTplList() {
    var list = $('tplList');
    list.textContent = '';
    TEMPLATES.forEach(function (t) {
      list.appendChild(chip(t.label, tplActive === t.id, function () {
        tplActive = t.id;
        if (!tplState[t.id]) tplState[t.id] = blankState(t.kind, t.book);
        renderTplList();
        renderTplForm();
      }));
    });
    if (presets.length) {
      var sep = span('tpl-sep', '我的预设');
      list.appendChild(sep);
      presets.forEach(function (p) {
        var b = chip(p.label, tplActive === 'p:' + p.id, function () { selectPreset(p); }, 'tpl-preset');
        b.title = P.autoLabel(p);
        list.appendChild(b);
      });
    }
    list.appendChild(chip('＋ 新建预设', tplActive === 'new', openNewPreset, 'tpl-add'));
  }

  function selectPreset(p) {
    tplActive = 'p:' + p.id;
    tplState[tplActive] = stateFromPreset(p);
    renderTplList();
    renderTplForm();
  }

  function openNewPreset() {
    tplActive = 'new';
    tplState['new'] = blankState('book');
    tplState['new'].label = '';
    renderTplList();
    renderTplForm();
  }

  function closePresetEditor() {
    tplActive = '作业本';
    renderTplList();
    renderTplForm();
  }

  function presetFromState(t, st) {
    return P.normalize({
      id: '',
      label: st.label || '',
      icon: st.icon,
      kind: t.kind,
      subject: st.subject, subjectText: st.subjectText,
      book: st.book || t.book || '作业本',
      vol: st.vol, volText: st.volText, p1: st.p1, p2: st.p2,
      name: st.name, done: st.done, count: st.count,
      qnums: st.qnums, qtext: st.qtext, text: st.text,
      note: st.note, paren: st.paren,
    });
  }

  function saveAsPreset() {
    var t = tplById(tplActive);
    var st = activeState();
    var p = presetFromState(t, st);
    p.id = P.uid();
    presets.push(p);
    savePresets();
    tplActive = 'p:' + p.id;
    tplState[tplActive] = stateFromPreset(p);
    renderTplList();
    renderTplForm();
    setStatus('已存为预设：' + p.label, 'ok');
  }

  function createNewPreset() {
    var st = tplState['new'];
    var t = { kind: st.kind, book: st.book || '作业本' };
    var p = presetFromState(t, st);
    p.id = P.uid();
    presets.push(p);
    savePresets();
    tplActive = 'p:' + p.id;
    tplState[tplActive] = stateFromPreset(p);
    renderTplList();
    renderTplForm();
    setStatus('已新建预设：' + p.label, 'ok');
  }

  function updateActivePreset() {
    var t = tplById(tplActive);
    if (!t.preset) return;
    var st = activeState();
    var p = presetFromState(t, st);
    p.id = t.preset.id;
    var at = -1;
    for (var i = 0; i < presets.length; i++) if (presets[i].id === p.id) at = i;
    if (at >= 0) presets[at] = p;
    savePresets();
    tplState[tplActive] = stateFromPreset(p);
    renderTplList();
    renderTplForm();
    setStatus('预设已更新：' + p.label, 'ok');
  }

  function duplicateActivePreset() {
    var t = tplById(tplActive);
    if (!t.preset) return;
    var p = presetFromState(t, activeState());
    p.id = P.uid();
    p.label = (p.label + ' 副本').slice(0, 32);
    presets.push(p);
    savePresets();
    tplActive = 'p:' + p.id;
    tplState[tplActive] = stateFromPreset(p);
    renderTplList();
    renderTplForm();
  }

  function deleteActivePreset() {
    var t = tplById(tplActive);
    if (!t.preset) return;
    if (!window.confirm('删掉预设「' + t.preset.label + '」？')) return;
    presets = presets.filter(function (p) { return p.id !== t.preset.id; });
    savePresets();
    delete tplState[tplActive];
    tplActive = '作业本';
    renderTplList();
    renderTplForm();
  }

  function movePreset(delta) {
    var t = tplById(tplActive);
    if (!t.preset) return;
    var at = -1;
    for (var i = 0; i < presets.length; i++) if (presets[i].id === t.preset.id) at = i;
    var to = at + delta;
    if (at < 0 || to < 0 || to >= presets.length) return;
    var tmp = presets[at];
    presets[at] = presets[to];
    presets[to] = tmp;
    savePresets();
    renderTplList();
  }

  function openTpl(textarea) {
    tplTarget = textarea;
    tplReturnFocus = document.activeElement;
    $('tplModal').hidden = false;
    renderTplList();
    renderTplForm();
    setTimeout(function () { $('tplInsert').focus(); }, 0);
  }

  function closeTpl() {
    $('tplModal').hidden = true;
    tplTarget = null;
    if (tplReturnFocus && tplReturnFocus.focus) tplReturnFocus.focus();
    tplReturnFocus = null;
  }

  function insertTpl() {
    if (tplActive === 'new') return;
    var st = activeState();
    if (P.placeholders(st.text).length && P.missingFills(st.text, st.fills || {}).length) {
      setStatus('先把填空填好：' + P.missingFills(st.text, st.fills || {}).join('、'), 'bad');
      return;
    }
    var line = F.renderItem(buildTplItem());
    if (!line || !tplTarget) return;
    var ta = tplTarget;
    var val = ta.value.replace(/\s+$/, '');
    ta.value = val ? val + '\n' + line : line;
    ta.dispatchEvent(new Event('input'));
    closeTpl();
    setStatus('已插入一条：' + line, 'ok');
    ta.focus();
  }

  /* ── 绑定 ── */
  $('date').addEventListener('change', function () {
    markDirty();
    $('hintId').textContent = 'id：' + idFromDate($('date').value);
    if (!current.id) current.date = $('date').value;
  });
  $('title').addEventListener('input', markDirty);
  $('notes').addEventListener('input', markDirty);
  $('btnAddSubject').addEventListener('click', function () { addSubject('', ''); markDirty(); });
  $('btnSave').addEventListener('click', saveLocal);
  $('btnApply').addEventListener('click', applyBundled);
  $('btnSync').addEventListener('click', syncCloud);
  $('btnData').addEventListener('click', function () { act('openDataDir'); });
  $('btnClose').addEventListener('click', function () { act('close'); });

  $('tplClose').addEventListener('click', closeTpl);
  $('tplCancel').addEventListener('click', closeTpl);
  $('tplInsert').addEventListener('click', insertTpl);
  $('tplModal').addEventListener('click', function (e) {
    if (e.target === $('tplModal')) closeTpl();
  });

  document.addEventListener('keydown', function (e) {
    var modalOpen = !$('tplModal').hidden;
    if (modalOpen) {
      if (e.key === 'Escape') { e.preventDefault(); closeTpl(); }
      if ((e.ctrlKey || e.metaKey) && e.key === 'Enter') { e.preventDefault(); insertTpl(); }
      return;
    }
    if (e.key === 'Escape') { e.preventDefault(); act('close'); return; }
    var mod = e.ctrlKey || e.metaKey;
    if (mod && e.key.toLowerCase() === 's') { e.preventDefault(); saveLocal(); }
    if (mod && e.key === 'Enter') { e.preventDefault(); syncCloud(); }
  });

  /* ── 启动 ── */
  act('list').then(function (res) {
    state = res || { records: [], dirty: [], defaultSubjects: [] };
    $('today').textContent = state.today || todayStr();
    var quick = $('quick');
    quick.textContent = '';
    var b = document.createElement('button');
    b.type = 'button';
    b.textContent = '新建今天这份';
    b.addEventListener('click', blank);
    quick.appendChild(b);
    if (state.records && state.records[0]) {
      var b2 = document.createElement('button');
      b2.type = 'button';
      b2.textContent = '接着改最近一天（' + state.records[0].date + '）';
      b2.addEventListener('click', function () { loadDay(state.records[0].id); });
      quick.appendChild(b2);
    }
    /* 队列是内部机制：只说「重试上传」，不报还剩几天没同步（用户要求不显示同步状态） */
    var b3 = document.createElement('button');
    b3.type = 'button';
    b3.textContent = '重试上传队列';
    b3.addEventListener('click', flush);
    quick.appendChild(b3);
    renderDays();

    var draft = readDraft();
    if (draft && draft.form && Array.isArray(draft.form.subjects) && draft.form.subjects.length) {
      current = { date: draft.form.date || todayStr(), id: '', title: draft.form.title || '' };
      fill(draft.form);
      dirty = true;
      setStatus('已恢复上次的草稿 · 点「保存到本地」落盘', '');
    } else if (state.records && state.records.length && state.records[0]) {
      loadDay(state.records[0].id);
    } else {
      blank();
    }
  }).catch(function (e) {
    setStatus('打不开本机数据：' + e.message, 'bad');
    blank();
  });
})();

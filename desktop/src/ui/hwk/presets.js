/* ui/hwk/presets.js —— 自定义预设（纯逻辑，可单测）
 * ---------------------------------------------------------------
 * 作业编辑器里内置的十条「常用内容」是写死的；这一份管的是**用户自己新建的预设**：
 *
 *   { id, label, icon, kind, book, vol, p1, p2, name, done, count, qnums, qtext, text }
 *
 * 预设不是作业数据，只是「把常用的一条事先填好」的模板：选中它 → 字段被填满 →
 * 还可以再改 → 插入到科目正文（标记行）。所以它存在 localStorage（用户机器上），
 * 不进 hwk-*.json，也不会被「保存到本地」清掉。
 *
 * 所有字段在这里归一（长度、白名单、页码、小题范围），UI 只负责摆控件；
 * 和 format.js 一样是 UMD：浏览器挂 window.HwkPresets，node 里 require 后传 F。
 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) {
    module.exports = function (F) { return factory(F); };
  } else {
    root.HwkPresets = factory(root.HwkFmt);
  }
})(typeof globalThis !== 'undefined' ? globalThis : this, function (F) {
  'use strict';

  var KINDS = ['book', 'paper', 'mistakes', 'recite', 'dictate', 'textbook', 'custom'];
  var ICONS = ['book', 'paper', 'pen', 'recite', 'dictate', 'open', 'text'];
  var VOLS = ['①', '②', 'A', 'B', '自定义', '无'];
  var SUBJECTS = ['语文', '数学', '英语', '科学', '道法', '历史', '地理', '自定义', '无'];

  function str(v) { return v == null ? '' : String(v); }
  function trim(v) { return str(v).trim(); }
  function uid() { return 'p' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6); }

  function iconForKind(kind) {
    switch (kind) {
      case 'book': return 'book';
      case 'paper': return 'paper';
      case 'mistakes': return 'pen';
      case 'recite': return 'recite';
      case 'dictate': return 'dictate';
      case 'textbook': return 'open';
      default: return 'text';
    }
  }

  /** 科目显示名：'无' 不显示；'自定义' 用自定义文字 */
  function subjectLabel(p) {
    if (!p) return '';
    if (p.subject === '自定义') return trim(p.subjectText);
    if (!p.subject || p.subject === '无') return '';
    return p.subject;
  }

  /** 卷次显示：'无' 不显示；'自定义' 用自定义文字 */
  function volLabel(p) {
    if (!p) return '';
    if (p.vol === '自定义') return trim(p.volText);
    if (!p.vol || p.vol === '无') return '';
    return p.vol;
  }

  /** %a / %b 这样的字母占位符（%% 是百分号本身，不算） */
  function placeholders(text) {
    var out = [];
    var seen = {};
    str(text).replace(/%%/g, '').replace(/%([a-zA-Z])/g, function (m, k) {
      if (!seen[k]) { seen[k] = 1; out.push(k); }
      return m;
    });
    return out;
  }

  /** 把 %a 换成填好的值；没填时显示 [a]（预览）/ 保留 %a（keepMissing） */
  function applyFills(text, fills, keepMissing) {
    return str(text)
      .replace(/%%/g, '\u0001')
      .replace(/%([a-zA-Z])/g, function (m, k) {
        var v = fills && fills[k] != null ? trim(fills[k]) : '';
        if (v) return v;
        return keepMissing ? '%' + k : '[' + k + ']';
      })
      .replace(/\u0001/g, '%');
  }

  /** 还没填的占位符字母 */
  function missingFills(text, fills) {
    return placeholders(text).filter(function (k) {
      return !(fills && fills[k] != null && trim(fills[k]));
    });
  }

  /** 一种类型的空预设（新建时用） */
  function blank(kind) {
    var k = KINDS.indexOf(kind) >= 0 ? kind : 'custom';
    return {
      id: '', label: '', icon: iconForKind(k), kind: k,
      subject: '无', subjectText: '', book: '作业本', vol: '①', volText: '',
      p1: '', p2: '', name: '', done: '', count: '',
      qnums: [], qtext: '', text: '', note: '', paren: false,
    };
  }

  /** 预设 → 作业项（交给 format.renderItem 出标记行） */
  function toItem(p) {
    var pages = F.normalizePages(p.p1, p.p2);
    var note = p.paren ? trim(p.note) : '';
    var vol = volLabel(p);
    switch (p.kind) {
      case 'book':
        return {
          kind: 'book', book: p.book, vol: vol, pages: pages,
          qs: trim(p.qtext) ? { nums: [], text: trim(p.qtext) } : { nums: (p.qnums || []).slice(), text: '' },
          note: note,
        };
      case 'paper':
        return { kind: 'paper', name: p.name, done: p.done, note: note };
      case 'mistakes':
        return { kind: 'mistakes', count: F.toNum(p.count) || '', note: note };
      case 'recite':
      case 'dictate':
      case 'textbook':
        return {
          kind: p.kind,
          pages: pages,
          qs: trim(p.qtext)
            ? { nums: [], text: trim(p.qtext) }
            : { nums: (p.qnums || []).slice(), text: '' },
          note: note,
        };
      default:
        return { kind: 'custom', text: applyFills(p.text, p.fills || {}), note: note };
    }
  }

  /** 没起名字时，用渲染出来的一行当名字 */
  function autoLabel(p) {
    var lead = subjectLabel(p);
    var item = p.kind === 'custom'
      ? { kind: 'custom', text: str(p.text), note: p.paren ? trim(p.note) : '' }
      : toItem(p);
    var line = F.renderItem(item);
    return (lead ? lead + ' · ' : '') + (line || '未命名预设');
  }

  /** 归一：白名单、长度、排序去重；坏数据一律丢掉而不是写坏 */
  function normalize(raw) {
    if (!raw || typeof raw !== 'object') return null;
    var kind = KINDS.indexOf(raw.kind) >= 0 ? raw.kind : 'custom';
    var out = blank(kind);
    out.id = trim(raw.id) || uid();
    out.kind = kind;
    out.label = trim(raw.label).slice(0, 32);
    out.icon = ICONS.indexOf(raw.icon) >= 0 ? raw.icon : iconForKind(kind);
    out.book = F.BOOKS.indexOf(raw.book) >= 0 ? raw.book : '作业本';
    var rawVol = trim(raw.vol);
    if (VOLS.indexOf(rawVol) >= 0) out.vol = rawVol;
    else if (rawVol) { out.vol = '自定义'; out.volText = rawVol.slice(0, 6); }
    else out.vol = '①';
    if (trim(raw.volText)) out.volText = trim(raw.volText).slice(0, 6);
    if (out.vol === '自定义' && !out.volText) out.vol = '无';
    var rawSubject = trim(raw.subject);
    if (SUBJECTS.indexOf(rawSubject) >= 0) out.subject = rawSubject;
    else if (rawSubject) { out.subject = '自定义'; out.subjectText = rawSubject.slice(0, 12); }
    else out.subject = '无';
    out.subjectText = trim(raw.subjectText).slice(0, 12);
    if (out.subject === '自定义' && !out.subjectText) out.subject = '无';
    out.p1 = trim(raw.p1).slice(0, 6);
    out.p2 = trim(raw.p2).slice(0, 6);
    out.name = trim(raw.name).slice(0, 30);
    out.done = trim(raw.done).slice(0, 20);
    out.count = trim(raw.count).slice(0, 6);
    out.qnums = Array.isArray(raw.qnums)
      ? raw.qnums.map(function (n) { return Number(n); })
        .filter(function (n) { return n >= 1 && n <= 10 && Math.floor(n) === n; })
        .filter(function (n, i, arr) { return arr.indexOf(n) === i; })
        .sort(function (a, b) { return a - b; })
      : [];
    out.qtext = trim(raw.qtext).slice(0, 60);
    out.text = str(raw.text).slice(0, 200);
    out.note = trim(raw.note).replace(/^[（(【\[]+|[）)】\]]+$/g, '').trim().slice(0, 20);
    out.paren = raw.paren == null ? !!out.note : !!raw.paren;
    if (!out.label) out.label = autoLabel(out).slice(0, 32);
    return out;
  }

  /** 数组 → 干净预设列表（id 去重） */
  function normalizeList(raw) {
    var list = Array.isArray(raw) ? raw : [];
    var seen = {};
    var out = [];
    list.forEach(function (r) {
      var p = normalize(r);
      if (!p || seen[p.id]) return;
      seen[p.id] = 1;
      out.push(p);
    });
    return out;
  }

  return {
    KINDS: KINDS,
    ICONS: ICONS,
    VOLS: VOLS,
    SUBJECTS: SUBJECTS,
    blank: blank,
    uid: uid,
    iconForKind: iconForKind,
    subjectLabel: subjectLabel,
    volLabel: volLabel,
    placeholders: placeholders,
    applyFills: applyFills,
    missingFills: missingFills,
    toItem: toItem,
    autoLabel: autoLabel,
    normalize: normalize,
    normalizeList: normalizeList,
  };
});

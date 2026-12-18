/* 由 build/gen-hwk-markup.mjs 从 desktop/src/ui/hwk/format.js 生成 —— 别手改。
   站点与作业编辑器共用同一份「常用内容」标记语言实现。 */
/* ui/hwk/format.js —— 「常用内容」的标记语言（唯一实现）
 * ---------------------------------------------------------------
 * 作业记录里的科目正文是**纯文本**（站点页面按 \n 拆行渲染），所以常用内容
 * 落盘时必须是一行行**人能看懂**的标记，而不是 JSON：
 *
 *   作业本① P12-14
 *   名师面对面A P3
 *   精彩练习② P5-6
 *   试卷《期中》 完成 3
 *   做 10 道错题
 *   记忆并背诵 教材P12-14 1. 2.
 *   记忆并默写 教材P12-14 1. 2.
 *   完成 教材P12 1. 2. 3.
 *
 * 「标记语言 + JSON」：磁盘上是标记行；编辑时的结构（卷次 / 页码 / 小题）
 * 以 JSON 存在草稿里（localStorage），保存后可以再从标记行解析回来 ——
 * 解析就是这一份 `parseLine`，所以两边永远不会长歪。
 *
 * 宽进严出：
 *   · 解析吃得下全角数字、中文数字、缺空格、页码写反、`P12~14`、`第12页`；
 *   · 输出永远是规整的一行：页码从小到大、相同/缺一个只写一个（P12），
 *     小题按 1. 2. 3. 排序去重。
 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.HwkFmt = factory();
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  'use strict';

  var CIRCLED = '①②③④⑤⑥⑦⑧⑨⑩';
  var BOOKS = ['作业本', '名师面对面', '精彩练习'];
  var NUM = '(?:\\d+|[零〇一二两三四五六七八九十百]+)';
  var CN = { 零: 0, 〇: 0, 一: 1, 二: 2, 两: 2, 三: 3, 四: 4, 五: 5, 六: 6, 七: 7, 八: 8, 九: 9 };

  function str(v) { return v == null ? '' : String(v); }
  function trim(v) { return str(v).trim(); }

  /** 全角数字 → 半角（宽进） */
  function half(v) {
    return str(v).replace(/[０-９]/g, function (c) {
      return String.fromCharCode(c.charCodeAt(0) - 0xfee0);
    });
  }

  /** 中文数字 ≤ 999；认不出返回 null */
  function cnToNum(v) {
    var t = trim(half(v)).replace(/^第/, '').replace(/页$/, '');
    if (!t) return null;
    if (/^\d+$/.test(t)) return parseInt(t, 10);
    var total = 0;
    var num = 0;
    var seen = false;
    for (var i = 0; i < t.length; i++) {
      var ch = t[i];
      if (CN[ch] != null) { num = CN[ch]; seen = true; }
      else if (ch === '十' || ch === '百') {
        var unit = ch === '十' ? 10 : 100;
        if (num === 0) num = 1;
        total += num * unit;
        num = 0;
        seen = true;
      } else return null;
    }
    return seen ? total + num : null;
  }

  /** ①-⑩ / 1-10 / 中文数字 → number；认不出 null */
  function toNum(v) {
    var t = trim(v);
    if (!t) return null;
    var i = CIRCLED.indexOf(t);
    if (i >= 0) return i + 1;
    return cnToNum(t);
  }

  /** 页码归一：缺一个取另一个；相同取一个；反序交换（宽进严出） */
  function normalizePages(a, b) {
    var x = toNum(a);
    var y = toNum(b);
    if (x == null && y == null) return null;
    if (x == null) x = y;
    if (y == null) y = x;
    if (x > y) { var t = x; x = y; y = t; }
    return { from: x, to: y };
  }

  /** 页码 → P12 / P12-14（相同只写一个） */
  function rangeText(p) {
    if (!p) return '';
    return p.from === p.to ? 'P' + p.from : 'P' + p.from + '-' + p.to;
  }

  /** 小题：①-⑩ / 1-10 / 区间 / 文字 → { nums, text } */
  function parseQuestions(v) {
    var raw = trim(v);
    if (!raw) return { nums: [], text: '' };
    /* ①-⑩ 可以连着写（①②③），先拆成一个个；点/顿号/逗号都当分隔符 */
    var t = raw.replace(/[①-⑩]/g, ' $& ')
      .replace(/[，,、；;．.]/g, ' ')
      .replace(/\s+/g, ' ')
      .trim();
    if (!/^[①②③④⑤⑥⑦⑧⑨⑩0-9０-９\s\-–—~至]+$/.test(t)) return { nums: [], text: raw };
    var nums = [];
    t.split(' ').forEach(function (part) {
      if (!part) return;
      var m = /^([①-⑩]|[0-9０-９]+)(?:[-–—~至]([①-⑩]|[0-9０-９]+))?$/.exec(part);
      if (!m) return;
      var a = toNum(m[1]);
      var b = m[2] ? toNum(m[2]) : a;
      if (a == null) return;
      if (b == null) b = a;
      if (a > b) { var x = a; a = b; b = x; }
      for (var n = a; n <= b && n <= 99; n++) nums.push(n);
    });
    nums = nums.filter(function (n, i, arr) { return arr.indexOf(n) === i; })
      .filter(function (n) { return n >= 1 && n <= 99; })
      .sort(function (a, b) { return a - b; });
    if (!nums.length) return { nums: [], text: raw };
    return { nums: nums, text: '' };
  }

  /** 小题展示：选中数字带序号（1. 2.），文字原样 */
  function questionText(q) {
    if (!q) return '';
    if (q.nums && q.nums.length) {
      return q.nums.map(function (n) { return n + '.'; }).join(' ');
    }
    return trim(q.text);
  }

  /** 括号备注：去掉用户可能顺手写进去的括号，限长 */
  function cleanNote(v) {
    return trim(v).replace(/^[（(【\[]+|[）)】\]]+$/g, '').trim().slice(0, 20);
  }

  /**
   * 把括号备注从行里“摘”出来。
   * 纯数字括号（如「（1）」）留着 —— 那多半是小题，不是备注。
   * 返回 { text, note }；备注取第一个。
   */
  function pullNote(t) {
    var note = '';
    var out = str(t).replace(/[（(【\[]\s*([^（）()【】\[\]]{1,20})\s*[）)】\]]/g, function (m, n) {
      var numeric = /\d/.test(n) && !/[^\d\s]/.test(n);
      if (numeric) return m;
      if (!note) note = cleanNote(n);
      return ' ';
    });
    return { text: out.replace(/\s+/g, ' ').trim(), note: note };
  }

  /** 括号备注 → 行尾的（八上）；空的不加 */
  function noteSuffix(item) {
    var n = item && item.note ? cleanNote(item.note) : '';
    return n ? '（' + n + '）' : '';
  }

  /**
   * 行首的列表编号：1. / 1、 / 1) / （1） / ① / 一二、
   * 只有后面紧跟已知内容（作业本/试卷/做/记忆并…/完成教材）才剥掉，
   * 否则「1. 数学卷子两张」这种自定义文字要保持原样。
   */
  function stripListNumber(t) {
    var re = /^\s*(?:[（(]\s*(?:\d{1,4}|[①-⑩])\s*[）)]|(\d{1,4}(?:[.．]\d{1,4})*|[①-⑩]|[一二三四五六七八九十]{1,3})\s*[.．、,，:：。 )）]?)\s*(?=(?:作业本|名师面对面|精彩练习|试卷|做|记忆并背诵|记忆并默写|完成\s*教材))/;
    var m = re.exec(t);
    return m ? t.slice(m[0].length).trim() : t;
  }

  /** 一条结构 → 一行标记（唯一出口） */
  function renderItem(item) {
    if (!item) return '';
    var line = '';
    switch (item.kind) {
      case 'book':
        line = item.book + (item.vol || '') + (item.pages ? ' ' + rangeText(item.pages) : '');
        if (item.qs && questionText(item.qs)) line += ' ' + questionText(item.qs);
        break;
      case 'paper':
        line = '试卷' + (item.name ? '《' + item.name + '》' : '') + ' 完成' + (item.done ? ' ' + item.done : '');
        break;
      case 'mistakes':
        line = '做 ' + item.count + ' 道错题';
        break;
      case 'recite':
        line = '记忆并背诵 教材' + (item.pages ? rangeText(item.pages) : '');
        if (item.qs && questionText(item.qs)) line += ' ' + questionText(item.qs);
        break;
      case 'dictate':
        line = '记忆并默写 教材' + (item.pages ? rangeText(item.pages) : '');
        if (item.qs && questionText(item.qs)) line += ' ' + questionText(item.qs);
        break;
      case 'textbook':
        line = '完成 教材' + (item.pages ? rangeText(item.pages) : '');
        if (item.qs && questionText(item.qs)) line += ' ' + questionText(item.qs);
        break;
      default:
        line = str(item.text);
    }
    line += noteSuffix(item);
    return line.replace(/\s+/g, ' ').trim();
  }

  /** 标记行 → 结构（认不出就当自定义文字，绝不吞内容） */
  function parseLine(line) {
    var t = trim(half(line));
    if (!t) return null;
    t = stripListNumber(t);
    var m;

    /* 作业本 / 名师面对面 / 精彩练习：书名 + [卷次] + [P]页码 + [小题] + [备注]
       这一支放宽到：P 可省、卷次可自定义、书名后/行尾的（八上）都认。 */
    m = /^(作业本|名师面对面|精彩练习)([\s\S]*)$/.exec(t);
    if (m) {
      var book = m[1];
      var noteRes = pullNote(m[2]);
      var rest = noteRes.text.trim();
      var vol = '';
      var pages = null;
      var qs = { nums: [], text: '' };
      var pm = new RegExp(
        '^(?:([^\\sPp\\-–—]{1,6})\\s*[-–—]?\\s*)?[-–—]?\\s*[Pp]\\s*(?:第\\s*)?(' + NUM + ')' +
        '(?:\\s*页)?(?:\\s*[-–—~至]\\s*[Pp]?\\s*(' + NUM + '))?\\s*(?:页)?\\s*(.*)$'
      ).exec(rest);
      if (pm) {
        vol = trim(pm[1]);
        pages = normalizePages(pm[2], pm[3]);
        qs = parseQuestions(pm[4]);
      } else {
        /* 没有 P：作业本① 12-14 / 作业本 12-14 / 作业本上册12-14 */
        var nm = new RegExp(
          '^(?:([^\\s\\dPp第\\-–—]{1,6})\\s*[-–—]?\\s*)?(?:第\\s*)?(' + NUM + ')' +
          '(?:\\s*页)?(?:\\s*[-–—~至]\\s*[Pp]?\\s*(' + NUM + '))?\\s*(?:页)?\\s*(.*)$'
        ).exec(rest);
        if (nm) {
          vol = trim(nm[1]);
          pages = normalizePages(nm[2], nm[3]);
          qs = parseQuestions(nm[4]);
        } else if (rest) {
          /* 「作业本 上册」这种只写了卷次没写页码：当卷次保留 */
          var onlyVol = /^([^\s\dPp第]{1,6})$/.exec(rest);
          if (onlyVol) vol = onlyVol[1];
          else return { kind: 'custom', text: t };
        }
      }
      return {
        kind: 'book', book: book, vol: vol,
        pages: pages, qs: qs, note: noteRes.note,
      };
    }

    /* 试卷 [《名称》/（名称）/ 名称] [（备注）] 完成 [数量] [（备注）] */
    m = /^试卷\s*(?:《([^》]*)》|（([^）]*)）|\(([^)]*)\)|([^《（(）)\s]+?))?\s*(?:[（(【\[]\s*([^）)】\]]{1,20})\s*[）)】\]]\s*)?完成\s*([^\s（(【\[]*)\s*(?:[（(【\[]\s*([^）)】\]]{1,20})\s*[）)】\]]\s*)?$/.exec(t);
    if (m) {
      return {
        kind: 'paper',
        name: trim(m[1] || m[2] || m[3] || m[4] || ''),
        done: trim(m[6] || ''),
        note: cleanNote(m[5] || m[7] || ''),
      };
    }

    /* 做 N 道错题 */
    var mistakeNote = pullNote(t);
    m = new RegExp('^做\\s*(' + NUM + ')\\s*道错题$').exec(mistakeNote.text);
    if (m) return { kind: 'mistakes', count: toNum(m[1]), note: mistakeNote.note };

    /* 记忆并背诵 / 记忆并默写 教材 P[a]-[b] [小题] [备注] */
    var reciteNote = pullNote(t);
    m = new RegExp('^(记忆并背诵|记忆并默写)\\s*教材\\s*[Pp]?\\s*(?:第\\s*)?(' + NUM + ')?(?:\\s*页)?(?:\\s*[-–—~至]\\s*[Pp]?\\s*(' + NUM + '))?\\s*(?:页)?\\s*(.*)$').exec(reciteNote.text);
    if (m) {
      return {
        kind: m[1] === '记忆并背诵' ? 'recite' : 'dictate',
        pages: normalizePages(m[2], m[3]),
        qs: parseQuestions(m[4]),
        note: reciteNote.note,
      };
    }

    /* 完成 教材 P[a]-[b] [小题] [备注] */
    var bookNote = pullNote(t);
    m = new RegExp('^完成\\s*教材\\s*[Pp]?\\s*(?:第\\s*)?(' + NUM + ')?(?:\\s*页)?(?:\\s*[-–—~至]\\s*[Pp]?\\s*(' + NUM + '))?\\s*(?:页)?\\s*(.*)$').exec(bookNote.text);
    if (m) {
      return {
        kind: 'textbook',
        pages: normalizePages(m[1], m[2]),
        qs: parseQuestions(m[3]),
        note: bookNote.note,
      };
    }

    return { kind: 'custom', text: t };
  }

  /** 图标键：显示层据此画 icon（不在这里拼 SVG） */
  function iconKey(item) {
    if (!item) return 'text';
    switch (item.kind) {
      case 'book': return 'book';
      case 'paper': return 'paper';
      case 'mistakes': return 'pen';
      case 'recite': return 'recite';
      case 'dictate': return 'dictate';
      case 'textbook': return 'open';
      default: return 'text';
    }
  }

  return {
    BOOKS: BOOKS,
    CIRCLED: CIRCLED,
    toNum: toNum,
    normalizePages: normalizePages,
    rangeText: rangeText,
    parseQuestions: parseQuestions,
    questionText: questionText,
    renderItem: renderItem,
    parseLine: parseLine,
    iconKey: iconKey,
  };
});

/* class/hwk-stats.js —— 作业统计的唯一实现（类型 / 平均 / 加权平均 / 图表数据）
 * ---------------------------------------------------------------
 * 报表页（class/report.html）与图表页（class/charts.html）共用这一份：
 *
 *   HwkStats.aggregate(records)   → 每天的条数、各科、各类型、平均与加权平均、
 *                                   频数直方图分箱、箱线图五数概括
 *   HwkStats.filterRange(list, 'all'|'30'|'7')
 *   HwkStats.palette()            → 50 档色阶（10 个色相 × 5 档明度）
 *
 * 依赖：class/hwk-markup.js（同一套标记行解析，先加载）。
 * 记录形状与作业页一致：{ date, 语文: '…', … } 或 { homework: {…} }。
 * 纯逻辑，不碰 DOM；charts.html 只负责画。
 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory(root.HwkFmt);
  else root.HwkStats = factory(root.HwkFmt);
})(typeof globalThis !== 'undefined' ? globalThis : this, function (F) {
  'use strict';

  if (!F) throw new Error('hwk-stats.js 需要先加载 hwk-markup.js');

  var RESERVED = ['id', 'date', 'title', 'bg', 'name', 'file', 'subjects', 'notesId', 'eggId',
    'homework', 'notes', 'egg', '彩蛋', '笔记'];

  /* 固定五科 + 别名（和作业页 / 报表页一致） */
  var BASE = [
    { name: '语文', keys: ['语文', 'chinese', 'yuwen'] },
    { name: '数学', keys: ['数学', 'math', 'shuxue'] },
    { name: '英语', keys: ['英语', 'english', 'yingyu'] },
    { name: '科学', keys: ['科学', 'science', 'kexue'] },
    { name: '社会', keys: ['社会', 'social', 'shehui'] },
  ];

  /* 标记行 kind → 统计里的「类型」；作业本系按书名再分 */
  var TYPE_LABEL = {
    paper: '试卷', mistakes: '错题', recite: '记忆并背诵',
    dictate: '记忆并默写', textbook: '完成教材',
  };
  var TYPES = ['作业本', '名师面对面', '精彩练习', '试卷', '错题',
    '记忆并背诵', '记忆并默写', '完成教材', '普通文字'];

  function pad2(n) { return n < 10 ? '0' + n : String(n); }
  function sum(list) { return list.reduce(function (a, b) { return a + b; }, 0); }
  function mean(list) { return list.length ? sum(list) / list.length : 0; }

  function splitLines(v) {
    if (Array.isArray(v)) return v.reduce(function (a, x) { return a.concat(splitLines(x)); }, []);
    if (v === null || v === undefined) return [];
    return String(v).replace(/\\n/g, '\n').split(/\r?\n/)
      .map(function (s) { return s.trim(); }).filter(Boolean);
  }

  function canon(key) {
    var lower = String(key).toLowerCase();
    for (var i = 0; i < BASE.length; i++) {
      if (BASE[i].keys.indexOf(lower) !== -1) return BASE[i].name;
    }
    return String(key);
  }

  function parseItem(line) {
    try { return F.parseLine(String(line)); } catch (e) { return null; }
  }

  /** 一行 → 类型名（认不出 = 普通文字） */
  function typeOf(line) {
    var it = parseItem(line);
    if (!it || it.kind === 'custom') return '普通文字';
    if (it.kind === 'book') return it.book || '作业本';
    return TYPE_LABEL[it.kind] || '普通文字';
  }

  /** 一条记录 → [{ name, lines: [{text,type}] }]（同科目别名合并到同一行） */
  function subjectsOf(rec) {
    var body = (rec && rec.homework && typeof rec.homework === 'object') ? rec.homework : rec;
    var out = [];
    if (!body || typeof body !== 'object') return out;
    var merged = Object.create(null);
    Object.keys(body).forEach(function (k) {
      if (RESERVED.indexOf(k) !== -1) return;
      var lines = splitLines(body[k]);
      if (!lines.length) return;
      var name = canon(k);
      if (!merged[name]) merged[name] = [];
      lines.forEach(function (t) {
        merged[name].push({ text: t, type: typeOf(t) });
      });
    });
    Object.keys(merged).forEach(function (name) {
      out.push({ name: name, lines: merged[name] });
    });
    return out;
  }

  /* 记录里可能有同一天两份（旧格式），按日期合并展示时用这个就够 */
  function normalizeRecords(records) {
    return (Array.isArray(records) ? records : []).filter(function (r) {
      return r && typeof r === 'object';
    });
  }

  function quantile(sorted, p) {
    if (!sorted.length) return 0;
    var pos = (sorted.length - 1) * p;
    var lo = Math.floor(pos);
    var hi = Math.ceil(pos);
    if (lo === hi) return sorted[lo];
    return sorted[lo] + (sorted[hi] - sorted[lo]) * (pos - lo);
  }

  /** 每日条数的频数分箱（0 / 1 / 2 / 3 / 4 / 5 / 6 / 8 / 10 / 12 / 15 / 20+） */
  var HIST_EDGES = [0, 1, 2, 3, 4, 5, 6, 8, 10, 12, 15, 20];
  function histogram(values) {
    var labels = [];
    var counts = [];
    for (var i = 0; i < HIST_EDGES.length; i++) {
      var lo = HIST_EDGES[i];
      var hi = i + 1 < HIST_EDGES.length ? HIST_EDGES[i + 1] - 1 : Infinity;
      labels.push(hi === Infinity ? lo + '+' : (lo === hi ? String(lo) : lo + '–' + hi));
      var n = 0;
      for (var j = 0; j < values.length; j++) {
        var v = values[j];
        if (v >= lo && v <= hi) n++;
      }
      counts.push(n);
    }
    return { labels: labels, counts: counts, edges: HIST_EDGES.slice() };
  }

  /** 每个科目每天条数的五数概括 [min, Q1, 中位数, Q3, max] */
  function boxplot(records) {
    var dates = records.map(function (r) { return String(r.date || ''); });
    var byName = Object.create(null);
    records.forEach(function (rec) {
      subjectsOf(rec).forEach(function (s) {
        if (!byName[s.name]) byName[s.name] = Object.create(null);
        byName[s.name][String(rec.date || '')] = (byName[s.name][String(rec.date || '')] || 0) + s.lines.length;
      });
    });
    var out = [];
    Object.keys(byName).forEach(function (name) {
      var vals = dates.map(function (d) { return byName[name][d] || 0; })
        .sort(function (a, b) { return a - b; });
      if (!vals.length) return;
      out.push({
        name: name,
        min: vals[0],
        q1: quantile(vals, 0.25),
        median: quantile(vals, 0.5),
        q3: quantile(vals, 0.75),
        max: vals[vals.length - 1],
        values: vals,
      });
    });
    out.sort(function (a, b) { return b.median - a.median || a.name.localeCompare(b.name); });
    return out;
  }

  function aggregate(records, options) {
    var list = normalizeRecords(records);
    var weights = (options && options.weights) || {};
    function weightOf(type) {
      var w = Number(weights[type]);
      return isFinite(w) && w >= 0 ? w : 1;
    }
    var byDay = Object.create(null);
    var subjectMap = Object.create(null);
    var typeMap = Object.create(null);
    var items = 0;
    var subjectDays = 0;
    var qsTotal = 0, qsItems = 0;
    var pageTotal = 0, pageItems = 0;
    var wTotal = 0;
    var qsWeightedTotal = 0;
    var pageWeightedTotal = 0;
    var dayValues = [];

    list.forEach(function (rec) {
      var date = String(rec.date || '');
      var subs = subjectsOf(rec);
      var day = { date: date, items: 0, subjects: subs.length, byType: Object.create(null), subjectCounts: Object.create(null) };

      subs.forEach(function (s) {
        if (!subjectMap[s.name]) {
          subjectMap[s.name] = { name: s.name, lines: 0, days: 0, weight: 0, byType: Object.create(null), daily: Object.create(null) };
        }
        var sub = subjectMap[s.name];
        sub.days += 1;
        subjectDays += 1;

        s.lines.forEach(function (li) {
          items += 1;
          sub.lines += 1;
          var w = weightOf(li.type);
          sub.weight += w;
          wTotal += w;
          sub.byType[li.type] = (sub.byType[li.type] || 0) + 1;
          day.byType[li.type] = (day.byType[li.type] || 0) + 1;
          day.subjectCounts[s.name] = (day.subjectCounts[s.name] || 0) + 1;
          day.items += 1;

          if (!typeMap[li.type]) {
            typeMap[li.type] = { type: li.type, count: 0, weight: 0, subjects: Object.create(null), days: Object.create(null) };
          }
          var tm = typeMap[li.type];
          tm.count += 1;
          tm.weight += w;
          tm.subjects[s.name] = 1;
          tm.days[date] = 1;

          var it = parseItem(li.text);
          if (it && it.kind !== 'custom') {
            if (it.qs && it.qs.nums && it.qs.nums.length) {
              qsTotal += it.qs.nums.length;
              qsItems += 1;
              qsWeightedTotal += it.qs.nums.length * w;
            } else if (it.qs && it.qs.text) {
              qsItems += 1;
            }
            if (it.pages) {
              var span = it.pages.to - it.pages.from + 1;
              pageTotal += span;
              pageItems += 1;
              pageWeightedTotal += span * w;
            }
          }
        });
        sub.daily[date] = (sub.daily[date] || 0) + s.lines.length;
      });

      byDay[date] = day;
      dayValues.push(day.items);
    });

    var subjects = Object.keys(subjectMap).map(function (k) { return subjectMap[k]; })
      .sort(function (a, b) { return b.lines - a.lines || b.days - a.days || a.name.localeCompare(b.name); });

    var types = TYPES.map(function (t) {
      var found = typeMap[t];
      return {
        type: t,
        count: found ? found.count : 0,
        weight: found ? found.weight : 0,
        subjects: found ? Object.keys(found.subjects).length : 0,
        days: found ? Object.keys(found.days).length : 0,
      };
    }).filter(function (t) { return t.count > 0; });
    var typeTotal = sum(types.map(function (t) { return t.count; }));
    types.forEach(function (t) { t.share = typeTotal ? t.count / typeTotal : 0; });

    var perSubjectDay = subjects.map(function (s) { return s.days ? s.lines / s.days : 0; });

    var averages = {
      days: list.length,
      items: items,
      subjectDays: subjectDays,
      subjects: subjects.length,
      itemsPerDay: list.length ? items / list.length : 0,
      itemsPerSubject: subjects.length ? items / subjects.length : 0,
      wTotal: wTotal,
      /* 每科每天条数：算术平均 = 先算每科，再对科目平均；
         加权平均 = Σ(类型权重 × 条数) / 总科目·天（权重默认 1 时就是总条数 / 科目·天） */
      subjectDayArithmetic: mean(perSubjectDay),
      subjectDayWeighted: subjectDays ? wTotal / subjectDays : 0,
      subjectsPerDay: list.length ? sum(Object.keys(byDay).map(function (d) { return byDay[d].subjects; })) / list.length : 0,
      /* 每条作业的小题数：算术只算带小题的条目；加权把没写小题的条目也算进分母 */
      qsArithmetic: qsItems ? qsTotal / qsItems : 0,
      qsWeighted: wTotal ? qsWeightedTotal / wTotal : 0,
      /* 每条作业的页码范围：同上 */
      pageArithmetic: pageItems ? pageTotal / pageItems : 0,
      pageWeighted: wTotal ? pageWeightedTotal / wTotal : 0,
    };

    return {
      records: list,
      byDay: byDay,
      dayValues: dayValues,
      subjects: subjects,
      types: types,
      averages: averages,
      histogram: histogram(dayValues),
      boxplot: boxplot(list),
      typeMap: typeMap,
      subjectMap: subjectMap,
    };
  }

  function filterRange(records, range, now) {
    var list = normalizeRecords(records);
    if (!range || range === 'all') return list;
    var n = range === '30' ? 30 : 7;
    var d = now ? new Date(now) : new Date();
    d.setDate(d.getDate() - (n - 1));
    var cut = d.getFullYear() + '-' + pad2(d.getMonth() + 1) + '-' + pad2(d.getDate());
    return list.filter(function (r) { return String(r.date || '') >= cut; });
  }

  /* 50 档色阶：10 个色相 × 5 档明度（深浅是同一套色相下的浅淡） */
  function palette() {
    var hues = [6, 42, 78, 114, 150, 186, 222, 258, 294, 330];
    var lights = [38, 46, 54, 62, 70];
    var out = [];
    hues.forEach(function (h) {
      lights.forEach(function (l) {
        out.push('hsl(' + h + ' 68% ' + l + '%)');
      });
    });
    return out;
  }

  return {
    RESERVED: RESERVED,
    BASE: BASE,
    TYPES: TYPES,
    splitLines: splitLines,
    canon: canon,
    typeOf: typeOf,
    subjectsOf: subjectsOf,
    aggregate: aggregate,
    filterRange: filterRange,
    histogram: histogram,
    boxplot: boxplot,
    quantile: quantile,
    palette: palette,
  };
});

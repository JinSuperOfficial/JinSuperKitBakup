#!/usr/bin/env node
/**
 * build/test-hwk-stats.mjs —— 类型统计 / 平均 / 加权平均 / 图表数据
 * ---------------------------------------------------------------
 * 唯一实现在 class/hwk-stats.js（报表页与图表页共用）。这里钉住：
 *   · 一条一行 → 类型归类（标记行 9 类，认不出 = 普通文字）
 *   · 各类型总数 / 科目数 / 天数
 *   · 平均与加权平均的口径（分母是谁）
 *   · 50 档色阶、频数分箱、箱线图五数概括、时间范围过滤
 */
import path from 'node:path';
import { pathToFileURL, fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
await import(pathToFileURL(path.join(root, 'jinsuper.rth1.xyz/class/hwk-markup.js')).href);
await import(pathToFileURL(path.join(root, 'jinsuper.rth1.xyz/class/hwk-stats.js')).href);
const S = globalThis.HwkStats;

let failed = 0;
function check(name, ok, detail) {
  if (ok) { console.log('  ok  ' + name); return; }
  failed++;
  console.error('  FAIL ' + name + (detail ? '  ← ' + detail : ''));
}
const near = (a, b) => Math.abs(a - b) < 1e-9;

const records = [
  { date: '2026-12-01', '语文': '作业本① P12-14\n记忆并背诵 教材P12 1. 3.', '数学': '试卷《期中》 完成 3\n做 10 道错题' },
  { date: '2026-12-02', '语文': '完成 教材P5 全部背', '数学': '普通文字' },
];

const agg = S.aggregate(records);
check('条数：2 天 6 条', agg.averages.items === 6 && agg.averages.days === 2);
check('类型归类（作业本 / 试卷 / 错题 / 背诵 / 教材 / 普通文字）',
  ['作业本', '试卷', '错题', '记忆并背诵', '完成教材', '普通文字']
    .every((t) => agg.types.some((x) => x.type === t && x.count === 1)),
  agg.types.map((t) => t.type + ':' + t.count).join(','));

check('类型总数 = 条数（一条只归一类）',
  agg.types.reduce((n, t) => n + t.count, 0) === agg.averages.items);
check('各类型占比加起来 = 1', near(agg.types.reduce((n, t) => n + t.share, 0), 1));

check('平均每天 3 条', near(agg.averages.itemsPerDay, 3));
check('加权：总条数 / 科目·天 = 6/4', near(agg.averages.subjectDayWeighted, 1.5));
check('算术：每科每天条数的科目平均 = 1.5', near(agg.averages.subjectDayArithmetic, 1.5));
check('小题：加权 = 2/6', near(agg.averages.qsWeighted, 2 / 6));
check('页码：算术 = 5/3', near(agg.averages.pageArithmetic, 5 / 3));

check('50 档色阶、互不重复', S.palette().length === 50 && new Set(S.palette()).size === 50);

/* 权重：默认 1 时和上面一致；手动改「作业本」为 3 后，加权平均跟着变 */
const wagg = S.aggregate(records, { weights: { '作业本': 3 } });
check('权重默认 1：加权条数 = 总条数', S.aggregate(records).averages.wTotal === 6);
check('手动权重：加权条数 = 8', wagg.averages.wTotal === 8, String(wagg.averages.wTotal));
check('手动权重：每科每天加权 = 8/4', near(wagg.averages.subjectDayWeighted, 2));
check('手动权重：小题加权 = 2/8', near(wagg.averages.qsWeighted, 0.25));
check('手动权重：页码加权 = 11/8', near(wagg.averages.pageWeighted, 11 / 8));

const hist = agg.histogram;
check('直方图把两天分到 4 条 / 2 条两箱',
  hist.counts[hist.labels.indexOf('4')] === 1 && hist.counts[hist.labels.indexOf('2')] === 1,
  JSON.stringify(hist));

const boxes = S.boxplot(records);
const yuwen = boxes.find((b) => b.name === '语文');
check('箱线图：语文每天条数 [2,1] → 最小 1 最大 2', yuwen && yuwen.min === 1 && yuwen.max === 2);

const filtered = S.filterRange(records, '7', new Date('2026-12-03T12:00:00'));
check('时间范围过滤：只留最近 7 天', filtered.length === 2);

if (failed) { console.error(`\n${failed} 项不通过`); process.exit(1); }
console.log('\nclass/hwk-stats.js 检查通过');

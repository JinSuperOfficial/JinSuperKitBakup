#!/usr/bin/env node
/**
 * dock/gen-data.mjs —— 为两个 C++ 小程序生成「编译期数据」
 * ===========================================================================
 * 生成的 `dock/src/data_gen.h` 里有：
 *   ① 课程表（从 class/classtable.html 的 NORMAL.rows 抠出来，含每节的起止分钟与周一到周五的科目）
 *   ② 811 名单（class/data/roster.json，51 人）
 *
 * 为什么在**编译期**塞进 exe：
 *   · 悬浮窗要求「使用无需运行时环境」，不能指望运行时去读站点文件或 JSON；
 *   · 课程表 / 名单都在站点的源码里，exe 里带一份就等于「装好就能用、断网也能用」；
 *   · 数据变了就重跑这个脚本 + 重新编译（build.cmd 每次都会先跑它）。
 *
 * 字符串一律输出成 `L"\uXXXX"` 转义：源文件保持纯 ASCII，
 * 不依赖编译器/控制台的代码页，中文不会变成乱码。
 *
 * 用法：node dock/gen-data.mjs
 */
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import { fileURLToPath } from 'node:url';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(HERE, '..');
const SITE = path.join(ROOT, 'jinsuper.rth1.xyz');
const CLASS_TABLE = path.join(SITE, 'class/classtable.html');
const ROSTER = path.join(SITE, 'class/data/roster.json');
const OUT = path.join(HERE, 'src/data_gen.h');

/* ── 1. 从 classtable.html 抠出 NORMAL.rows ─────────────────────────────── */
const html = fs.readFileSync(CLASS_TABLE, 'utf8');

function sliceObject(text, startMarker) {
  const start = text.indexOf(startMarker);
  if (start < 0) throw new Error('找不到 ' + startMarker);
  const braceStart = text.indexOf('{', start);
  let depth = 0;
  for (let i = braceStart; i < text.length; i++) {
    const ch = text[i];
    if (ch === '{') depth++;
    else if (ch === '}') {
      depth--;
      if (depth === 0) return text.slice(text.indexOf('var', start), i + 1);
    }
  }
  throw new Error('括号没配平：' + startMarker);
}

/* 这几段都是**纯字面量**（数组 / 对象），没有函数调用 —— 放进空沙箱里 eval 就够了 */
const blockStart = html.indexOf('var MORNING_CELLS');
const blockEnd = (() => {
  const seg = html.slice(blockStart);
  const end = seg.indexOf('/* ── 版本 2');
  return blockStart + end;
})();
const literalSrc = html.slice(blockStart, blockEnd);
const sandbox = {};
vm.runInNewContext(literalSrc + '\n;({ MORNING_CELLS, NOON_SELF, EVENING_CELLS, HOMEROOM, NORMAL });', sandbox);
const NORMAL = sandbox.NORMAL;
if (!NORMAL || !Array.isArray(NORMAL.rows)) throw new Error('没读到 NORMAL.rows');

const DAYS = 5; /* 周一到周五 */

function splitTime(s) {
  /* '07:30–07:55'：中间是 EN DASH，也可能是 - 或 ~，统一按「非数字」切 */
  const parts = String(s).split(/[^0-9:]+/).filter(Boolean);
  if (parts.length < 2) return null;
  const toMin = (t) => {
    const [h, m] = t.split(':').map(Number);
    return h * 60 + m;
  };
  return [toMin(parts[0]), toMin(parts[1])];
}

const periods = [];
for (const row of NORMAL.rows) {
  const span = splitTime(row.time);
  if (!span) throw new Error('时间格式不认识：' + row.time);
  const subs = new Array(DAYS).fill('');
  const teachers = new Array(DAYS).fill('');
  if (Array.isArray(row.cells)) {
    for (let d = 0; d < DAYS; d++) {
      const cell = String(row.cells[d] || '');
      const [sub, teacher] = cell.split('|');
      subs[d] = (sub || '').trim();
      teachers[d] = (teacher || '').trim();
    }
  } else if (row.type === 'full') {
    /* 「晚读」这种整行：text 当科目，extra 当老师 */
    for (let d = 0; d < DAYS; d++) {
      subs[d] = String(row.text || '');
      teachers[d] = String(row.extra || '');
    }
  }
  periods.push({
    label: String(row.label || ''),
    kind: row.type === 'class' ? 0 : row.type === 'break' ? 1 : 2,
    start: span[0],
    end: span[1],
    text: String(row.text || ''),
    subs,
    teachers,
  });
}

/* ── 2. 名单 ────────────────────────────────────────────────────────────── */
const roster = JSON.parse(fs.readFileSync(ROSTER, 'utf8'));
const names = roster.names.filter((n) => typeof n === 'string' && n.trim());

/* ── 3. 出 C++ 头文件 ──────────────────────────────────────────────────── */
const esc = (s) => {
  let out = '';
  for (const ch of String(s)) {
    const cp = ch.codePointAt(0);
    if (cp < 0x80) {
      if (ch === '\\') out += '\\\\';
      else if (ch === '"') out += '\\"';
      else out += ch;
    } else {
      out += '\\u' + cp.toString(16).toUpperCase().padStart(4, '0');
    }
  }
  return 'L"' + out + '"';
};

const lines = [];
const P = (x) => lines.push(x);

P('/* 生成物：由 dock/gen-data.mjs 从 classtable.html 的 NORMAL.rows 与 roster.json 生成，别手改 */');
P('#pragma once');
P('');
P('namespace data {');
P('');
P('struct Period {');
P('    const wchar_t* label;      /* 早自修 / 一 / 二 ... / 晚自习三 */');
P('    int            kind;       /* 0 = 上课, 1 = 休息, 2 = 整行活动 */');
P('    int            start;      /* 距 0 点的分钟数 */');
P('    int            end;');
P('    const wchar_t* subject[5]; /* 周一 ... 周五 */');
P('    const wchar_t* teacher[5];');
P('};');
P('');
P('static const Period kPeriods[] = {');

for (const p of periods) {
  const subs = p.subs.map(esc).join(', ');
  const tea = p.teachers.map(esc).join(', ');
  P('    { ' + esc(p.label) + ', ' + p.kind + ', ' + p.start + ', ' + p.end + ',');
  P('      { ' + subs + ' },');
  P('      { ' + tea + ' } },');
}

P('};');
P('static const int kPeriodCount = ' + periods.length + ';');
P('');
P('static const wchar_t* const kNames[] = {');
for (let i = 0; i < names.length; i += 6) {
  P('    ' + names.slice(i, i + 6).map(esc).join(', ') + ',');
}
P('};');
P('static const int kNameCount = ' + names.length + ';');
P('');
P('static const wchar_t kClassName[] = ' + esc(roster.class || '八年(11)班') + ';');
P('');
P('} // namespace data');
P('');

fs.mkdirSync(path.dirname(OUT), { recursive: true });
fs.writeFileSync(OUT, lines.join('\n'), 'utf8');

console.log('OK ' + path.relative(ROOT, OUT));
console.log('  课程 ' + periods.length + ' 节 · 名单 ' + names.length + ' 人');

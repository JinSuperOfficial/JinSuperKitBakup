#!/usr/bin/env node
/**
 * build/test-hwk-markup.mjs —— 站点上的「常用内容」标记行
 * ---------------------------------------------------------------
 * 作业编辑器把常用内容写成标记行（`作业本① P12-14`），站点也要认这套语法。
 * 为了让「同一件事只有一份实现」，站点用的 class/hwk-markup.js 是
 * build/gen-hwk-markup.mjs 从 desktop/src/ui/hwk/format.js 复制出来的。
 *
 * 这个测试盯三件事：
 *   1. 生成物与编辑器的实现逐字一致（改了一边忘了另一边 → 红）
 *   2. homework.html 真的引了它，并且渲染时走的是 renderHwkLine
 *   3. 解析/渲染的关键行为（页码归一、小题 1. 2.、认不出当自定义）
 */
import fs from 'node:fs';
import path from 'node:path';
import { pathToFileURL, fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const src = path.join(root, 'desktop', 'src', 'ui', 'hwk', 'format.js');
const site = path.join(root, 'jinsuper.rth1.xyz', 'class', 'hwk-markup.js');
const page = fs.readFileSync(path.join(root, 'jinsuper.rth1.xyz', 'class', 'homework.html'), 'utf8');

let failed = 0;
function check(name, ok, detail) {
  if (ok) {
    console.log('  ok  ' + name);
    return;
  }
  failed++;
  console.error('  FAIL ' + name + (detail ? '  ← ' + detail : ''));
}

/* 1. 生成物一致 */
const header =
  '/* 由 build/gen-hwk-markup.mjs 从 desktop/src/ui/hwk/format.js 生成 —— 别手改。\n' +
  '   站点与作业编辑器共用同一份「常用内容」标记语言实现。 */\n';
const want = header + fs.readFileSync(src, 'utf8');
check('class/hwk-markup.js 与编辑器实现逐字一致', fs.existsSync(site) && fs.readFileSync(site, 'utf8') === want,
  '跑 node build/gen-hwk-markup.mjs');

/* 2. 页面接线 */
check('homework.html 引了 hwk-markup.js', /<script src="hwk-markup\.js(?:\?v=\d+)?"[^>]*><\/script>/.test(page));
check('渲染走 renderHwkLine', /renderHwkLine\(item\)/.test(page));
check('标记行输出带 data-hwk 的 span', /class="hwk-tag" data-hwk=/.test(page));
check('页面里不再直接 parseInlineMD(item)', !/<span class="text">\$\{parseInlineMD\(item\)\}<\/span>/.test(page));

/* 3. 行为（站点那份文件独立加载，证明它自己就能跑） */
/* 站点目录在根 package.json 的 "type": "module" 下，所以这里用 import：
   浏览器里它是普通 <script>（UMD 挂 window.HwkFmt），node 里同样走 UMD 的
   “没有 module 就挂全局”分支 —— 我们从 globalThis 拿。 */
await import(pathToFileURL(site).href);
const M = globalThis.HwkFmt;
const round = (s) => M.renderItem(M.parseLine(s));
check('页码：反序 → 小-大', round('作业本１ P14-12') === '作业本1 P12-14', round('作业本１ P14-12'));
check('页码：相同只留一个', round('名师面对面A P3-3') === '名师面对面A P3');
check('小题：①-⑩ 连写也认', round('记忆并默写 教材P12 ①②③') === '记忆并默写 教材P12 1. 2. 3.');
check('宽进：P 可省 + 括号备注', round('作业本（八上）12-14') === '作业本 P12-14（八上）', round('作业本（八上）12-14'));
check('作业本也认小题', round('作业本① P12-14 1. 2.') === '作业本① P12-14 1. 2.');
check('行首列表编号 1. / 1、 /（1）', round('1.  作业本① P12-14') === '作业本① P12-14' && round('1. 数学卷子两张') === '1. 数学卷子两张');
check('认不出 → 自定义原样', round('数学卷子两张') === '数学卷子两张');
check('iconKey 给得出图标', M.iconKey(M.parseLine('做 3 道错题')) === 'pen');

if (failed) {
  console.error(`\n${failed} 项不通过`);
  process.exit(1);
}
console.log('\nclass/hwk-markup.js 检查通过');

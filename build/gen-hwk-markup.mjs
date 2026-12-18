#!/usr/bin/env node
/**
 * build/gen-hwk-markup.mjs —— 把作业编辑器那份标记语言实现同步到站点
 * ---------------------------------------------------------------
 * 「常用内容」的标记行（`作业本① P12-14` / `记忆并背诵 教材P12-14 1. 3.`）
 * 在作业编辑器里由 `desktop/src/ui/hwk/format.js` 解析/渲染；站点
 * `class/homework.html` 也要认同一套语法 —— 但**只留一份实现**：
 *
 *   唯一来源：desktop/src/ui/hwk/format.js
 *   站点生成物：jinsuper.rth1.xyz/class/hwk-markup.js（页面里 <script> 引它）
 *
 * 跑法：node build/gen-hwk-markup.mjs          # 重新生成
 *       node build/gen-hwk-markup.mjs --check  # 只比较，不一致就退出 1（给测试用）
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const src = path.join(root, 'desktop', 'src', 'ui', 'hwk', 'format.js');
const out = path.join(root, 'jinsuper.rth1.xyz', 'class', 'hwk-markup.js');

const header =
  '/* 由 build/gen-hwk-markup.mjs 从 desktop/src/ui/hwk/format.js 生成 —— 别手改。\n' +
  '   站点与作业编辑器共用同一份「常用内容」标记语言实现。 */\n';

const want = header + fs.readFileSync(src, 'utf8');

if (process.argv.includes('--check')) {
  const now = fs.existsSync(out) ? fs.readFileSync(out, 'utf8') : '';
  if (now !== want) {
    console.error('class/hwk-markup.js 与 desktop/src/ui/hwk/format.js 不一致');
    console.error('跑：node build/gen-hwk-markup.mjs');
    process.exit(1);
  }
  console.log('ok class/hwk-markup.js 与编辑器实现一致');
} else {
  fs.writeFileSync(out, want);
  console.log('wrote ' + path.relative(root, out));
}

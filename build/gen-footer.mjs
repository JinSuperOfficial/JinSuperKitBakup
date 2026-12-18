#!/usr/bin/env node
/**
 * 组装站点页脚 → 各页面
 * ---------------------------------------------------
 * 页脚只在两处维护：`build/template/footer.html`（标记区）与
 * `jinsuper.rth1.xyz/lib/footer.css`。这个脚本把它们写进页面里那对
 * `@footer:start` / `@footer:end` 标记之间 —— **生成物别手改**。

 * 跑法：
 *   node build/gen-footer.mjs              写入（幂等：内容没变不写盘）
 *   node build/gen-footer.mjs --check      只核对（CI / npm run check 用）
 *   node build/gen-footer.mjs --verbose    连「没变」的页面也列出来
 *
 * 页面清单：build/footer-pages.json
 *   pages      手写页面 —— 这个脚本直接写
 *   generated  构建生成物（p/index.html、p/docs.html）—— build.mjs 注入，这里只核对
 *   skip       不装页脚的页面（前缀 + 原因）
 *   站点里新冒出一个 html 三边都没登记 → --check 报错，--write 自动插在 </body> 前
 *
 * 谁在调：
 *   · build/prep-deploy.mjs   组装时先跑一次（所以「组装时自动放到所有页脚」）
 *   · npm run check            跑 --check
 *   · build/build.mjs          生成 p/index.html / p/docs.html 时复用 renderBlock()
 */
import fs from 'node:fs';
import path from 'node:path';
import {
  PROJECT_ROOT, CONFIG_REL, TEMPLATE_REL, CSS_HREF, cssVersion,
  planPage, listSitePages, classify, readConfig,
} from './lib/footer.mjs';

const CHECK = process.argv.includes('--check');
const VERBOSE = process.argv.includes('--verbose');

const config = readConfig(PROJECT_ROOT);
const all = listSitePages(PROJECT_ROOT);
const buckets = classify(config, all);

const problems = [];
const warnings = [];
const lines = [];
let written = 0;
let unchanged = 0;
let added = 0;

for (const rel of buckets.pages) {
  let plan;
  try {
    plan = planPage(PROJECT_ROOT, rel);
  } catch (err) {
    problems.push(`${rel}：${err.message}`);
    continue;
  }

  if (plan.mode === 'no-body') {
    problems.push(`${rel}：找不到 </body>，也不是标记页 —— 结构变了？`);
    continue;
  }
  if (plan.mode === 'same') {
    unchanged++;
    if (VERBOSE) lines.push(`    = ${rel}`);
    continue;
  }

  const first = plan.mode === 'added';
  if (CHECK) {
    problems.push(first
      ? `${rel}：还没有页脚标记（跑 node build/gen-footer.mjs 接入）`
      : `${rel}：页脚没同步（跑 node build/gen-footer.mjs）`);
    continue;
  }

  fs.writeFileSync(plan.abs, plan.next, 'utf8');
  if (first) {
    added++;
    lines.push(`    ＋ ${rel}（首次接入：插在 </body> 前）`);
  } else {
    written++;
    lines.push(`    ± ${rel}`);
  }
}

/* 新页面：写模式自动接入（放 </body> 前），核对模式要求先做决定 */
for (const rel of buckets.unaccounted) {
  if (CHECK) {
    problems.push(`${rel}：站点里新出现的页面没登记 —— 加到 ${CONFIG_REL} 的 pages 或 skip`);
    continue;
  }
  try {
    const plan = planPage(PROJECT_ROOT, rel);
    if (plan.mode === 'no-body') {
      problems.push(`${rel}：新页面找不到 </body>，没法自动接入`);
      continue;
    }
    fs.writeFileSync(plan.abs, plan.next, 'utf8');
    added++;
    lines.push(`    ＋ ${rel}（未登记的新页面：已插在 </body> 前，记得补进 ${CONFIG_REL}）`);
  } catch (err) {
    problems.push(`${rel}：${err.message}`);
  }
}

/* 生成物：build.mjs 注入过，这里只核对（没跟上就给个提示，不算失败） */
for (const rel of buckets.generated) {
  const abs = path.join(PROJECT_ROOT, 'jinsuper.rth1.xyz', rel);
  if (!fs.existsSync(abs)) { warnings.push(`${rel}：还没生成过（跑 npm run build）`); continue; }
  const html = fs.readFileSync(abs, 'utf8');
  const hasBlock = /<!--\s*@footer:start/.test(html);
  const hasCss = html.includes(CSS_HREF);
  if (!hasBlock || !hasCss) {
    warnings.push(`${rel}：是生成物，页脚由 npm run build 注入 —— 这次没跟上，重跑一次构建即可`);
  } else if (VERBOSE) {
    lines.push(`    = ${rel}（生成物，已核对）`);
  }
}

/* ── 输出 ── */
const version = cssVersion(PROJECT_ROOT);
const head = CHECK ? '页脚自检' : '组装页脚';
console.log(`\n${head} · 模板 ${TEMPLATE_REL} · 样式 ${CSS_HREF}?v=${version}\n`);
if (lines.length) console.log(lines.join('\n'));
if (VERBOSE && !CHECK) console.log(`    = ${unchanged} 页未变`);

if (!CHECK) {
  console.log(`\n  写入 ${written} 页 · 新接入 ${added} 页 · 未变 ${unchanged} 页` +
    `（另有生成物 ${buckets.generated.length} 项由构建注入）`);
}

if (warnings.length) {
  console.log('\n  提示：');
  for (const w of warnings) console.log('    ⚠ ' + w);
}

if (problems.length) {
  console.log(CHECK ? '\n  ✗ 有页面没跟上：' : '\n  ✗ 有问题：');
  for (const p of problems) console.log('    ✗ ' + p);
  process.exit(1);
}

if (CHECK) console.log(`  ✓ ${buckets.pages.length} 个页面的页脚都已同步`);

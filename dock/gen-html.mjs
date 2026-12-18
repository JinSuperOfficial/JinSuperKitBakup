#!/usr/bin/env node
/**
 * dock/gen-html.mjs —— 生成「随机抽选」的网页版（一个文件、双击就能用）
 * ===========================================================================
 * 输出两处，**内容完全一样**：
 *   1. jinsuper.rth1.xyz/class/pick.html   —— 站点上的网页版（下载页里链它）
 *   2. dock/out/随机抽选.html              —— 发布用的独立文件（发给同学，file:// 直接开）
 *
 * 为什么名单是**嵌进 HTML** 的：这个文件要能脱离站点单独用（U 盘拷、微信发），
 * 所以不 fetch roster.json；名单变了就重跑这个脚本再发一次。
 *
 * 大屏舞台的样式 / 脚本不在这里再写一份，而是从站点那份
 *   class/random-stage.css
 *   class/random-stage.js
 * 原样读进来内联 —— 站点版和单文件版永远是同一个舞台。
 *
 * 用法：node dock/gen-html.mjs
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(HERE, '..');
const ROSTER = path.join(ROOT, 'jinsuper.rth1.xyz/class/data/roster.json');
const STAGE_CSS = path.join(ROOT, 'jinsuper.rth1.xyz/class/random-stage.css');
const STAGE_JS = path.join(ROOT, 'jinsuper.rth1.xyz/class/random-stage.js');
const SITE_OUT = path.join(ROOT, 'jinsuper.rth1.xyz/class/pick.html');
const DOCK_OUT = path.join(HERE, 'out/随机抽选.html');

const roster = JSON.parse(fs.readFileSync(ROSTER, 'utf8'));
const names = roster.names.filter((n) => typeof n === 'string' && n.trim());
const stageCss = fs.readFileSync(STAGE_CSS, 'utf8');
const stageJs = fs.readFileSync(STAGE_JS, 'utf8');

const TPL = `<!DOCTYPE html>
<html lang="zh-CN">
<head>
<meta charset="UTF-8">
<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
<meta name="theme-color" content="#07060B">
<title>随机抽选 · 八年(11)班</title>
<!--
  随机抽选（网页版·大屏舞台）—— 一个文件，双击就能用；名单已经嵌在里面。
  生成物，别手改：源头是 dock/gen-html.mjs（跑 node dock/gen-html.mjs 重新生成）。
  舞台实现：class/random-stage.css + class/random-stage.js，生成时原样内联；
  站点上那份 /class/pick.html 与这份逐字一致。
-->
<style>
  html, body{ margin:0; min-height:100%; background:#07060B; }
  body{ font-family:"PingFang SC","Hiragino Sans GB","Microsoft YaHei",system-ui,-apple-system,sans-serif; }
  #pickStage{ min-height:100dvh; }
  .ps-boot{
    display:grid; place-items:center; min-height:100dvh; margin:0;
    color:rgba(248,243,233,.42); font-size:12px; letter-spacing:.24em;
  }
</style>
<style>
__STAGE_CSS__
</style>
</head>
<body class="ps-standalone">
<div id="pickStage" class="pick-stage" aria-label="随机抽选舞台">
  <p class="ps-boot">正在点亮舞台…</p>
</div>

<script>
var NAMES = __NAMES__;
</script>
<script>
__STAGE_JS__
</script>
<script>
(function(){
  'use strict';
  if (!window.PickStage) return;
  window.PickStage.mount({ root: '#pickStage', names: NAMES, drawnKey: 'pick.drawn' });
})();
</script>
</body>
</html>
`;

const html = TPL
  /* 名单是可信数据，但内联进 <script> 时把 < 转义掉，免得以后有人改出个 </script> */
  .replace('__NAMES__', JSON.stringify(names).replace(/</g, '\\u003c'))
  .replace('__STAGE_CSS__', () => stageCss)
  .replace('__STAGE_JS__', () => stageJs);

fs.mkdirSync(path.dirname(DOCK_OUT), { recursive: true });
fs.writeFileSync(SITE_OUT, html, 'utf8');
fs.writeFileSync(DOCK_OUT, html, 'utf8');

console.log('✓ ' + path.relative(ROOT, SITE_OUT));
console.log('✓ ' + path.relative(ROOT, DOCK_OUT));
console.log('  名单 ' + names.length + ' 人 · ' + Math.round(html.length / 1024) + ' KB');

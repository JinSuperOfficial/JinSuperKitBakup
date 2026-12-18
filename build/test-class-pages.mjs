/**
 * 811 两个新页面 + 留言板的「契约」测试
 * ---------------------------------------------------------------------------
 * 这一轮加的东西有一个共同点：**几处文件必须一起对**，错一处不会报错、只会静静错。
 * 所以这里逐个钉住，跑法：node build/test-class-pages.mjs（已登记进 npm run check）
 *
 *   1. class/data/roster.json  —— 51 人名单，和 class/run.html 里那份逐字一致
 *   2. class/data/msg-api.php  —— 云函数契约（动作 / KV / 名单 / 节流 / 删除权 / 不碰系统）
 *   3. class/homework.html     —— 留言板接线（名单 + 接口 + 按天归档 + 金旭才能删）
 *   4. class/report.html       —— 报表口径（保留字 / 别名 / 非空行 / 数据源）
 *   5. class/random.html       —— 抽选（crypto + 拒绝采样 + 不重复 + 手画 SVG）
 *   6. class/tools.json + lib/manifest.js —— 两张卡片在、两个图标在
 *   7. sitemap.xml             —— 重新生成过（生成物不许手改）
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const PROJECT = path.resolve(HERE, '..');
const SITE = path.join(PROJECT, 'jinsuper.rth1.xyz');

let pass = 0, fail = 0;
const ok = (m) => { pass++; console.log('  ✓ ' + m); };
const bad = (m) => { fail++; console.log('  ✗ ' + m); };
const check = (m, cond, extra) => (cond ? ok(m + (extra ? '：' + extra : '')) : bad(m + (extra ? '：' + extra : '')));

const read = (rel) => fs.readFileSync(path.join(SITE, rel), 'utf8');
const exists = (rel) => fs.existsSync(path.join(SITE, rel));

/* ═══════════════════════ 1. 名单 ═══════════════════════ */
console.log('\n── 1. class/data/roster.json ──');
const roster = JSON.parse(read('class/data/roster.json'));
check('文件在，且有 class / title / source / count / names',
  !!(roster.class && roster.title && roster.source && roster.count && Array.isArray(roster.names)));
check('51 个人', roster.names.length === 51, roster.names.length + ' 人');
check('count 字段和 names 对得上', roster.count === roster.names.length);
check('没有重复、没有空名字、没有前后空格',
  new Set(roster.names).size === roster.names.length &&
  roster.names.every((n) => typeof n === 'string' && n.trim() === n && n.length > 0));
check('全是中文姓名（2–4 字）', roster.names.every((n) => /^[\u4e00-\u9fa5]{2,4}$/.test(n)));

/* 和运动会页里那份老名单必须逐字一致 —— 名单只有一份来源，分叉了最难查 */
const runHtml = read('class/run.html');
const m = /const CLASS_LIST = \[([\s\S]*?)\];/.exec(runHtml);
check('class/run.html 里还留着 CLASS_LIST（运动会页要按它挑人）', !!m);
if (m) {
  const legacy = m[1].split(',').map((s) => s.trim().replace(/^'|'$/g, '')).filter(Boolean);
  const diff = legacy.filter((n) => roster.names.indexOf(n) === -1)
    .concat(roster.names.filter((n) => legacy.indexOf(n) === -1));
  check('老名单和 roster.json 逐字一致（不一致就说明有人只改了一边）', diff.length === 0, diff.join(' / ') || '一致');
  check('老名单也是 51 人', legacy.length === 51, legacy.length + ' 人');
}
check('金旭在名单里（他是唯一能删留言的人）', roster.names.indexOf('金旭') !== -1);

/* ═══════════════════════ 2. 云函数 ═══════════════════════ */
console.log('\n── 2. class/data/msg-api.php ──');
const php = read('class/data/msg-api.php');
check('是 PHP 云函数（<?php 开头）', php.trimStart().startsWith('<?php'));
check('用的是热铁盒 KV：new Database(...)', /new Database\(\s*DB_NAME\s*\)/.test(php) && /const DB_NAME\s*=/.test(php));
check('四个动作都在：list / post / del / ping',
  ["'list'", "'post'", "'del'", "'ping'"].every((a) => php.indexOf('$action === ' + a) !== -1));
check('永远回 JSON（Content-Type + json_encode）',
  /Content-Type:\s*application\/json/.test(php) && /json_encode\(/.test(php));
check('读 GET / POST / JSON body 三种入参', /_GET\[/.test(php) && /_POST\[/.test(php) && /php:\/\/input/.test(php));
check('名单从 class/data/roster.json 读（相对站点根，没写开头斜杠）',
  /const ROSTER_FILE\s*=\s*'class\/data\/roster\.json'/.test(php));
check('日期必须是 YYYY-MM-DD', /\\d\{4\}-\\d\{2\}-\\d\{2\}/.test(php));
check('按天归档：键里带日期 + 11 位秒级时间戳',
  /'m-' \. \$date \. '-' \. sprintf\('%011d'/.test(php));
check('删除权 = 金旭 + 口令（用户指定的那种「不用藏」）',
  /const ADMIN\s*=\s*'金旭'/.test(php) && /const ADMIN_TOKEN\s*=\s*'114514'/.test(php) &&
  /\$name !== ADMIN/.test(php) && /\$token !== ADMIN_TOKEN/.test(php));
check('节流 + 每日上限 + 全库上限都在',
  /const COOLDOWN\s*=\s*\d+/.test(php) && /const DAY_CAP\s*=\s*\d+/.test(php) &&
  /const KEEP_MAX\s*=\s*\d+/.test(php) && /function prune\(/.test(php));
check('正文有长度上限（值上限 65535 字符，别写爆）', /const MAX_TEXT\s*=\s*\d+/.test(php) && /mb_substr|substr\(/.test(php));
check('捣乱参数（name[]=x）不会变成 "Array"', /is_array\(\$s\)/.test(php));
check('删除只认自己那种键（正则全串匹配）', /preg_match\('\/\^m-/.test(php));
check('不碰系统命令 / 不写文件 / 没有 eval',
  !/\b(eval|exec|system|shell_exec|passthru|proc_open)\s*\(/.test(php) &&
  !/file_put_contents\s*\(/.test(php) && !/unlink\s*\(/.test(php));
check('没有 base64 / data: 之类（全站禁令）', !/base64_|base64\(|data:image/i.test(php));
const braces = (php.match(/\{/g) || []).length - (php.match(/\}/g) || []).length;
const parens = (php.match(/\(/g) || []).length - (php.match(/\)/g) || []).length;
check('花括号 / 圆括号配平（没有 PHP 二进制，先拿这个兜底）', braces === 0 && parens === 0,
  '{}=' + braces + ' ()=' + parens);
check('每个 function 都有函数体', (php.match(/function\s+\w+\s*\(/g) || []).length ===
  (php.match(/function\s+\w+\s*\([^)]*\)\s*\{/g) || []).length);

/* ═══════════════════════ 3. 作业页接线 ═══════════════════════ */
console.log('\n── 3. class/homework.html 的留言板 ──');
const hw = read('class/homework.html');
check('渲染完一份作业就挂一次留言板（按 currentId / currentDate）',
  /MsgBoard\.sync\(currentId, currentDate\)/.test(hw));
check('留言板图标按钮在头部的动作区里', /id="msgBtn"/.test(hw));
check('删留言要先填口令：口令框 + 金旭判断',
  /id="msgToken"/.test(hw) && /nameSel\.value !== ADMIN/.test(hw));
check('三条接口路径 + 三条名单路径（相对 / 绝对 / 根）',
  ['\.\/data\/msg-api\.php', '\/class\/data\/msg-api\.php', '\/data\/msg-api\.php',
   '\.\/data\/roster\.json', '\/class\/data\/roster\.json', '\/data\/roster\.json']
    .every((p) => new RegExp(p.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')).test(hw)));
check('本机留言 / 云端缓存 / 记住名字 三个键都在',
  /LOCAL_DIR\s*=\s*'hw\.msg\.local\.'/.test(hw) && /CACHE_DIR\s*=\s*'hw\.msg\.cache\.'/.test(hw) &&
  /NAME_KEY\s*=\s*'hw\.who'/.test(hw));
check('拿不到合法 JSON 就降级（不是报错）—— 有 local 那条路',
  /setMode\('local'\)/.test(hw) && /catch\s*\(\s*err\s*\)/.test(hw));
check('6 秒超时，别让页面干等',
  /setTimeout\(function\(\)\{[\s\S]{0,200}reject\(new Error\('超时'\)\)/.test(hw) ||
  /, 6000\);/.test(hw));

/* ═══════════════════════ 4. 报表页 ═══════════════════════ */
console.log('\n── 4. class/report.html ──');
check('文件在', exists('class/report.html'));
const report = read('class/report.html');
check('带 theme.js + favicon + viewport', /lib\/theme\.js/.test(report) && /favicon\.svg/.test(report) && /viewport-fit=cover/.test(report));
check('数据源是 class/data/hwk/index.json（三条路径）',
  /'\.\/data\/hwk\/index\.json'/.test(report) && /'\/class\/data\/hwk\/index\.json'/.test(report));
/* 口径必须和作业页同源：保留字集合 = INLINE_RESERVED + '笔记' */
const inlineReserved = /const INLINE_RESERVED = \[([\s\S]*?)\];/.exec(hw);
check('作业页还能读到 INLINE_RESERVED（报表这边要靠它对齐）', !!inlineReserved);
if (inlineReserved) {
  const list = inlineReserved[1].match(/'[^']+'/g).map((s) => s.replace(/'/g, ''));
  const missing = list.filter((k) => report.indexOf("'" + k + "'") === -1);
  check('报表的保留字覆盖了作业页那张表', missing.length === 0, missing.join(', ') || '全都有');
  check('另外还把「笔记」也算进保留字（它不是科目）', /'笔记'/.test(report));
}
check('固定五科 + 别名都认（chinese / yuwen / math …）',
  ['chinese', 'yuwen', 'math', 'shuxue', 'english', 'yingyu', 'science', 'kexue', 'social', 'shehui']
    .every((a) => report.indexOf("'" + a + "'") !== -1));
check('一行 = 一条：和作业页同款 splitLines（也认被转义的 \\n）', /replace\(\/\\\\n\/g, '\\n'\)/.test(report));
check('按 ISO 周聚合', /function isoWeek\(/.test(report));
check('有「找科目」输入框 + 点一科展开日期',
  /id="find"/.test(report) && /class="detail"/.test(report) && /aria-expanded/.test(report));
check('明暗两套（data-appearance）/ 圆角走 token',
  /\[data-appearance="dark"\]/.test(report) && /--radius-card/.test(report));
check('没有外部资源 / base64', !/https?:\/\/[^\s"'<>]*\.(js|css|woff2?|png|jpg)/i.test(report) && !/base64/i.test(report));

check('报表：类型 / 平均两张卡 + 图表入口',
  /id="typeStats"/.test(report) && /id="avgStats"/.test(report) && /class\/charts\.html/.test(report));
check('报表引了 hwk-stats.js（类型/平均的唯一实现）', /hwk-stats\.js/.test(report));

/* ═══════════════════════ 4b. 图表页 ═══════════════════════ */
console.log('\n── 4b. class/charts.html ──');
check('文件在', exists('class/charts.html'));
const charts = read('class/charts.html');
check('四个选项卡都在', ['bar', 'pie', 'hist', 'box'].every((t) => new RegExp('data-tab="' + t + '"').test(charts)));
check('本地 ECharts（不请求 CDN）', /lib\/echarts\.min\.js/.test(charts) && !/https?:\/\/[^\s"'<>]*\.js/i.test(charts));
check('图表数据走 hwk-stats.js', /hwk-stats\.js/.test(charts));
check('50 档色阶', /palette\(\)/.test(charts) && /50 档/.test(charts));
check('图表页有页脚', /@footer:start/.test(charts));

/* ═══════════════════════ 5. 抽选页 ═══════════════════════ */
console.log('\n── 5. class/random.html ──');
check('文件在', exists('class/random.html'));
const random = read('class/random.html');
const stageJs = read('class/random-stage.js');
const stageCss = read('class/random-stage.css');
check('名单还是那一份（class/data/roster.json）', /'\.\/data\/roster\.json'/.test(random));
check('舞台拆成可复用的一份（站点版 + 单文件版共用）',
  /random-stage\.css/.test(random) && /random-stage\.js/.test(random));
check('随机源是 crypto.getRandomValues', /crypto\.getRandomValues|getRandomValues\(/.test(stageJs));
check('拒绝采样（不许直接 % n，会偏）', /4294967296 \/ n/.test(stageJs) && /while \(v >= max\)/.test(stageJs));
check('抽 n 个不重复（洗牌取前 n）', /function sample\(/.test(stageJs));
check('「不重复」勾上时本轮抽过的排除 + 本机记住',
  /id="noRepeat"/.test(stageJs) && /'pick\.drawn'|pick\.drawn/.test(stageJs) && /localStorage\.setItem\(key/.test(stageJs));
check('结果区是 aria-live（屏幕阅读器能听到抽到谁）', /id="names"[^>]*aria-live="polite"/.test(stageJs));
check('尊重 reduced-motion（那时不做摇签动画）',
  /prefers-reduced-motion: reduce/.test(stageCss) && /reduceMotion/.test(stageJs));
/* 手画的签筒：inline SVG、有 role/aria-label、不引外部图 */
const svg = /<svg class="art"[\s\S]*?<\/svg>/.exec(stageJs);
check('有一张手画的 inline SVG（签筒）', !!svg);
if (svg) {
  check('SVG 有 role=img + aria-label', /role="img"/.test(svg[0]) && /aria-label="/.test(svg[0]));
  check('SVG 画得够细（≥8 条 path + 椭圆筒口 + 811 印）',
    (svg[0].match(/<path/g) || []).length >= 8 &&
    /<ellipse/.test(svg[0]) && />811</.test(svg[0]));
  check('SVG 不引用外部图片 / base64', !/href=|xlink:|base64/i.test(svg[0]));
}
check('大屏舞台：全屏 + 光束 + 粒子画布 + 冲击波',
  /requestFullscreen/.test(stageJs) && /ps-beam/.test(stageCss) &&
  /ps-fx/.test(stageJs) && /ps-shock/.test(stageCss));
check('不是小卡片：舞台铺满视口，名字用 vmin 放大',
  /min-height:100dvh/.test(stageCss) && /15\.5vmin/.test(stageCss));
check('舞台样式 / 脚本也不引外部资源',
  !/https?:\/\//.test(stageCss) && !/https?:\/\//.test(stageJs) && !/base64/i.test(stageCss + stageJs));
check('没有外部资源', !/<script[^>]+src=["']https?:/i.test(random) && !/base64/i.test(random));

/* ═══════════════════════ 6. 清单 + 图标 ═══════════════════════ */
console.log('\n── 6. class/tools.json + lib/manifest.js ──');
const tools = JSON.parse(read('class/tools.json'));
const reportItem = tools.items.find((i) => i.id === 'report');
const randomItem = tools.items.find((i) => i.id === 'random');
check('tools.json 里加了 report / random 两条', !!reportItem && !!randomItem);
check('href / icon / kind 都对',
  reportItem && reportItem.href === '/class/report.html' && reportItem.icon === 'chart' &&
  randomItem && randomItem.href === '/class/random.html' && randomItem.icon === 'draw');
check('kind 是清单允许的那几种', [reportItem, randomItem].every((i) => ['canvas', 'color', 'demo', 'doc', 'game', 'tool', 'page'].indexOf(i.kind) !== -1));
check('两条都有 desc（卡片上要显示）', [reportItem, randomItem].every((i) => typeof i.desc === 'string' && i.desc.length > 10));
check('order 唯一（排序不能撞）',
  new Set(tools.items.map((i) => i.order)).size === tools.items.length);
const manifestJs = read('lib/manifest.js');
check('两个图标都进了 ICONS 注册表', /^\s{4}chart:/m.test(manifestJs) && /^\s{4}draw:/m.test(manifestJs));
check('清单里用到的每个图标名都在注册表里', tools.items.every((i) => new RegExp('^\\s{4}' + i.icon + ':', 'm').test(manifestJs)));
check('811 工具箱页仍是清单驱动（没有手写卡片）',
  !/<a class="card" href="\/class\/report/.test(read('class/index.html')) &&
  /renderCards\(grid, col\.items/.test(read('class/index.html')));

/* ═══════════════════════ 7. 生成物 ═══════════════════════ */
console.log('\n── 7. sitemap.xml（生成物，跑过 gen-site-index 才有） ──');
const sitemap = read('sitemap.xml');
for (const rel of ['/class/report.html', '/class/random.html']) {
  check('sitemap 里有 ' + rel, sitemap.indexOf(rel) !== -1);
}
check('sitemap 仍是绝对地址（blog.origin 前缀）', /<loc>https:\/\/www\.jinsuper\.cn\//.test(sitemap));

/* ═══════════════════════ 8. Windows 小工具（dock/） ═══════════════════════ */
console.log('\n── 8. dock/（悬浮窗 + 随机抽选 + 网页版） ──');
const ROOT2 = PROJECT;   /* build/test-*.mjs 里的 PROJECT 已经是仓库根 */
const DOCK = path.join(ROOT2, 'dock');

function decodeWide(escaped) {
  return escaped.replace(/\\u([0-9A-Fa-f]{4})/g, (_, hex) =>
    String.fromCharCode(parseInt(hex, 16)));
}

check('dock/ 在仓库根目录（不在站点里，部署时不会被带上去）',
  fs.existsSync(path.join(DOCK, 'src/smart_dock.cpp')) &&
  !fs.existsSync(path.join(SITE, 'dock')));

/* ① 生成物 data_gen.h 必须和两处源头对得上 —— 改了课表/名单却忘了重编？这里红 */
const gen = fs.readFileSync(path.join(DOCK, 'src/data_gen.h'), 'utf8');
check('data_gen.h 标了「生成物」', /生成物/.test(gen) && /gen-data\.mjs/.test(gen));

const nameBlock = /kNames\[\] = \{([\s\S]*?)\};/.exec(gen);
const genNames = nameBlock
  ? [...nameBlock[1].matchAll(/L"((?:[^"\\]|\\.)*)"/g)].map((m) => decodeWide(m[1]))
  : [];
check('data_gen.h 里的名单和 roster.json 逐字一致（顺序也一样）',
  genNames.length === roster.names.length &&
  genNames.every((n, i) => n === roster.names[i]),
  genNames.length + ' / ' + roster.names.length);

const periodCount = Number((/kPeriodCount = (\d+)/.exec(gen) || [])[1]);
check('课程节数和 classtable.html 的 NORMAL.rows 一致', periodCount === 16, String(periodCount) + ' 节');
check('第一节课是 07:30（450 分钟）', /\{ L"[^"]*", 0, 450, 475,/.test(gen));
check('最后一节到 20:35（1235 分钟）', new RegExp('1235,?\\s*\\n?\\s*\\{[^}]*\\} \\},').test(gen) || /, 1235,/.test(gen));
/* 生成物里是 L"\u6570\u5B66" 这种转义（源文件纯 ASCII），所以正则要按字面反斜杠匹配 */
check('周一第一节是数学（和课表一致）',
  gen.indexOf('L"\\u6570\\u5B66", L"\\u793E\\u4F1A"') !== -1);

/* ② build.cmd：纯 ASCII + CRLF（LF 会让 cmd 按字节错位读行） */
const buildCmd = fs.readFileSync(path.join(DOCK, 'build.cmd'));
check('build.cmd 是纯 ASCII', buildCmd.every((b) => b < 128));
check('build.cmd 用 CRLF 换行', buildCmd.includes(Buffer.from('\r\n')));
check('build.cmd 是静态链接（-static + -static-libgcc + -static-libstdc++）',
  /-static\b/.test(buildCmd.toString()) && /-static-libgcc/.test(buildCmd.toString()) &&
  /-static-libstdc\+\+/.test(buildCmd.toString()));
check('build.cmd 两个 exe 都编（含 windres 图标）',
  /smart_dock\.exe/.test(buildCmd.toString()) && /random_pick\.exe/.test(buildCmd.toString()) &&
  /windres/.test(buildCmd.toString()));

/* ③ 两个 exe 的图标资源在 */
check('两个 .ico 都在（windres 要用）',
  fs.existsSync(path.join(DOCK, 'icon/smart_dock.ico')) &&
  fs.existsSync(path.join(DOCK, 'icon/random.ico')));
for (const rcName of ['smart_dock.rc', 'random_pick.rc']) {
  const rc = fs.readFileSync(path.join(DOCK, rcName), 'utf8');
  check(rcName + ' 里有 ICON 与版本信息', /1 ICON "/.test(rc) && /VERSIONINFO/.test(rc));
}

/* ④ 网页版：单文件、名单内嵌、没有站外脚本 */
const pickHtml = read('class/pick.html');
const pickNames = /var NAMES = (\[[\s\S]*?\]);/.exec(pickHtml);
check('class/pick.html 是生成物（注释里写了源头）', /dock\/gen-html\.mjs/.test(pickHtml));
check('网页版名单内嵌且和 roster.json 一致',
  !!pickNames && JSON.stringify(JSON.parse(pickNames[1])) === JSON.stringify(roster.names),
  pickNames ? '内嵌 ' + JSON.parse(pickNames[1]).length + ' 人' : '没找到 NAMES');
check('网页版不 fetch 任何东西（file:// 也能用）', !/fetch\(/.test(pickHtml));
check('网页版没有站外资源', !/<script[^>]+src=["']https?:/i.test(pickHtml) && !/https?:\/\//.test(pickHtml));
check('网页版有「等待抽选」和「抽一个人」', /等待抽选/.test(pickHtml) && /抽一个人/.test(pickHtml));
check('网页版内联的是同一个大屏舞台（不是另写一份小卡片）',
  /PickStage/.test(pickHtml) && /ps-beam/.test(pickHtml) && /ps-fx/.test(pickHtml));
const pickExeSrc = fs.readFileSync(path.join(DOCK, 'src/random_pick.cpp'), 'utf8');
check('random_pick.exe 优先打开同目录的大屏 html（找不到才退回小窗）',
  /随机抽选\.html/.test(pickExeSrc) && /ShellExecuteW/.test(pickExeSrc));

/* ⑤ 下载页 */
const download = read('download.html');
check('download.html 在站点根目录', fs.existsSync(path.join(SITE, 'download.html')));
check('两个网盘链接都在',
  download.includes('https://1825844605.share.123pan.cn/123pan/WO3Njv-J7T5') &&
  download.includes('https://jinsuper.lanzn.com/b00g4mpy2f'));
check('蓝奏云写了密码 1234', /密码\s*<b>1234<\/b>/.test(download) || /1234/.test(download));
check('外链带 rel="noopener"', /rel="noopener"/.test(download));
check('下载页指向网页版 /class/pick.html', /class\/pick\.html/.test(download));
check('下载页没有站外脚本 / 外链字体',
  !/<script[^>]+src=["']https?:/i.test(download) && !/fonts\.googleapis|cdn\./i.test(download));
check('下载页说明静态链接（无需运行时）', /静态链接|不需要 \.NET/.test(download));
check('811 工具箱页脚加了「下载客户端」入口', /href="\/download\.html"/.test(read('class/index.html')));

/* ⑥ 生成物与忽略 */
check('sitemap 里有 /download.html 与 /class/pick.html',
  sitemap.indexOf('/download.html') !== -1 && sitemap.indexOf('/class/pick.html') !== -1);
const gitignore = fs.readFileSync(path.join(ROOT2, '.gitignore'), 'utf8');
check('.gitignore 排除了 dock/out（编译产物不入库）', /dock\/out\//.test(gitignore));

console.log('\n合计 ' + (pass + fail) + ' 项：通过 ' + pass + '，失败 ' + fail);
process.exit(fail ? 1 : 0);

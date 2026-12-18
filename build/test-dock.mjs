/**
 * dock/ 悬浮窗 2.0 的「契约」测试
 * ---------------------------------------------------------------------------
 * 这一轮改的东西有一个共同点：**改一处、忘一处不会报错，只会静静错**
 * （设置页有四格但代码只认三格、画笔默认值改了但按钮没接、导出的目录拼错…）。
 * 这里逐个钉住。跑法：node build/test-dock.mjs（已登记进 npm run check）
 *
 *   1. 四种形态 —— 枚举、设置页四格、顶栏收起成小球（不再有 6px 细条）
 *   2. 改大小 —— Dp 乘缩放、拖边缘的把手、Size / TopPct 记注册表
 *   3. 画笔三模式 —— 关闭 / 屏幕笔 / 五指捏合（默认），注入触摸的 API 在
 *   4. 演示模式 —— 只读、目录拼的是 AppData\jinsuper-desktop\hwk\seewo_application_reg
 *   5. build.cmd —— 纯 ASCII + CRLF，新源文件在编译行里（少一个就链接失败）
 *   6. 文档 —— README / project.md 不再写 1.1.0 的旧形态
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const PROJECT = path.resolve(HERE, '..');
const DOCK = path.join(PROJECT, 'dock');

let pass = 0,
  fail = 0;
const ok = (m) => {
  pass++;
  console.log('  ✓ ' + m);
};
const bad = (m) => {
  fail++;
  console.log('  ✗ ' + m);
};
const check = (m, cond, extra) =>
  cond ? ok(m + (extra ? '：' + extra : '')) : bad(m + (extra ? '：' + extra : ''));

const read = (rel) => fs.readFileSync(path.join(DOCK, rel), 'utf8');
const exists = (rel) => fs.existsSync(path.join(DOCK, rel));

const main = read(path.join('src', 'smart_dock.cpp'));
const uiCpp = read(path.join('src', 'ui.cpp'));
const uiH = read(path.join('src', 'ui.h'));
const penCpp = read(path.join('src', 'pen.cpp'));
const penH = read(path.join('src', 'pen.h'));
const seewoCpp = read(path.join('src', 'seewo.cpp'));
const buildCmd = read(path.join('build.cmd'));

/* ═══════════════════════ 1. 四种形态 ═══════════════════════ */
console.log('\n── 1. 四种形态 ──');
check('枚举里有 F_CARD / F_RAIL / F_TOP / F_BALL',
  /F_CARD\s*=\s*0/.test(main) && /F_RAIL\s*=\s*1/.test(main) &&
  /F_TOP\s*=\s*2/.test(main) && /F_BALL\s*=\s*3/.test(main));
check('设置页有「显示形态」四格（卡片 / 侧栏 / 顶栏 / 小球）',
  /L"显示形态"/.test(main) && /L"卡片", L"侧栏", L"顶栏", L"小球"/.test(main));
check('四格接的是 HIT_FORM0..3（少一格就点不动）',
  /HIT_FORM0\s*=\s*18/.test(main) && /HIT_FORM1\s*=\s*19/.test(main) &&
  /HIT_FORM2\s*=\s*20/.test(main) && /HIT_FORM3\s*=\s*21/.test(main));
check('顶栏「—」收成小球（HIT_BALL），不是 6px 细条',
  /HIT_BALL\s*=\s*17/.test(main) && /case HIT_BALL:/.test(main) && !/HIT_STRIP/.test(main));
check('小球固定左上角（PlaceWindow 里 F_BALL 用 work.left / work.top）',
  /g_state\.form == F_BALL[\s\S]{0,200}work\.left \+ ui::Dp\(12\)/.test(main));
check('小球是正圆（RadiusFor 里 d / 2）', /form == F_BALL[\s\S]{0,120}return d \/ 2/.test(main));
check('托盘右键也能切四种形态（id 1..4 → SetForm）',
  /id >= 1 && id <= 4/.test(main) && /L"小球（只显示进度）"/.test(main));
check('旧形态名清干净了（PaintMini / kMiniW / ComputeMiniLayout）',
  !/PaintMini|kMiniW|kMiniH|ComputeMiniLayout/.test(main));

/* ═══════════════════════ 2. 改大小 ═══════════════════════ */
console.log('\n── 2. 拖边缘改大小 ──');
check('ui 有 SetUiScale / UiScale，且 Dp 会乘上它',
  /void\s+SetUiScale\(double s\)/.test(uiH) && /Dp\(int v\)[\s\S]{0,220}g_uiScale/.test(uiCpp));
check('缩放改了会重建字体缓存（否则字号不跟着变）',
  /SetUiScale[\s\S]{0,200}ResetFonts\(\)/.test(uiCpp));
check('有把手 HIT_GRIP，命中区按形态给（卡片右下角 / 侧栏右边缘 / 顶栏右边缘）',
  /HIT_GRIP\s*=\s*25/.test(main) && /bool InGrip\(POINT pt\)/.test(main));
check('拖拽期间直接改窗口大小（WM_MOUSEMOVE 里有 g_sizing 分支）',
  /if \(g_sizing\)[\s\S]{0,300}ResizeForMode/.test(main));
check('大小 / 顶栏宽度落注册表（Size / TopPct）',
  /L"Size"/.test(main) && /L"TopPct"/.test(main));
check('启动时读回大小（70–180 才算数）',
  /L"Size"[\s\S]{0,120}size >= 70 && size <= 180/.test(main));
check('缩放夹在 0.7–1.8（手滑也不会缩没）',
  /if \(s < 0\.7\) s = 0\.7/.test(uiCpp) && /if \(s > 1\.8\) s = 1\.8/.test(uiCpp));

/* ═══════════════════════ 3. 画笔三模式 ═══════════════════════ */
console.log('\n── 3. 画笔功能 ──');
check('pen.h 有三个值（OFF / SCREEN / SEEWO）',
  /OFF\s*=\s*0/.test(penH) && /SCREEN\s*=\s*1/.test(penH) && /SEEWO\s*=\s*2/.test(penH));
check('默认是五指捏合（注册表没写过就 SEEWO）', /return SEEWO;/.test(penCpp));
check('设置页三格：关闭 / 屏幕笔 / 五指捏合',
  /L"显示形态"/.test(main) && /L"关闭", L"屏幕笔", L"五指捏合 · 默认"/.test(main));
check('按「笔」时按设置分派（SEEWO → FiveFingerPinch，失败退回屏幕笔）',
  /g_state\.pen == pen::SEEWO[\s\S]{0,160}if \(!pen::FiveFingerPinch\(\)\) annotation::Toggle/.test(main));
check('五指捏合是真的注入五点触摸（InitializeTouchInjection + InjectTouchInput）',
  /InitializeTouchInjection\(kPoints, TOUCH_FEEDBACK_NONE\)/.test(penCpp) &&
  /InjectTouchInput\(kPoints, ti\)/.test(penCpp));
check('注入点是「光标那块屏的工作区中心」，不是光标下（否则点到自己）',
  /MonitorFromPoint/.test(penCpp) && /rcWork\.left \+ mi\.rcWork\.right/.test(penCpp));
check('自检只探测、不真捏（怕影响正在用的窗口）',
  /SelfTestPinch[\s\S]{0,700}没有真的捏合/.test(penCpp) &&
  !/SelfTestPinch[\s\S]{0,400}FiveFingerPinch\(\)/.test(penCpp));
check('画笔设置落注册表（Pen）', /L"Pen"/.test(penCpp) && /g_state\.pen = static_cast<int>\(pen::FromRegistry\(\)\)/.test(main));

/* ═══════════════════════ 4. 演示模式 ═══════════════════════ */
console.log('\n── 4. 演示模式导出注册表 ──');
check('目录拼的是 AppData\\jinsuper-desktop\\hwk\\seewo_application_reg',
  /jinsuper-desktop\\\\hwk\\\\seewo_application_reg/.test(seewoCpp));
check('用的是 %APPDATA% 环境变量（不是写死 C:\\Users\\30394）',
  /GetEnv\(L"APPDATA"/.test(seewoCpp) && !/C:\\\\Users\\\\30394/.test(seewoCpp));
check('只读：没有写注册表的 API',
  !/RegSetValueEx|RegCreateKeyEx|RegDeleteKey/.test(seewoCpp) && /KEY_READ/.test(seewoCpp));
check('关键字覆盖 seewo / easinote / 希沃 / 视睿',
  /L"seewo"/.test(seewoCpp) && /L"easinote"/.test(seewoCpp) &&
  /希沃/.test(seewoCpp) && /视睿/.test(seewoCpp));
check('扫了软件键 + Classes + App Paths + 卸载表 + Services',
  /ScanNamed/.test(seewoCpp) && /L"Software\\\\Classes"/.test(seewoCpp) &&
  /App Paths/.test(seewoCpp) && /ScanUninstall/.test(seewoCpp) && /ScanServices/.test(seewoCpp));
check('--demo 在 wWinMain 里调 DumpForDemo()', /a == L"--demo"[\s\S]{0,200}seewo::DumpForDemo\(\)/.test(main));
check('每个键一份可读 txt + index.txt', /index\.txt/.test(seewoCpp) && /WriteUtf8File/.test(seewoCpp));
check('值是按名字用 RegQueryValueEx 取的（两次枚举会把值丢光，踩过）',
  /RegEnumValueW\([\s\S]{0,420}RegQueryValueExW\(key, name/.test(seewoCpp));

/* ═══════════════════════ 5. build.cmd ═══════════════════════ */
console.log('\n── 5. build.cmd ──');
const cmdBytes = fs.readFileSync(path.join(DOCK, 'build.cmd'));
check('是纯 ASCII（有中文就会在某些代码页下被当命令）',
  cmdBytes.every((b) => b < 0x80));
check('每一行都是 CRLF（LF 会让 cmd 按字节错位读行）',
  cmdBytes.includes(0x0d) && cmdBytes.toString('latin1').split('\r\n').length > 10 &&
  !/[^\r]\n/.test(cmdBytes.toString('latin1')));
check('新源文件在编译行里（pen.cpp / seewo.cpp）',
  /src\\smart_dock\.cpp[\s\S]{0,200}src\\pen\.cpp[\s\S]{0,80}src\\seewo\.cpp/.test(buildCmd));
check('还是静态链接三件套（不依赖运行时 DLL）',
  /-static -static-libgcc -static-libstdc\+\+/.test(buildCmd));

/* ═══════════════════════ 6. 文档 ═══════════════════════ */
console.log('\n── 6. 文档 ──');
const readme = read('README.md');
const project = fs.readFileSync(path.join(PROJECT, 'project.md'), 'utf8');
check('README 写的是 2.0.0', /悬浮窗 2\.0\.0/.test(readme));
check('README 有「四种形态」表', /四种形态（设置里四选一/.test(readme));
check('README 写了画笔三模式与默认五指捏合', /五指捏合 · 默认/.test(readme) && /InjectTouchInput/.test(readme));
check('README 写了 --demo 与导出目录', /--demo/.test(readme) && /seewo_application_reg/.test(readme));
check('README 不再把「没有托盘图标」当现状', !/没有托盘图标/.test(readme));
check('project.md 记了这一轮（§23）', /## 23\. 这一轮：悬浮窗 2\.0/.test(project));
check('版本号在界面上也换了（设置页脚）', /v2\.0\.0 · JinSuper/.test(main));
check('产物目录有编好的 exe（dock/out）', exists(path.join('out', 'smart_dock.exe')));

console.log('\n合计 ' + (pass + fail) + ' 项：通过 ' + pass + '，失败 ' + fail);
process.exit(fail ? 1 : 0);

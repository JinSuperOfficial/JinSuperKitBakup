# AGENTS.md · JinSuper 站点

给在这个仓库里干活的 AI / 人的项目级约定。改代码前先看这里，再查 `project.md`（交接文档）与
`build/README.md`（构建系统）。

- 站点本体 `jinsuper.rth1.xyz/`（整目录上传）；`build/` 是构建与部署工具，不发布
- 纯静态：**禁 base64、禁任何 CDN、禁外部字体**；图标一律 inline SVG 或本地文件
- 正文对比度 ≥ 4.5:1（WCAG AA）；悬停位移 ≤ 4px；入场动画 ≤ 700ms；尊重 `prefers-reduced-motion`
- 颜色一律走 CSS token（`--accent` / `--tx-*` / `--sf-*` / `--bd-*` …），规则里不写死 `#RRGGBB` / `rgba(数字…)`
- **同一件事只留一份实现**（清单运行时、页脚、主题、文章外壳、跨网同步、作业导入…）：加功能先找现成的那份，
  页面里别再写自己的解析 / 猜图标 / 路径编码

## 发布到哪

`部署.cmd full -y`（WSL / 类 Unix：`node build/deploy-cli.mjs full -y`）→ 热铁盒 3 个站 + GitHub Pages：

- `rth-sites.json`：`jinsuper`、`jinsuper.cn`（自有域名）、`homework.jinsuper.cn`
- `homework.jinsuper.cn` 是**独立第 4 个站**，只部署 `dist-homework/`（外壳页 iframe 主站作业页）；
  源头 `build/template/hwk-domain.html`，组装 `build/lib/site-shell.mjs`，那条配置带 `outdir` + `shell: true`

## 作业页（`/class/homework.html`）

- 三件只影响这一页的开关：`data-hw-skin`（纸感 / DeepSeek 极简）、`data-hw-layout`（单栏 / 双栏）、
  截图（Canvas 2D 现画，**不是** `foreignObject` —— Chromium 会污染 canvas）；偏好存
  `localStorage['hw.skin'|'hw.layout']`，别和整站主题混
- 顶栏是 `class/homework-ui.css` + `class/homework-ui.js` 的渐进增强：解析早期给 `<html>` 加 `.hw-ui`，
  脚本没加载就退回原工具栏；页面原本那排按钮由脚本搬进「⋯」菜单，**别在 HTML 里再复制一份**
- 留言板走 `class/data/msg-api.php`（PHP 云函数 + KV，键 `m-<date>-<时间戳>-<随机>`）。GitHub Pages 把
  `.php` 当**源码**返回、桌面 / 安卓离线副本一律 404，页面**自动降级成「本机留言」**
  （`localStorage['hw.msg.local.<日期>']`）—— 这是设计，别改成「拿不到就报错」。
  名单唯一来源 `class/data/roster.json`（51 人，留言板与 `/class/random.html` 共用）；删留言只有「金旭 + 口令」，服务端也校验
- **「金旭的号」**（登录 + 跨设备同步）：`lib/account.js` + `lib/account.css`，头像挂在作业页 `.head-top` /
  811 标题栏 / 报表与抽选的 `.back` 前，找不到就贴视口左上角；接口 `class/data/account-api.php`（KV `hw_acc`）。
  **token 只在服务端校验，前端文件（含注释）一个字都不许出现**（`build/test-account.mjs` 盯这条）；
  同步只有作业打勾（按天收 `{id:[hash]}`，只增不减）+ `hw.skin` / `hw.layout`，别扩成「什么 localStorage 都同步」
- 811 专区还有 `/class/report.html`（各科作业数 / 每周分布，口径见 `project.md` §4.11）与 `/class/random.html`
  （大屏抽选；舞台在 `class/random-stage.css/js`，单文件版由 `dock/gen-html.mjs` 内联同一份；
  签筒是手画 inline SVG）；卡片进 `class/tools.json`，图标进 `lib/manifest.js` 的 `ICONS`

## 站点结构

- **清单只有一个来源**：工具清单 `Skills/skills.json` + `class/tools.json`；站点目录 / 博客身份 `site.json`；
  文章清单 `sk.json`；唯一运行时 `lib/manifest.js`。**加工具不改 HTML**
- 生成物不许手改：`sitemap.xml`、`docs/info/site-index.js`、`p/index.html`、`p/post/`、`p/feed.xml`、
  `class/data/hwk/index.json`、`class/data/index-produce.json`（`node build/gen-hwk-index.mjs` 重建）
- 改完清单跑 `node build/verify-manifests.mjs && node build/test-manifest.mjs`；字段表见 `MANIFEST.md`
- **站点页脚只有一份**：`build/template/footer.html`（`@footer:start` / `@footer:end` 之间）+ `lib/footer.css`；
  `node build/gen-footer.mjs` 写进各页（幂等），`prep-deploy` 自动先跑，`p/index.html` / `p/docs.html` 由 `build.mjs` 注入。
  **页面里那段是生成物，别手改**；装机清单 `build/footer-pages.json` 必须登记每个页面（漏了 `npm run check` 会红）；
  `class/function.html`、`Skills/tools/htmlview.html`、`class/pick.html` 有意不装，理由在清单里
- `/docs/terms.html` 用户协议：DeepSeek 蓝极简 + 820 列 + 右侧条款轨（按 `<section data-clause>` 生成）+ 阅读进度；
  加一节 = 加一个 `<section>`；页脚版权行链到它，`site.json` 的 `extraUrls` 要登记（否则不进 sitemap）
- 下载页 `/download.html` 与网页版 `/class/pick.html`（生成物，源头 `dock/gen-html.mjs`）也要进 `extraUrls`
- 文章：元数据靠正文顶部 frontmatter，解析只有 `build/lib/markdown.cjs` 的 `parseFrontmatter`；作者默认 `JinSuper`；
  构建时生成 `/p/post/…` 独立网址（搜索引擎只认这个）。归档稿 `/p/archive/**.html` **不隐藏**，时间线里也列并带「归档」标签；
  **外壳只有一份**（`build/lib/chrome.mjs` + `template/post-chrome.css` + `template/post-script.js`），改外壳后老归档产物要在
  控制台点「重刷外壳」（正文不动）；目录层级先归一成相对级别（最浅 = `lv-1`）再缩进，没有小节就退「文章标题 → `#post`」兜底；
  改元数据行为要同步 `build/test-render.mjs` 与 `MANIFEST.md` §7
- 三张列表页的主题只有 `lib/theme.js`（写 `data-appearance` / `data-accent`，右上角按钮也是它注入），默认跟随系统

## UI 圆角

按 `theme-plus` 技能（**DSH 全局技能，不在这个仓库里**）：`F:\@AI\skills\theme-plus\references\circle_angle.md`

- 默认 `rounded-md` / `rounded-lg`；窗口 / 主面板 / 弹窗最多 `rounded-xl`（12px）；禁 `rounded-2xl` / `rounded-3xl`
- 按钮 / 输入框 / 选择器 6–8px；卡片 / 菜单 / 浮层 8–10px；窗口 / 弹窗 10–12px；标签 / 徽章 4–6px
- 按钮、输入框、卡片**不许** `rounded-full`；只有头像、开关、状态点可胶囊（`--radius-pill`）
- 圆角不超过元素高度的 25%–30%；嵌套同心 `inner = max(0, outer - padding)`；用 `--radius-*` 变量统一管理
- 支持时渐进增强 `corner-shape: squircle`（包在 `@supports` 里）

别机械全局替换 `border-radius`；改完按技能里的审查清单自查。

## 响应式

断点：桌面 ≥1024（不动）/ 平板 768–1023 / 手机 ≤767 / 窄屏 ≤400，一律 `max-width` 覆盖。

- **桌面视觉与交互逐像素不变**，新规则只写进媒体查询；颜色走 token
- 触摸目标 ≥ 48px；底部固定元素留 `env(safe-area-inset-bottom)`
- `build/test-responsive.mjs` 只是静态断言（viewport / 断点 / 安全区 / 触摸目标 / `100vw` / 写死颜色 / 站外地址），
  真实布局要人眼在几个视口下对照截图

## 桌面版 `desktop/`（不发布）

Electron 应用：默认开云端主站，连不上依次退热铁盒 / GitHub Pages / 内置离线副本，顶部一条所有页面共用的 topbar。

- 窗口是两三层 `WebContentsView`，**网页源码一行都不改** —— 不许往站点页面注入 DOM / 样式钩子；
  topbar / 设置 / 错误页全在 `desktop/src/ui/`
- 来源表与回落链只有 `desktop/src/origins.js`（`cd desktop && node --test`）
- 离线副本走本地 `http://127.0.0.1`，**不是 `file://`**（清单是 `fetch` 出来的，会被 CORS 拦）
- 界面固定暗色（`nativeTheme.themeSource='dark'`，只告诉 Chromium「系统是暗的」，不往页面注样式）；
  `npm run smoke` 默认**不开窗**，要看图用 `npm run smoke:show`
- 本地服务对 `.php` 一律回 404（阅读器先试 `p/raw.php`，404 后才按设计回落取 `.md`）
- 两种模式 = 同一个 exe + 一个参数（`desktop/src/modes.js`）：`班级百宝箱` 与 `作业编辑器`（`--app=homework`）；
  快捷方式由 `desktop/build/installer.nsh`（NSIS，UTF-8 **带 BOM**）建，安装包 `JinSuper-811-Setup-<版本>.exe`
- 编辑器「应用」**只写本机**（`siteRoot()/class/data/hwk` + 重建两项清单，复用 `build/lib/hwk-index.mjs`），**不联网**；
  上云是旁边那个「同步到云端」，两条路别混
- 安装包**不带听力 mp3**（`!class/data/english/**`），音频是 `desktop/build/audio-pack.nsi` 扩展包，
  装进 `<安装目录>\resources\site\class\data\english`；重打包会覆盖 `resources\site`，音频包要重装
- 用法 / 打包 / 快捷键见 `desktop/README.md`，要点见 `project.md` §4.8

## 跨网同步 `sync/`

学校那台只能上 Gitee：家里发布完要同步过去，学校录的作业也要回来。与发布、备份都无关，实现只有 `sync/lib/*.mjs`。

- 入口：`部署.cmd sync check|push|pull|apply|home`（`build/sync-cli.mjs`）、控制台网页「跨网同步」+ `控制台.cmd sync …`、
  桌面版设置「云端同步」+ 编辑器「同步到云端」（`desktop/src/sync.js`）
- **加功能三处一起动**（CLI / 控制台 / 桌面版），四个入口脚本（`部署.cmd`、`部署.sh`、`控制台.cmd`、`控制台.sh`）的用法列表一起改
- 令牌从 `.env`（`JINS_GITEE_TOKEN`）来；桌面版打包时注进 `resources/sync-config.json`（**不许入库**）
- 家里的 `sync push` 走 git，学校的「同步到云端」走 Gitee OpenAPI —— **两条路不是同一份代码**，「家里通」证明不了「学校通」；
  写路径的 `sync/lib/gitee.mjs`（`put/del/list`）只被 `build/test-sync.mjs` 的假 fetch 用例覆盖，别删
- 细节、配额、排障见 `sync/README.md`

## 移动端 `android/`（不发布）

一个 APK + **两枚**桌面图标；用法 / 打包 / 排障见 `android/README.md`，要点见 `project.md` §4.9。

- 底栏四项 `作业 / 班级 / 百宝箱 / 我的`（前三项各一个 WebView，切走不销毁）；路径映射**用户指定**，写在 `ui/Shell.kt` 的 `Tab.path`
- 桌面图标 `811 班级百宝箱`（→ 百宝箱）与 `811 看作业`（→ 作业）；**「录作业」没有图标**，入口在「我的」里过密码门；
  加图标先问用户。落哪一项不读 intent extra —— 每个 alias 用 `<meta-data name="jsd.mode">`，`MainActivity` 用 `componentName` 反查
- 本地账号只收姓名 + 性别（`AccountStore`，纯本机、不上传）；性别决定主题（男蓝女粉，没填回落蓝）；首启弹窗**必须能跳过**
- 离线缓存靠 WebView 自己的 HTTP 缓存（有网 `LOAD_DEFAULT`，断网 `LOAD_CACHE_ELSE_NETWORK`，见 `Connectivity.kt`）；
  **别在 `shouldInterceptRequest` 里接管整站**（等于重搬 Chromium 网络栈，漏一条就坏）；站点 HTML 是 `max-age=1`，所以两种模式必须切
- 本地内容走固定虚拟域 `https://appassets.androidplatform.net/`（子资源由 `shouldInterceptRequest` 接管），
  **不用 `file://`、不用随机端口** —— 端口一变 origin 就变，同学勾过的作业全丢
- `.php` 一律 404；**Range 要支持**（206 + `Content-Range`）；作业数据落 `filesDir/hwk/`，
  令牌打包时明文注入 `assets/sync-config.json`（**不入库**）
- 离线副本与编辑器界面是**生成物**，由 `android/tools/sync-site-assets.mjs` 同步，不入库
- **`.gradle.kts` 顶上只能用 `//` 行注释**（块注释会让整个脚本编译成空脚本，不报错、plugin 全不生效）；
  Kotlin 注释里别写「斜杠+星号」，XML 注释里别写连续两个减号

## `dock/`（仓库里唯一的 C++ 源码，产物不进站点）

`smart_dock.exe`（悬浮窗 2.0：概述卡 / 侧栏 / 顶栏 / 左上角小球四种形态，都能拖边缘改大小；环形进度 + 课间倒计时；
当前课 / 下节课 / 时间 + 抽·业·笔·设；画笔三模式；排队药丸；托盘右键四形态 + 退出；
`--demo` 把希沃相关注册表导到 `AppData\jinsuper-desktop\hwk\seewo_application_reg`）、`random_pick.exe`、`随机抽选.html`。

- 编译走 `dock/build.cmd`（MinGW-w64，`-static` 全套 ⇒ 不依赖运行时 DLL）；**那个 .cmd 必须 CRLF + 纯 ASCII**
- 「随机抽选 / 作业」**先找本地**（`JinSuper.exe --page=/class/xxx.html`），找不到才退本地 html，最后才是网址 —— 学校那台连不上站点
- **概述页和设置页都不能关**：设置里只有「最小化到托盘」，真退出在托盘右键；右键 / ESC 在概述页什么都不做
- 「笔」三模式（默认五指捏合）：五指捏合 = `pen.cpp` 用 `InjectTouchInput` 注入一次真五点触摸（希沃认这个手势）；
  屏幕笔 = `annotation.cpp` 全屏批注层；关闭 = 不做事。希沃白板自己的批注没有命令行入口，唤不起来
- 课程表 / 名单由 `node dock/gen-data.mjs` 生成 `dock/src/data_gen.h`（`L"\uXXXX"` 转义），
  改 `classtable.html` 或 `roster.json` 要重跑 + 重编

## 升级清单（`cad.html`）

用户说「加个功能 / 想升级 / 提点建议」时**先给清单、别直接写代码**。清单唯一出处是仓库根 `cad.html`（**不进站点**）。

- 表在 `GROUPS` / `ITEMS` 两个数组里（`id / title / body / cost / deps / where`）；勾选与备注存 `localStorage['cad-plan-v1']`
- 用户点「生成 JSON」贴回的形状（**字段名别改**）：

```json
{ "清单": "site-upgrade", "版本": 1, "生成时间": "…", "已选": 3, "总数": 16,
  "功能": [{ "id": "guard", "title": "…", "成本": "小", "备注": "…" }], "整体备注": "…" }
```

- `功能[].id` 对号入座；`备注` 是**硬要求**，与默认设计冲突时以备注为准（例：删留言 = 选「金旭」+ 口令，不做加固）
- `整体备注` 里表上没有的新条目照做，并**回填 `cad.html` 的 `ITEMS`**；新工具还要进 `tools.json` + `ICONS`
- 没勾的**不做**；成本「大」的开工前先说清要他配合什么（配额 / 内容治理 / 口令）

## 测试（`build/test-*.mjs` / `console/test/` / `desktop/test/` / `android/app/src/test/`）

- **新增测试要登记**：`npm run check` 与 `check:desktop` 是**逐个文件列出来**跑的（`node --test 目录` 在这台机器上
  MODULE_NOT_FOUND）。只加文件不改 `package.json` = 测试永远不跑，而且看不出来
- 现有契约：`test-responsive`（响应式静态断言）、`test-footer`（页脚模板 / 装机清单全覆盖 / 逐字一致 / 幂等）、
  `test-dock`（悬浮窗四形态 / 改大小 / 画笔 / `build.cmd`）、`test-class-pages`（名单 / `msg-api.php` / 报表 / 抽选 / 图标 / sitemap）、
  `test-deploy-sites`（站点清单 / `--outdir`）、`desktop/test/hwk-apply.test.cjs`（「应用」只覆盖不删除 / 清单重建 / 幂等）、
  `test-android`（跨端契约：来源表 / 保留字 / tar 样本 / 令牌 / 副本体积）、
  `android/app/src/test/`（JVM 单测；`ShellTabTest` 钉住底栏与图标映射 —— 跨三处文件，改一处忘一处只会静静去错页面）
- 测试里 `fs.mkdtempSync` 建的临时目录**要挂到 `process.on('exit')` 删掉**（跑一次 `check` 能建几十个）
- 断言别钉在「站点里最新那天 / 最新那份」上；要固定就固定 fixture 或明确写死某一天（见 `build/test-homework.mjs`）

## 应用 / 发布作业文件（`hwk*.zip` → 站点 + 桌面版 → 上线）

用户说「把 `hwk.zip` / 作业包**应用**了」「发布作业」「上传作业」时，**五步走完，顺序不能换**，不要临时拼一套。
两份唯一实现：比对用 `build/lib/hwk-source.mjs` 的 `planImport()`（`build/hwk-sync.mjs` 与控制台共用）；
写盘 + 备份 + 清单用 `console/lib/hwk.mjs` 的 `saveHomework()`（顺手重建 `hwk/index.json` 与 `index-produce.json`）。

1. **先预检，一个字节都不写**：`node build/hwk-sync.mjs --from <临时目录> --plan`，逐天给 `add / update / same / stale / bad`。
   `same` 不动；**`stale`（来源比站点旧）默认跳过**（站点那份可能后补过），别为「都应用上」去 `--force`；出现 `bad` 就停，先修来源。
2. **解压**到临时目录。只认**顶层** `hwk-*.json`；`.state.json`、`backups/` 是编辑器自己的记账与历史版本，不搬。
3. **落到两处**，都要做：
   - 站点 `jinsuper.rth1.xyz/class/data/hwk/`：`node build/hwk-sync.mjs --from <临时目录> --no-deploy --no-shot`
   - 桌面版本机库：顶层 `hwk-*.json` 复制进 `<userData>/hwk/`（Windows `%APPDATA%\jinsuper-desktop\hwk\`，
     Linux / WSL `~/.config/jinsuper-desktop/hwk/`）；编辑器按目录扫天，不用动 `.state.json`
4. **发布**：`部署.cmd full -y`（热铁盒 3 个站 + GitHub Pages，缺一不算成功）；只补数据没动渲染器可加 `--no-build`。
   热铁盒 402 / 欠费会让 `full` 就地中止，那就补 `部署.cmd gh -y`，并如实说明「只有 GitHub Pages 生效」。
5. **清临时目录**，然后**只**回一句：全部成功 `作业已成功应用！`（用户用别的语言就用那种语言）；
   有失败就给**错误码 + 原因**（哪一步、哪个站、原始报错一行），不要夹带成功口吻。

`部署.cmd hwksync --from <目录> -y` 是 1 + 站点 + 发布 + 截图的一条龙，但**不写桌面版本机库、不清临时目录、
还会往桌面丢一张截图** —— 上面五步仍要补齐。

## 提交与备份

**只有用户明确要求时**才提交 / 备份 / 打 tag（"提交"、"备份一下"、"推到 bakup"…），一次做完三件事：

```bat
部署.cmd bakup --tag <名称> --tag-message "<说明>"
```

1. 提交到备份仓库 `https://github.com/JinSuperOfficial/JinSuperKitBakup.git`（源码全量）
2. 给这个提交打 tag —— `git push` 默认不推 tag，不打就没有
3. 推上去（分支 + tag 各一次，脚本已处理好）

规矩：

- **提交前先看远端**（`git fetch` 后确认 `origin/main` 有没有本地没有的提交；拿不准先跑 `部署.cmd bakup --check`）。
  **远端有本地没有的内容、或这次推送会覆盖远端已有的改动时，先问用户；没有明确授权，不允许直接覆盖**
  —— force-push、rebase 改写历史、拿本地整目录盖远端，都算覆盖。两边都改过就先把差异报出来让人选，别自己拍板。
- 发布同理：`部署 full` 会拿整站（含 `dist/`）盖热铁盒那 3 个站，**有人在热铁盒网页上直接改过的文件，本地没有就会被盖掉**。
  发布前先用控制台的「与云端比对」看一眼，有远端独有内容就先停下来问。
- tag 名与说明要反映真实改动：小修补用补丁号（`v1.0.1`），成体系的新功能用次版本号（`v1.1.0`），不重名；
  说明写「这次变了什么」，不要只写「备份」。只想要个时间点记号可以用 `部署.cmd bakup --tag`（自动时间戳）。
- **用户不满意就回档**：备份仓库里每个 tag / 提交都是完整快照，`git checkout <tag>`（或 `git switch -c 旧版本 <tag>`），
  别在本地凭记忆手改；想保留现状只试一版，就从旧 tag 新开分支，别在 main 上改历史。
- **备份和发布是两条线**：`bakup` 只碰源码与备份仓库（不动 `dist\`、不传热铁盒、不碰 `JinSuper.github.io`）；
  `full` 也不会顺手备份源码。
- 备份不影响本地仓库以外的东西：`node_modules`、`dist`、`.env`、`.deploy-logs` 按 `.gitignore` 排除；
  自带 `.git` 的子目录会被跳过（要真进备份得先删掉里面的 `.git`）。

细节（排除规则、tag 类型、认证与代理排障）见 `build/README.md` 的「备份源码」一节。

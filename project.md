# 项目交接文档 · JinSuper 站点

> 交接日期：2026-09-27
> 接手人：＿＿＿＿　交接人：＿＿＿＿

---

## 1. 这是什么

个人站点「百宝箱」+ 一份自建的博客／文档站（**JinSuper 奇思妙想**，阅读器在 `/p/docs.html`）。纯静态，没有后端、没有数据库、
没有构建服务，所有内容都是文件。前端不引用任何 CDN、不加载外部字体、不用 base64
（这三条是托管平台的硬规则，见 §8）。

代码在 `F:\@Project\node`，网站本体在 `F:\@Project\node\jinsuper.rth1.xyz`。

**它不是 git 仓库**（项目根没有 `.git`）。唯一受版本管理的是 `dist/` ——
那是给 GitHub Pages 用的发布仓库。源文件本身没有版本控制，改之前建议自己先备份。

---

## 2. 现在跑在哪

| 平台 | 站点 / 仓库 | 域名 | 状态 |
|:--|:--|:--|:--|
| 热铁盒 | 站点 `jinsuper` | https://jinsuper.rth1.xyz | ✅ 正常 |
| 热铁盒 | 站点 `jinsuper.cn` | https://www.jinsuper.cn | ✅ 正常 |
| 热铁盒 | 站点 `jinsuper.cn` | https://jinsuper.cn | ⚠️ **证书错误**，见 §10.2 |
| 热铁盒 | 站点 `homework.jinsuper.cn` | https://homework.jinsuper.cn | ✅ 正常（**外壳站**：只部署一个 `index.html`，iframe 主站作业页，见 §4.7） |
| GitHub Pages | `JinSuperOfficial/JinSuper.github.io` | https://jinsuperofficial.github.io/ | ✅ 正常，未绑自定义域名 |

热铁盒账号里还有第三个站点 `class11`，跟本项目无关，别动。

三个热铁盒域名指向同一台前端（`f.rthe.cn` / `143.198.246.217`），平台按 Host 头
路由到对应站点。**`jinsuper` 和 `jinsuper.cn` 是两个独立的站**，这是本项目最容易踩的坑。

---

## 3. 目录结构

```
F:\@Project\node\
├── 部署.cmd                  ← 双击就能用；发布入口，见 §5
├── 控制台.cmd                ← 双击启动本地发布控制台（见 §4.5），纯 ASCII 启动器
├── package.json              ← npm 脚本（deploy / push / build / check / serve / console）
├── rth-sites.json            ← ★ 要发布到哪几个热铁盒站点 + 各自的域名
├── rth-host.json             ← 热铁盒 CLI 读的默认 site/outdir（只给 watch 用）
├── .env                      ← RTH_API_KEY，见 §11
├── .gitignore / .npmrc       ← 沙箱用：npm 缓存指到工作区内
│
├── console\                  ← ★ 本地发布控制台（写作/管理/归档/素材/设置）。**不进 dist**
│   ├── server.mjs            ← node:http：静态资源 + /api 路由，只监听 127.0.0.1
│   ├── lib\paths.mjs         ← 路径唯一来源（站点根 / p / 归档 / 留底 / 状态文件）
│   ├── lib\store.mjs         ← sk.json 读写（保形）、/p 扫描、归档元数据、原子写
│   ├── lib\render.mjs        ← 预渲染器：复用 build\lib\markdown.cjs，一个字节都不碰 docs-md.js
│   ├── lib\hwk.mjs           ← 作业数据读写：写一天 + 顶目录 + 备份 + 重建两份清单
│   ├── hwk-cli.mjs           ← 作业录入的终端入口（控制台.cmd hwk / 部署.cmd hwk 都是它）
│   ├── lib\api.mjs           ← 接口实现（扫描/读写/发布/归档/重建/回滚/队列/预览）
│   ├── web\                  ← 前端：index.html + console.css + app.js，零依赖
│   ├── test\console.test.mjs ← node:test 23 条，全在临时 fixture 上跑（不碰真站点）
│   └── state.json            ← 控制台设置 + 归档元数据（不进 dist）
│
├── para\                     ← ★ 归档原文留底（站点之外；只有归档过才会出现）
│
├── jinsuper.rth1.xyz\        ← ★ 网站本体（会被完整上传）
│   ├── index.html            「百宝箱」首页
│   ├── 404.html / robots.txt / sitemap.xml
│   ├── favicon.svg           ← 由 make-favicon.mjs 从 logo.svg 生成
│   ├── apple-touch-icon.svg
│   ├── sk.json               ← ★ 文档站清单，加文档改这里
│   ├── site.json             ← ★ 站点级目录：有哪些 collection、sitemap 额外条目、校验忽略名单
│   ├── lib\manifest.js       ← ★ 站点运行时：清单归一 / 排序 / 去重 / 图标注册表（四个卡片页共用）
│   ├── lib\theme.js          ← ★ 三张列表页的明暗 + 主题色（右上角按钮也是它注入的，见 §8）
│   ├── sitemap.xml           ← 生成物（build\gen-site-index.mjs），别手改
│   ├── class\                  ← ★ 八年(11)班专区：index.html 工具箱 + homework.html
│   │                             + classtable.html + english.html（英语听力音频）
│   │                             + tools.json（本区清单）+ data\english\（英语听力）
│   │                             + data\hwk\（作业数据：一天一份，详见 §4.7）
│   │                             + data\hwk-log\（作业页更新日志，详见 §4.7）
│   ├── p\                    ← ★ 博客／文档站（详见 §5.1）
│   │   ├── index.html        ← ★ 博客首页（构建产出：最新 + 标签筛选 + 时间线；旧的写作台已舍弃）
│   │   ├── post\             ← ★ 文章页（构建产出：每篇一个独立网址，给搜索引擎）
│   │   ├── feed.xml           ← ★ 订阅源（构建产出，RSS 2.0）
│   │   ├── blog.md            ← 写作指南：frontmatter 字段与产物说明
│   │   └── archive\          ← ★ 归档预渲染稿（控制台产出，会被一起上传）
│   ├── Skills\               ← 小工具集合（函数显示器、测速、HTML 在线运行…）
│   ├── docs\  web\  old\  public\
│   └── asset\                ← 站点自己的静态资源（604 个，含 logo.svg）
│
├── asset\                    ← 图标库（603 个，会被合并进 dist\asset\，见 §10.3）
│   └── background\           ← 作业页的游戏壁纸（mc\<宽x高>\wallpaper.png + ut.png，见 §4.7）
├── .Skills\                  ← 参考资料（retiehe-web），不发布
│   （theme-plus 已移出仓库，变成 DSH 全局技能：F:\@AI\skills\theme-plus\）
│
├── build\                    ← ★ 构建与部署工具，**不发布**
│   ├── README.md             ← 构建系统详细文档，改渲染器/样式前必读
│   ├── build.mjs             ← 构建入口
│   ├── lib\markdown.cjs      ← 渲染核心（Node 与浏览器共用同一份）
│   ├── lib\bundler.mjs       ← 自写的 CJS 打包器（为什么不用 esbuild 见 §10.6）
│   ├── template\             ← 页面模板（改 docs.html 改这里！）
│   ├── lib\site-index.mjs    ← 生成 sitemap.xml + docs\info\site-index.js
│   ├── lib\site-lib.mjs      ← 在 Node 里载入站点自己的 lib\manifest.js
│   ├── gen-site-index.mjs    ← 扫盘 + 读清单，产出站点索引（--check 只比对）
│   ├── gen-hwk-index.mjs     ← 产出作业清单：hwk\index.json + class\data\index-produce.json
│   ├── lib\hwk-index.mjs     ← 上面那份清单的实现（GitHub Actions 里跑的是它的拷贝）
│   ├── template\github\      ← 给 dist 仓库用的 GitHub Actions 模板（推送前复制进 dist\.github\）
│   ├── verify-manifests.mjs  ← ★ 清单校验：schema、id 唯一、文件存在、生成物新鲜度
│   ├── test-manifest.mjs     ← ★ 卡片页 jsdom 验收 + 与 dist 对照
│   ├── prep-deploy.mjs       ← 组装 dist\
│   ├── deploy.mjs            ← 组装 → 上传所有热铁盒站点 → 检查域名 → 推 GitHub
│   ├── deploy-cli.mjs        ← 部署.cmd 背后的菜单/命令行程序
│   ├── push-github.mjs       ← 只推 GitHub（推的是 dist\ 的网页产物）
│   ├── backup-github.mjs     ← 备份整个项目源码到 JinSuperKitBakup（与发布无关）
│   ├── lib\git-backup.mjs    ← 上面那个用的源码仓库封装（和 lib\git-dist.mjs 分开）
│   └── test-render / verify / test-dom .mjs   ← 另三套测试
│
├── desktop\                  ← ★ 桌面版（Electron），**不发布**：把整站装进一个窗口（见 §4.8）
│   ├── package.json          ← 依赖 / 脚本 / electron-builder 配置（整站离线副本走 extraResources）
│   ├── README.md             ← 用法、回落规则、打包、快捷键、排障
│   ├── src\main.js           ← 主进程：窗口 + topbar / 页面两层 WebContentsView、回落链、快捷键
│   ├── src\origins.js        ← 来源表 + 回落链（纯逻辑，单测直接跑它）
│   ├── src\local-server.js   ← 离线副本的本地静态服务（127.0.0.1 随机端口，支持 Range）
│   ├── src\ui\               ← 统一 topbar / 设置面板 / 错误页（自带界面，和站点 CSS 无关）
│   ├── build\make-icon.mjs   ← 从站点 favicon 生成 build\icon.ico
│   ├── test\                 ← node:test 16 条
│   └── release\              ← 打包产物（不进版本库）
│
└── dist\                     ← 组装产物 + GitHub Pages 仓库（.git 在这一层）
```

> 项目根也有一个 `.git`：那是**源码备份仓库**（`部署.cmd bakup` 推的），
> 和 `dist\.git`（GitHub Pages 发布仓库）不是同一个，别弄混。详见 §5.2。

---

## 4. 三件日常事

### 4.1 加一篇文章

1. 把 `.md` 放进 `jinsuper.rth1.xyz\p\`（可以带子目录）
2. 正文顶上写一段 frontmatter（标题 / 日期 / 标签 / 摘要），字段表见 `MANIFEST.md` §7.1
3. 在 `jinsuper.rth1.xyz\sk.json` 里加一行：

```json
{
  "分组名": {
    "文档标题": "文件名.md"
  }
}
```

4. 刷新阅读器就能看到（清单是运行时读的，**不需要重新构建**）
5. 要让搜索引擎也看到这篇的独立网址（`/p/post/…`），跑一次构建：`部署.cmd build`
6. 发到线上：双击 `部署.cmd` → 选 1

### 4.2 改站点页面 / 样式

- 改**文档站**的模板和样式要动 `build\template\`，**不是** `p\docs.html`
  （后者是构建产物，下次构建会被覆盖）
- 改完必须重新构建：`部署.cmd build`（或菜单选 2）

### 4.3 加一个工具（只改 json，不碰 HTML）

1. 页面放进站点目录，例如 `jinsuper.rth1.xyz\class\newtool.html`
2. 在对应清单的 `items` 里加一条 —— 工具站是 `Skills\skills.json`，811 是 `class\tools.json`：

```json
{
  "id": "newtool",
  "title": "新工具",
  "desc": "一句话介绍。",
  "href": "/class/newtool.html",
  "icon": "wrench",
  "order": 30
}
```

3. 刷新页面（清单是运行时 fetch 的，**不用重新构建**）。
   首页 / 工具站 / 811 中枢三处同时出现；`hidden: true` 下线，`order` 调顺序。
   字段与图标规则见项目根的 **`MANIFEST.md`**；图标名不够用时在 `lib\manifest.js` 的 `ICONS` 里加一个。

改完清单跑一次：`node build\verify-manifests.mjs && node build\test-manifest.mjs`
（这两个也挂在 `部署.cmd check` 与 `full` 的快速自检里，清单写错会拦住发布。）

> `sitemap.xml`、`docs\info\site-index.js` 是 `build\gen-site-index.mjs` 扫盘生成的，别手改；
> `部署.cmd build` 会顺带重新生成，`verify-manifests.mjs` 会发现过期。

### 4.4 发布

```
双击 部署.cmd          → 进 TUI（分步向导 + 底部状态栏），选一件事、逐条开关步骤、跑
部署.cmd full -y       → 一条龙（纯文本输出）：构建 → 自检 → 组装 → 热铁盒 → GitHub
部署.cmd rth           → 只发热铁盒
部署.cmd gh            → 只推 GitHub
部署.cmd diff          → 看会提交什么（不推）
部署.cmd bakup         → 备份整个项目源码（独立功能，见 §5.2）
部署.cmd --plain       → 不进 TUI，用原来的纯文本菜单
部署.cmd --tui rth     → 直接进「传热铁盒」那条计划的确认页
部署.cmd status        → 看当前状态
部署.cmd --help        → 全部命令
```

- **TUI 用 ink（React）写**，形态是「菜单 → 计划确认（可逐条开关步骤）→ 执行（步骤 + 实时日志 + 状态栏）→ 结果」。
  依赖装在 `build/node_modules`（`cd build && npm install`）：**没装也不影响部署** —— 会自动回落到原来的纯文本菜单。
- 每一次运行都会在项目根 `.deploy-logs/` 留一份完整日志（界面里只显示尾部，路径在界面上给了）。
- TUI 跑子进程时**只抓输出重绘，不把终端交给它**；管道不可用的环境会自动退到「日志文件当子进程 stdout」。
- 命令行传了子命令（`full` / `rth` / `check` …）时一律走纯文本模式：脚本调用、日志重定向、退出码都和以前一样。

发布前想跳过自检加 `--no-check`；只改了几篇 `.md` 想跳过构建加 `--no-build`。

**部署这层唯一的定义在 `build/lib/pipeline.mjs`**：哪些脚本、什么顺序、什么参数只写一份，
三个前端都从它取 —— `deploy-cli.mjs`（命令行）、`build/tui/`（TUI）、`build/run-pipeline.mjs`
（子进程 + JSON Lines，给发布控制台用）。加一步只改那一张表。

### 4.5 用发布控制台（写作 / 管理 / 归档）

双击项目根的 **`控制台.cmd`**（或 `npm run console`）→ 起在 `http://127.0.0.1:8791/` 并自动开浏览器。
它**只监听本机**，是本地工具：`console\` 不参与构建、`prep-deploy.mjs` 的忽略名单里有它，绝不会被上传。

主要面板：

| 面板 | 干什么 |
|:--|:--|
| 写作 | 左编辑右预览（预览走服务端渲染核心，和阅读器同一套语法）；`Cmd/Ctrl+S` 保存、`+B/+I/+K/+E` 加粗/斜体/链接/公式，`Tab` 缩进；草稿自动存 localStorage |
| 管理文章 | 扫 `/p` 下**全部**文件（含没登记的临时稿），状态分「草稿 / 已发布 / 已归档 / 未发布」；搜索、排序、分组折叠、多选批量（归档选中 / 取消归档 / 删除 / 移动分组 / 重命名） |
| 文档清单 | 直接编辑 `sk.json`：**表格**（改标题/路径、换组、排序、加分组）+ **源码**（原始 JSON，实时校验再保存，坏文件先备份）双模式；「扫描清单」列出问题（文件不存在、重复登记、空分组、写法混用、归档标题缺后缀…）并**一键修复**，还能把 `/p` 下没登记的文件勾选登记 |
| 归档与预渲染 | 左右两列，只处理勾选的：归档把 Markdown 编译成静态 HTML 放进 `/p/archive/` 并在 sk.json 登记；支持重新构建选中、**重刷外壳**（正文不动，按当前模板重写 head / 顶栏 / 目录 / 页脚，原文没留底也能刷）、回滚上一版、取消归档 |
| 素材库 | `/p` 下的图片 / PDF / 音视频，灯箱、试听（直接读静态文件，没有专门接口）、复制路径、删除 |
| 作业数据 | 写一天作业（表单 / JSON 源码两档）：落成 `class/data/hwk/hwk-<id>.json`、顶到 `index.json` 最前、重建 `class/data/index-produce.json`；同一天重复写先备份旧版本，旧的大文件里没进历史的那份会自动补进去。详见 §4.7 |

### 写作面板的预览：和文档站长一样，还多画几张图

预览的 HTML 一直是**服务端渲染核心**（`build/lib/markdown.cjs`）出的，和阅读器同一套语法；
以前缺的是**样式**和**图表**，现在补齐了（**只影响控制台，站点产物一个字节都不变**）：

- **样式**：`console/web/index.html` 直接把站点那两份引进来 —— `/p/docs-md.css`
  （公式 / 高亮 / 告示 / 提示框 / 选项卡 / 代码组 / 剧透 / 目录 / 脚注 / 任务列表…）
  和 `/p/docs-card.js`（卡片 `<card>` + `DocsCard.enhance()` 兜底）。
  控制台服务的静态根本来就兜到站点根（`server.mjs` 的 `STATIC_ROOTS`），所以直接能取到。
  预览里的基础排版（标题 / 段落 / 表格）在 `console.css` 里，**一律用 `.md` 这一档权重**——
  写成 `#preview p` 会多一个 id，把 `p/docs-md.css` 里 `.md a.card`、`.md .md-ext-note`
  这类扩展样式全压掉（卡片会变链接色、提示块间距会跑），这一点别改回去。
- **图表**（站点里是「已下线」，预览里真画）：
  - ```echarts —— Node 端 **ECharts SSR**，直接出**内联 SVG**（离线、无需前端脚本，
    所以归档产物也能烘进去，自包含）；
  - ```mermaid —— 服务端只留 `.mermaid.md-mermaid` 占位，浏览器加载控制台本地提供的
    `build/node_modules/mermaid/dist/mermaid.min.js`（路由 `/vendor/mermaid.min.js`）现画；
  - ```plantuml / flow / dot 之类要外部渲染服务，离线不接，预览里**明说画不出来**。
- **能力状态**：预览右上角一条小字（`✓ ECharts 图表 · ✓ Mermaid 图表 …`，悬停看细节）；
  这篇用了画不出来的语法，就在预览上方出一条提示条 —— 不安静退化。
- **归档自包含**：`renderArticleHtml` 走 **bake 实例**，只烘「能变成静态标记」的（ECharts）；
  mermaid 这类要浏览器运行时的退回代码块，并随 `/api/archive`、`/api/archive/rebuild`
  的 `warnings` 回给界面提示。**归档 HTML 不引用任何外部插件脚本。**

实现分三层，改之前先看这三处：

| 文件 | 管什么 |
|:--|:--|
| `build/lib/markdown.cjs` | `createRenderer({ setup })`：可选外挂装配钩子（站点构建不传，行为不变）；`renderWith(md, src)` 渲染前重置标题计数 |
| `console/lib/md-extras.mjs` | 外挂本体：能力探测（装了/没装、能不能烘）、ECharts SSR、mermaid 占位、围栏接管、`scanUnsupported()` |
| `console/lib/render.mjs` | 两个懒建实例：`preview`（增强全开）与 `bake`（只烘静态内容）；`renderFragment(md, { mode })` |
| `console/md-plugins.json` | **外部 markdown-it 插件清单**：`package` / `export` / `umd` / `options`。装在 `build/` 里，改完刷新页面即可；装不上会在状态里标 ✗ 并给原因（`@mdit/*` 是 ESM 包，这里会用它的 UMD 兜底加载，见 `md-extras.mjs` 的 `loadUmd`） |

验收：`node --test console/test/md-extras.test.mjs`（图表 / 提示 / 归档自包含 / 坏配置不炸）。

除了这五个，控制台还多了五个面板（`控制台.cmd` / `控制台.sh` 里点左侧导航）：

| 面板 | 干什么 |
|:--|:--|
| 预览 | **一键列出站点所有页面**：按「清单优先、目录兜底」建一棵可折叠的树（site.json 的 collections → 工具站 / 811 专区，sk.json → 文档站，其余 `.html` 归到「目录扫描」），搜索 / 按类型筛选 / 隐藏忽略项；点页面就在浏览器新标签里打开。顶部 **Server On** 起一个只服务站点根的预览服务（默认 `127.0.0.1:8790`），关掉点 Server Off |
| 发布与部署 | 一键「部署并推送」（构建 → 自检 → 组装 → 热铁盒 → GitHub），**步骤 + 实时日志 + 中止**；也可以只跑其中一步；「发布队列 + 部署」把队列入队、查清单、部署串成一条链 |
| 同步与合并 | 三方比对：**本地源树 / `dist`（上次部署）/ 线上**，来源可选 **GitHub**（完整清单）或**热铁盒**（逐个探测）；逐项「取回云端」（覆盖前自动备份到 `console/backups/`）、批量取回；「部署前预检」列出会覆盖什么、可能删掉云端什么、清单问题与域名/证书状态 |
| 检查 | 死链与资源检查：用真渲染器解析 `/p` 下的 Markdown（链接/图片/`<card>` 目标）、归档产物里的 href/src，报出文件与行号 |
| 本地 / 线上 | 同一篇左边本机预览、右边线上实况，一眼看出「改了还没部署」 |

预览面板的三条约定：

- **页面树只读**（`console/lib/pages.mjs`）：不写清单、不改文件；缺 site.json 或缺某个 collection
  只是少一块，其余照常列。登记过的 `.md` 走阅读器 deep-link（`/p/docs.html#<清单里的 path>`），
  路径一律站点绝对路径（`/p/docs.html`）。
- **别拿控制台自己的 8791 当预览**：那个端口上 `/index.html` 是控制台自己的页面，会把站点首页顶掉。
  预览是**另一个端口、只服务 `jinsuper.rth1.xyz/`**，路径和线上一致；`/p/raw.php?f=…` 照
  `build/.serve.mjs` 的语义模拟（线上是云函数），文档站在预览里也能拿到 Markdown 原文。
  **唯一的例外是 `/asset/…`**：线上那份是「站点 `asset\` ← 项目根 `asset\` 覆盖」组装出来的
  （`prep-deploy` 的 mirrorInto，游戏壁纸只在项目根），所以预览也按同样顺序找一遍
  （见 §4.7「游戏壁纸」）——不然作业页的「游戏-MC / 游戏-UT」在本地永远是空白。
- **默认行为在「设置 → 预览」**：端口、进面板自动开服务、开服务后打开首页、
  点页面的默认行为（没开就先开再打开 / 只打开 / 只复制路径）、页面清单来源（自动 / 清单 / 目录）。

预览服务也可以不开界面单独起（headless，只服务站点根）：

```
./控制台.sh server             # 默认端口（设置里的 previewPort，8790）
./控制台.sh server --port 8793 # 换端口
./控制台.sh server --no-open   # 不开浏览器
```

这四件事（发布与部署 / 同步与合并 / 检查 / 本地↔线上）的分工与边界：

- 部署作业是**子进程** `node build/run-pipeline.mjs --steps=… --json`，用 JSON Lines 报进度；
  控制台只做「解析 + 落日志文件（`console/logs/<id>.log`）+ 按字节偏移增量读」。同时只允许一个作业。
- 控制台**只能**跑服务端白名单里的管线（`full/build/quickCheck/check/prep/rth/gh/diff`）与固定开关，
  前端传不了任意命令。
- 热铁盒**没有列目录/下载接口**（官方文档只有 `init`/`deploy`/`watch`），所以「云端全集」是推导出来的：
  本地全集 + 线上 `sk.json`/`sitemap.xml`/`docs/info/site-index.js` 引用到的路径 + `dist` 历史上删过的路径。
  枚举不到的「没登记又没人引用的孤儿文件」查不出来 —— 界面上如实写了这条限制。
- `console/` 仍然不进 `dist`（`prep-deploy.mjs` 的忽略名单里有它），备份与日志都写在 `console/` 下。
| 设置 | 控制台主题、编辑器字号、自动保存间隔、归档输出路径、原文留底路径、sk.json 路径、危险操作二次确认 |

**拖拽入队**：任意面板把文件拖进窗口 → 进「待发布队列」，可改目标路径 / 标题 / 分组 / 是否同时归档。
默认**不归档**，直接写进 `/p`（临时文件就能马上用）；勾了「同时归档」才会预渲染。重名可选覆盖 / 自动改名 / 跳过。

关于归档的四条约定：

1. **归档是可选的，不是发布前提**。没归档的 `.md` 留在 `/p`，由阅读器运行时渲染。
2. **原文会离开 `/p`**：移到项目根 `para\<原相对路径>` 留底（站点之外，不会被上传）。
   产物写 `/p/archive\<同结构>.html`，sk.json 里登记成 `p/archive/...`（名字自动加「（归档）」后缀）。
3. **产物是成品**：阅读器读到 `/p/archive/*.html` 会直接把它里面的正文注入页面，顶栏角标显示「已归档」，
   不再走浏览器端渲染器。旧版本留在 `/p/archive/.versions/`（保留最近 2 版），可回滚。
4. **外壳和静态文章页共用一份**（`build\lib\chrome.mjs`）：站点顶栏、侧栏目录、`.wrap` 单列 / 两列、
   样式（`template\post-chrome.css`）、脚本（`template\post-script.js`）、主题 token 都从那儿来，
   所以归档稿看起来、用起来和 `/p/post/*.html` 一样。
   **改了外壳，老产物要「重刷外壳」**（面板上那颗按钮 / `POST /api/archive/reshell`）：正文不动，
   只重写 head / 顶栏 / 目录 / 页脚，覆盖前留一版 —— 原文没留底的老归档也能补上顶栏和目录。

预渲染器**复用** `build\lib\markdown.cjs`（构建期那份服务端渲染核心），所以能力与 `docs-md.js` 一对一：
KaTeX、代码高亮 / 行号 / 高亮行、表格、任务列表、告示、提示框、选项卡、代码组、剧透、脚注、卡片、目录都在。
`docs-md.js` 一个字节都没改。

控制台自己的测试（24 条，含归档→重建→重刷外壳→回滚→取消归档整条链、页面树与预览服务）在**临时 fixture 站点**上跑，不碰真实站点：

```
node console\test\console.test.mjs     （或 npm run console:test）
```

### 4.6 英语听力页（`/class/english.html`）

811 专区里的英语音频页：Unit 1–5 的课文录音，按单元分组、可折叠、单元内连着播，
底部有迷你播放条（进度可拖、倍速 0.75×–1.5×）。键盘：`空格` 播放暂停、`←→` 快退进 5 秒、`↑↓` 换曲、`/` 聚焦搜索。

- **数据与音频都是静态文件**：清单 `/class/data/english/index.json`，音频 `/class/data/english/<单元>/<文件>.mp3`。
  页面上 `<audio>` 直接引用这些路径 —— **不需要任何接口**，也和 `console\` 没有任何关系。
- 加一条音频 = 把文件丢进对应单元目录 + 在 `index.json` 的 `units[].tracks` 里加一行（`file` 写相对路径）。
- 卡片出现在首页与 `/class/`：它只是 `class\tools.json` 里的一条普通条目（`id: english`），
  图标名 `audio` 在 `lib\manifest.js` 的 `ICONS` 里。

### 4.7 作业页：数据、背景、时光机与更新日志（`/class/homework.html`）

#### 数据：一天一个文件（`class\data\hwk\`）

作业数据不再是一个大文件（老路径 `class\data\homework.json`），改成一天一份：

```
jinsuper.rth1.xyz\class\data\
├── index-produce.json   生产清单（**构建生成，别手改**）：目录 + 最近 5 天的正文，给 CDN 兜底读
└── hwk\
    ├── index.json       目录：所有 hwk-*.json 的**裸数组**（新的在前）→ 页面拿第一条当「今天这份」
    └── hwk-<id>.json    当天记录：id / date / title / bg + **各科正文直接写在里面**（"语文": "…"）+ "笔记"
```

- **科目就是顶层键**（跟老的 `homework.json` 一模一样）：`"语文": "1. …"`、`"笔记": "…"`；
  加一天 = 加一个 `hwk-<id>.json`，把它登记进 `index.json`（或再跑一次迁移脚本重建索引）。
- 换行照旧用 `\n`（页面 `toList()` 自己按行拆），**正文一个字都没动**。
- 重跑迁移**幂等**：已存在的 `hwk-<id>.json` 跳过、不覆盖（`--force` 才重写）。
- 将来若想把某段内容抽成「多天共用的一份」，再在记录里写
  `subjects: {语文: "<id>"}` / `notesId` / `eggId` 指向同目录的 `<id>.json` 内容片 ——
  页面两条路都认（`loadHwkNew`），平时的数据不用这么写。
- **id 沿用旧的那份**（`n261010`）：勾选状态存在 `localStorage`，键是 `hw:<id>:<条目哈希>`，
  换 id 等于把勾过的勾全清空。迁移脚本刻意保 id、保科目顺序、保正文逐字节一致。
- **`bg` 变成对象**（`{"value":"default"}`）；页面三种写法都认：字符串 / `{value}` / `{slug}`。
- 旧的 `class\data\homework.json` **默认留着当备份**：新结构读不到（index.json 404 / 空 /
  内容片缺失）时页面自动退回读它，迁移过程中不会白屏。

**怎么加一天**（从 2026-10-11 起有三条路，写出来的东西一样）：

1. **控制台「作业数据」面板**（推荐）：表单填一科一格，或者切到「JSON 源码」粘一整份记录 →
   「写入作业」。它会写 `hwk-<id>.json`、把这条顶到 `index.json` 最前、重建生产清单；
   同一天写第二次会先把旧版本备份到控制台的状态目录（`console/` 下，不进站点、不会被上传）。
2. **终端**：`控制台.cmd hwk`（Linux `./控制台.sh hwk`）问答式录入，`hwk --json` 粘源码，
   `hwk --list` 看有哪几天，`hwk --dry-run` 只算不写。Windows 的 `部署.cmd hwk` 是同一个入口。
3. **手写文件**：照 `hwk-<id>.json` 的字段放一份进目录，然后
   `node build\gen-hwk-index.mjs` 重建两份清单（`--check` 只比对）。
   构建（`部署.cmd build` / 部署时的构建步骤）也会自动跑这一步，所以手放的文件不会漏掉。

> **目录必须落成文件**：只有 GitHub Contents API 能列目录，jsDelivr / 热铁盒 / GitHub Pages
> 这些静态托管都列不了。少了 `index.json`，页面那几级兜底就全废了。

**拆分脚本**（幂等，可以反复跑；只用于把老的大文件迁进新结构）：

```
node build\migrate-hwk.mjs                    # 读 class\data\homework.json → 写 class\data\hwk\
node build\migrate-hwk.mjs --dry-run          # 只打印计划，一个字节不写
node build\migrate-hwk.mjs --force            # 覆盖已存在的 hwk-<id>.json
node build\migrate-hwk.mjs --prune-old        # 迁完把旧文件改名成 homework.json.bak（不删）
node build\gen-hwk-index.mjs                  # 按目录实际内容重建 index.json + index-produce.json
```

**生产清单**（`class\data\index-produce.json`，构建产物，别手改）：

- 内容 = `{ source, count, previewCount, entries: [...], preview: { "hwk-<id>.json": {完整记录} } }`：
  `entries` 是全量目录，`preview` 只带**最近 5 天**的正文。
- **不写时间戳**：同样的输入产出一样的字节（本地生成一次、CI 再生成一次不会互相覆盖）。
- 实现只有一份：`build\lib\hwk-index.mjs`。三个地方跑它 ——
  `build\gen-hwk-index.mjs`（本地/构建时）、控制台的保存与「重建清单」、
  以及仓库里的 GitHub Actions（`.github/workflows/hwk-index.yml`）。
- **CI 那份怎么进仓库**：`build\template\github\workflows\hwk-index.yml` +
  `build\lib\hwk-index.mjs` 由 `build\push-github.mjs` 在推送前复制成
  `dist\.github\workflows\hwk-index.yml` 与 `dist\.github\scripts\hwk-index.mjs`；
  `prep-deploy` 按 `KEEP_ROOT` 保留 `dist\.github`，**热铁盒那条线不会多出任何文件**。
  往 `class/data/hwk/` 加/改文件就会触发它重建两个清单并提交回去（提交信息带 `[skip ci]`，不会来回刷）。

#### 时光机：翻全部历史作业（右上角）

点右上角「时光机」可以翻所有历史作业：左边按日期列，右边是那一天的科目 / 条目 / 笔记。
数据读 GitHub 仓库的 `class/data/`，**多级降级**，哪一级挂掉都往下走：

| 步骤 | 首选（3 秒超时，主力） | 兜底 ② | 兜底 ③ | 兜底 ④ | 兜底 ⑤ |
|:--|:--|:--|:--|:--|:--|
| 目录 | GitHub Contents API | CDN 的 `index-produce.json`<br>（**构建时生成**：目录 + 最近 5 天正文） | CDN 的 `index.json` | 同源 `./data/index-produce.json` | 同源 `./data/hwk/index.json` |
| 每份文件 | `raw.githubusercontent.com` | jsDelivr | 同源 | —— | —— |

- **主力永远是 GitHub API**：它给的是最新目录。一限流 / 一超时（3 秒）就落到 CDN ——
  能兜底的只有静态文件，所以那两份清单必须跟着数据一起提交进仓库。
- 全挂 → 窗口里只说一句「时光机暂时迷路了」，**今天这份作业完全不受影响**。
- **缓存**：`localStorage['hwk-index-v3']`（目录 + 已经取回来的正文一起存），5 分钟 TTL ——
  未认证的 GitHub API 只有 60 次/小时。
- **一次 5 天**：列表先显示 5 天，「加载更多」每次再要 5 天**并顺手取回这 5 天的正文**；
  点开还没取过的那天会立刻补一次。`index-produce.json` 带来的那 5 天连正文都是现成的，
  那几天一个请求都不用发。
- **并发 8**：一批一批拉；同一个地址只打一次（降级链会去重）。
- **内容片按需拉**：老的 `subjects/notesId` 写法才需要另拉内容片，选中哪天拉哪天。
- 拉文件**不带任何认证头**（raw 的 CORS 预检会被 `Authorization` 打挂）。
- 键盘：`Tab` 走到按钮、`Enter` 打开、`Esc` 关、`↑` `↓` 换日期、焦点在弹窗里循环、关掉还给按钮。
- **没部署 / 刚写的那天**：GitHub 与 CDN 上还是旧的那份，时光机会量力而行 ——
  想要它立刻出现，就把数据推上去（`部署.cmd full -y` 会一起推 dist 与数据文件）；
  本地 `部署.cmd serve` 或热铁盒那条线上走同源那两级，新写的那天**马上**就能看到。

#### 背景：三处来源，优先级从低到高

1. **当天记录 `class\data\hwk\hwk-<id>.json` 里的 `bg`** —— 站点作者说了算
   （退回旧备份读 `homework.json` 时，就是那个文件的 `bg`）
2. **右上角「切换背景」按钮** —— 只覆盖本机，记在 `localStorage`（键 `homework.bg`）
3. 都没有 → **默认**：四张底纹随机拼一条（老行为，一点没变）

`bg` 的取值（大小写、前后空格都不敏感；**不认识的值按默认处理**，控制台会提醒一句）：

| `bg` 写什么 | 效果 | 图在哪 |
|:--|:--|:--|
| 不写 / `""` / `"default"` / `"auto"` / `"随机"` | **默认**：`bg_grid/bg_ink/bg_map/bg_botanical` 四张 1:1 底纹随机拼一条，向下平铺 | `jinsuper.rth1.xyz\asset\homework\bg_*.jpg` |
| `"game-mc"` | **游戏-MC**：MC 风格壁纸，**按视口自动挑最接近的一档尺寸**，整张 `cover` 铺满 | `asset\background\mc\<宽x高>\wallpaper.png` |
| `"game-ut"` | **游戏-UT**：单张壁纸，`cover` 自适应（宽屏窄屏都不变形） | `asset\background\ut.png` |
| `"egg"` | **彩蛋**：书堆底图 + 两侧竖排字。**只有显式写出来才会亮** | `jinsuper.rth1.xyz\asset\homework\egg_background.jpg` |
| `"bg_grid"` / `"bg_ink"` / `"bg_map"` / `"bg_botanical"` | 旧的单张底纹（保留可用，写进 JSON 也行） | 同上 |

`bg` 是**保留字**（`RESERVED_KEYS` 里加了它），不会在作业表里多出一行「科目」。

「切换背景」按钮的轮换表（JS 里的 `BG_STOPS`）：
**默认 → 网格 → 水墨 → 地图 → 植物 → 游戏-MC → 游戏-UT**，第 0 档「默认」= 跟随 JSON。
**彩蛋不在这一圈里**，也不再随机触发 —— 原来的「10% 概率」和「作业 ≥ 2 条就自动亮」
两条规则都删了，只剩 JSON 点名这一条路（`.easter` 那层、竖排字、1.5 秒淡入都还在）。

#### 游戏壁纸的两个约定

- **都在项目根 `asset\background\`**（不是 `jinsuper.rth1.xyz\asset\`）：MC 五档 + `ut.png`，共约 2.8 MB。
  `prep-deploy.mjs` 会把项目根 `asset\` 整个镜像进 `dist\asset\`（§10.3），所以**不用**再往站点目录放一份。
  页面里写的是相对路径 `../asset/background/…`（从 `/class/homework.html` 出发）。
- **本地预览也要能看见它们**：站点目录里没有 `asset\background\`，所以「只服务站点根」的预览
  （控制台预览 8790 与 `部署.cmd serve`）会把 `/asset/background/**` 全部 404 —— 表现就是
  **四张底纹正常、游戏-MC / 游戏-UT 两张空白**。两个预览服务因此都补了一条映射：
  `/asset/…` 先按 dist 的组装顺序找（**项目根 `asset\` 优先，站点 `asset\` 兜底**），其余路径照旧。
  改动在 `console\lib\preview.mjs` 与 `build\.serve.mjs`；**改完要重启控制台**（预览服务是控制台进程里的，
  `Server Off → Server On` 不会重新载入模块），`部署.cmd serve` 则是重开一次就行。
- **MC 的目录约定**：一个尺寸一个文件夹，文件夹名就是「宽x高」，里面固定叫 `wallpaper.png`：

  ```
  asset\background\mc\1920x1080\wallpaper.png
  asset\background\mc\2560x1440\wallpaper.png
  asset\background\mc\2058x1440\wallpaper.png
  asset\background\mc\2048x2048\wallpaper.png
  asset\background\mc\1080x1920\wallpaper.png
  ```

  **加一档** = 丢一个「宽x高」文件夹进去（里面放 `wallpaper.png`），再在 `homework.html` 的
  `MC_SIZES` 数组里加一行 `{ w:宽, h:高 }` —— 只有这个数组是「登记表」，
  HTTP 没法列目录，所以必须登记（和科目配图 `HW_ART` 一个道理）。
  挑选算法在 `pickMcSize()`：**形状（宽高比）差优先，像素量差当次要项**，
  高分屏最多按 2× 算。当前五档覆盖手机竖屏 / 笔记本 / 2K / 方形 / 宽屏。
- 壁纸落盘时统一压成 **256 色 PNG**（21 MB → 2.8 MB）。页面上那层纸纱 `.bg.is-cover::after`
  是 70%（深色 92%），隔着纱看不出差别；要换回原图就直接覆盖同名文件。
  `is-cover` 档的纱更厚，是因为壁纸比底纹花得多，`meta` / `foot` 那些直接压在页面底色上的小字
  要保持 ≥ 4.5:1。

#### 更新日志：右上角「更新日志」→ 悬浮窗

- **数据目录**：`jinsuper.rth1.xyz\class\data\hwk-log\`（和 `data\hwk\` 同级）
- **目录文件**：`index.json` —— 一个数组，也可以写成 `{ "entries": [...] }`。
  **新条目写在最前面**；每条要么直接在索引里写全，要么只写个 `file` 指向同目录下的日志文件。
  页面按需取后者（只在内存里合并，不写回文件）。
- **每条日志一个文件**，字段（都能省，省了就不画那一块）：

  ```json
  {
    "id": "2026-10-10-bg-and-log",
    "date": "2026-10-10",
    "version": "1.2.0",
    "title": "一句话标题",
    "tags": ["背景", "日志"],
    "summary": "开头那段摘要，支持 `代码` 和 **粗体**。",
    "sections": [
      { "heading": "小节标题", "items": ["一件事一条，行内支持 **粗体** / *斜体* / `代码`"] }
    ],
    "note": "结尾一句话（可选，画成一条提示块）"
  }
  ```

  `sections` 可以整块换成 `body`（一段文字，空行分段）。
- **规矩：日志只增不改** —— 页面**只读**这个目录，从不写、也不动已经写好的条目；
  新日志 = 新建一个文件 + 在 `index.json` 的 `entries` 最前面加一条（两步，别去改老文件）。
- 页面行为：左边按日期列（新的在上）、右边是正文；`Esc` 关窗，列表里 `↑` `↓` 换条目，
  点遮罩也关。读不到索引 / 条目时窗口里明说是哪个路径读不到
  （`file://` 直接打开读不到，要 `部署.cmd serve` 或线上）。

#### 外观 / 布局 / 一键截图（2026-11 加，只影响这一个页面）

三条都是"只影响这一页"的观感开关，和整站主题（`lib/theme.js` 的 `data-appearance` /
`data-accent`）分开、各管各的：

- **外观皮肤** `<html data-hw-skin="deepseek">`：纸感（默认）/ DeepSeek 蓝色极简。
  皮肤**整份重写色 token**（亮/暗各一套）：白底、蓝强调 `#3D5AF1`（白字压上去 5.27:1）、
  标题改无衬线大字 `clamp(32px,6.4vw,66px)`；`applyTint()` 的色相斜坡也按皮肤切
  （`RAMPS`：纸感 = 冷灰蓝→陶土橙，DeepSeek = 一路蓝）。对比度有测试盯着（≥4.5:1）。
- **布局** `<html data-hw-layout="two">`：`normal`（默认，一列到底）/ `two`（一行两个科目）。
  two **只改 CSS**（`tbody` 两列网格、每行成一张小卡片），DOM 一个节点都不动 ——
  勾选、Tab 顺序、时光机、更新日志全不受影响；手机上（≤767px）自动压回单栏；
  双栏下滚动轨道的科目刻度会两两重叠，所以藏掉（thumb 还在）。
- **一键截图**：右上角「截图」→ 按当前外观/布局现画一张 **2 倍 PNG**（默认 1440px 宽）。
  ⚠️ **为什么不是像素级拷屏**：Chromium 现在把**任何含 `<foreignObject>` 的 SVG** 判成
  "非干净来源"，画进 canvas 再导出会抛 `Tainted canvases may not be exported`
  （Chrome 140 实测，连 100×50 的空壳 SVG 一样失败）。所以改走 **Canvas 2D 现画**：
  数据从 DOM 现读，正文一个字不少、颜色跟当前皮肤/明暗一致，只是排版是"分享卡片"那种。

开关都在右上角那排按钮里（`#skinBtn` / `#layoutBtn` / `#shotBtn`），手机上在底部动作面板里
（`data-keep-open` 让面板别点一下就收）。偏好存 `localStorage['hw.skin']` / `['hw.layout']`；
URL 也能临时指定：`?skin=deepseek`、`?layout=two` —— **URL 参数只对这次加载有效、不写盘**。

#### 作业专用域名 `homework.jinsuper.cn`

- 热铁盒里是**独立的第 4 个站**，只部署 `dist-homework/`（3 个文件：外壳页 + 两个图标）。
  源头是 `build/template/hwk-domain.html`，由 `build/lib/site-shell.mjs` 组装（内容没变不写盘）。
- 外壳 = 一条身份条 + 一整页 iframe，iframe 指向
  `https://www.jinsuper.cn/class/homework.html?skin=deepseek`；外壳自己的 query
  （`theme` / `skin` / `layout` / `appearance` / `accent`）会透传进去。
- **为什么不复制一份作业页**：作业数据只在主站一处，iframe 永远看到最新那份；
  勾选框的 `localStorage` 跟着主站 origin 走，两个域名上打勾算同一份。
- 部署：`rth-sites.json` 里那条带 `outdir: "dist-homework"` + `shell: true`，
  `deploy.mjs` 对它传 `--outdir`（不传的话 CLI 会用 `rth-host.json` 的 `dist/`，把整站 86MB 也发过去）。
  控制台的「与云端比对」会过滤掉 `shell: true` 的站 —— 别拿整站去跟 3 个文件比。
- 备注：`better-theme` 是**设计 skill 的名字**，不是站内路径；这个外壳页就是照它的规范做的
  （近白底 + 一点 DeepSeek 蓝、无渐变、无外部字体、圆角 ≤12px、动效 240ms 且
  `prefers-reduced-motion` 兜底、系统暗色时外壳和里面的页面一起转暗）。

### 4.8 桌面版（Electron，`desktop\`）

把整站装进一个窗口：默认开云端主站，连不上自动回落，顶上永远有一条统一 topbar
（上一页 / 主页 / 工具站 / 班级工具箱 / 博客 / 设置 / 退出）。**不发布**，跟 `build\`、`console\` 一样
只待在源码里。用法见 `desktop\README.md`，这里只记要点：

```bash
cd desktop
npm install
npm start          # 开发运行
npm run smoke      # 开窗→翻两页→截图到 desktop\.smoke\→退出
npm run dist:win   # 打 Windows 免安装 exe → desktop\release\
```

- **窗口 = 两个 `WebContentsView`**（`src\main.js`）：上面 46px 是 topbar，下面是网页本体；
  设置面板是第三层，叠在网页上。**网页源码一行都没改** —— 不往站点页面注入任何 DOM，
  所以「每个页面都有退出按钮」是结构性的，不是每个页面写一遍。
- **来源与回落**（`src\origins.js`，纯逻辑 + 单测）：
  `cn` 主站 `www.jinsuper.cn`（默认）→ `rth` 热铁盒 → `gh` GitHub Pages → `local` 内置离线副本。
  判失败 = 主框架 `did-fail-load`（忽略 `ERR_ABORTED`）+ 15 秒看门狗；回落时**尽量落到同一个页面**。
- **离线副本**：打包时用 `extraResources` 把 `jinsuper.rth1.xyz\` 拷进 `resources\site`，
  运行时由 `src\local-server.js` 在 `127.0.0.1` 随机端口起静态服务（支持 Range）。
  **不能走 `file://`** —— 站点清单是 `fetch` 出来的，`file://` 下会被 CORS 拦掉。
- **作业编辑器的「应用」**（1.1.0 加）：把本机 `userData\hwk\` 里的作业**只覆盖、不删除**地
  写进内置站点副本的 `class\data\hwk\`，再用 `build\lib\hwk-index.mjs`（和 `gen-hwk-index.mjs`
  同一份实现）重建 `index.json` + `index-produce.json`。目标目录走 `local-server.js` 的
  `siteRoot()`：没做过「云端同步」更新时就是 `<安装目录>\resources\site`。
  它是**本机**行为，不联网、不碰云端；上云还是旁边的「同步到云端」。
- **常用内容预设**：内置模板和自定义预设都走 `src\ui\hwk\format.js` 的标记语言；
  预设存 `localStorage['hwk.presets.v1']`。科目（`语文…地理/自定义/无`）只作分组标签，
  卷次支持 `①/②/A/B/自定义/无`，每个模板可勾「允许括号备注」（输出 `（八上）`），
  自定义模板支持 `%p`、`%e` 占位符并在弹窗里生成填空。解析是「宽进严出」：
  P 可省、`-P`、`P12 - P14`、各类括号备注、书名后/行尾的备注都认，输出仍是一行规整标记。
- **设置**落在 `userData\settings.json`（主站/来源、两档回落、缩放、窗口位置）。
  开发机上挂了本地代理时用 `JSD_PROXY=… npm start` 指给 Chromium；打包版不读它。
- **产物与发布**：`release\` 下的 `JinSuper-<版本>-portable.exe` 是 Windows 免安装版，
  分别挂到 **`JinSuper.github.io`**（tag `desktop-v1.0.0`）与 **`JinSuperKitBakup`**（跟源码 tag）的
  Releases 上；`win-unpacked\` / `linux-unpacked\` **不要删** —— 下一版打包要复用，
  后者还能在本机 `--smoke` 验一遍打包后的路径（`resources\site` 那份离线副本）。
- **改站点样式不用管桌面版**：topbar / 设置 / 错误页的样式全在 `desktop\src\ui\` 里，
  和站点 CSS 完全隔离。
- **界面固定暗色**：`nativeTheme.themeSource = 'dark'`（`src\main.js` 启动时）。
  自带界面只有暗色一套，站点却是「跟随系统」；不钉住的话，系统亮色时窗口里是一片亮底。
  这不算注入样式，只是把「系统是暗的」告诉 Chromium——站点的 `theme.js` 自己会走暗色分支。
- **冒烟默认不开窗**（跑测试时不要在别人屏幕上闪窗口），只验流程与状态；
  要看窗口和截图用 `npm run smoke:show`（窗口是暗色的）。
- **两种模式 = 同一个 exe + 一个参数**（`src\modes.js`，纯逻辑 + 单测）：
  `班级百宝箱`（浏览，现在的窗口）与 `作业编辑器`（`--app=homework`）。
  单实例锁保留：第二个快捷方式点开的是**同一个进程里的第二个窗口**，
  所以设置文件只有一个写者。作业编辑器不加载站点，界面在 `src\ui\hwk\`，
  数据先写本机（`src\hwk-store.js` → `userData\hwk\`，形状与站点 `class\data\hwk\` 完全一致），
  第一次打开从随包副本导一份**基线**；「同步到云端」才走网络。
- **跨网同步**（`src\sync.js`）：设置面板里的「云端同步」负责更新本机离线副本
  （写 `userData\offline-site\`，`src\local-server.js` 优先用它，所以**内容更新不必重打 exe**）、
  上传文件到 Gitee 收件箱、断网队列重试；作业编辑器只上传 `hwk` 那一份。
  **令牌是打包时注进包内的**（`build\make-sync-config.mjs` → `resources\sync-config.json`），
  学校那台机器不用登录、不用配任何东西。实现复用 `sync\lib\`（打包时由 `extraResources`
  放到 `resources\sync\lib`），**不复制第二份**。
- **811 套装（安装版）**：`build\installer.nsh` 自己建**两个**快捷方式
  （桌面 + 开始菜单「811 套装」目录）：`班级百宝箱.lnk` 与 `作业编辑器.lnk`（带 `--app=homework`），
  安装包名 `JinSuper-811-Setup-<版本>.exe`，卸载能清掉这两份快捷方式而**保留**
  `%APPDATA%\JinSuper`（本机作业数据不会被卸载带走）。`.nsh` 是 UTF-8 **带 BOM** 的，
  否则中文快捷方式名会乱码。
- **安装位置固定，升级才落得回原处**：`installer.nsh` 的 `customInstallMode` 宏强制
  `$isForceCurrentInstall`（只装给当前用户 → `%LOCALAPPDATA%\Programs\JinSuper`，不弹 UAC），
  并且**不许用 `nsis.menuCategory`** —— electron-builder 会把它拼进「所有用户」安装的默认路径
  （`C:\Program Files\811 套装\JinSuper`），而模式页会读注册表记住上次的选择，于是新旧两份
  并存、快捷方式互相覆盖。`desktop/test/installer.test.cjs` 盯着 BOM / 强制模式 / 无 menuCategory。
- `local-server.js` 对 `.php` 一律回 404：阅读器先试 `p/raw.php`，404 后按设计回落去取 `.md`；
  真把 `raw.php` 发回去，页面会把 PHP 源码当正文显示。

### 4.9 移动端（Android，`android\`）

整站还打了**第三端**：给同学用的安卓应用。**不发布到应用商店**，跟 `build\`、`console\`、
`desktop\` 一样只待在源码里。用法 / 打包 / 排障见 **`android\README.md`**，这里只记要点。

```bash
node android/tools/sync-site-assets.mjs     # 同步离线副本 + 编辑器界面（生成物，不入库）
node android/tools/inject-sync-config.mjs   # 把令牌注进 assets/sync-config.json（不入库）
cd android && ./gradlew testDebugUnitTest   # 纯 JVM 单测，不用真机
cd android && ./gradlew assembleRelease     # 打正式包（签名走环境变量）
```

- **壳层是「底栏四项」**（2026-10-16 改版，用户定）：`作业 / 班级 / 百宝箱 / 我的`。
  前三项是站点页面（各一个 WebView，切走只 `onPause` 不销毁 —— 切回来瞬间恢复、
  还停在原来的滚动位置），第四项是壳层页面（账号 + 设置）。路径映射**用户指定**，
  写在 `ui/Shell.kt` 的 `Tab.path`：`作业 → /class/homework.html`、
  `班级 → /class/index.html`（811 专区）、`百宝箱 → /index.html`（整站首页）。
- **一个 APK + 两个 `activity-alias`**（对齐桌面版的「同一个 exe + 一个参数」）：
  `811 班级百宝箱`（→「百宝箱」）/ `811 看作业`（→「作业」）。
  **「录作业」没有桌面图标** —— 唯一入口在「我的」里，进去先过密码门。
  原来那两枚（录作业 / 设置与同步）是用户点名撤掉的：设置页偶尔进一次，
  占桌面位置纯属浪费；编辑器是管理员用的，不该跟同学那两枚抢位置
  **模式不读 intent extra** —— 从桌面图标启动没有 extra，所以每个 alias 用
  `<meta-data name="jsd.mode">` 声明，`MainActivity` 用 `componentName` 反查自己的 alias。
  用 extra 的话「点图标」这条路永远是 view，edit 那个图标就废了。
- **本地内容不走 `file://`，也不用本地端口**（三条命门的第一条）：
  全部走固定虚拟域 `https://appassets.androidplatform.net/`，子资源由
  `shouldInterceptRequest` 接管。**这个域名必须固定** —— 作业页的勾选状态存在 `localStorage`，
  键是 `hw:<id>:<条目哈希>`，而 `localStorage` 按 origin（scheme://host:port）隔离；
  **端口一随机，origin 每次冷启动都变，同学之前勾过的作业全部消失**。
  虚拟 host 外部访问不到（真实 DNS 没有它），天然隔离、没有端口暴露风险。
  **不许**改成 `ServerSocket` 手写本地 HTTP 服务 + 随机端口（`build/test-android.mjs` 会拦）。
- **Range 要支持**（命门第二条）：206 + `Content-Range` + `Accept-Ranges`。
  `WebViewAssetLoader` **不支持 Range**，所以这里没用它 —— 自己实现在 `LocalContentHandler`，
  解析规则在纯逻辑的 `RangeHeader`（有单测）。验收方式写死：**断网下拖进度条要看到 206**。
- **`.php` 一律回 404**（命门第三条）：理由同 §4.8，阅读器靠这个 404 才会回落去取 `.md`。
- **WebView 四条配置常量不许改**（在 `ui\WebScreen.kt`）：
  `domStorageEnabled = true`（不配 = 勾选状态写不进去）、`javaScriptEnabled = true`、
  `databaseEnabled = true`、`mixedContentMode = MIXED_CONTENT_COMPATIBILITY_MODE`；
  外加 `cacheMode = LOAD_DEFAULT`、`allowFileAccess = false`。
- **数据落 `filesDir\hwk\`**（不是外部存储：会被系统清理、也会被别的应用看见），
  形状与 `class\data\hwk\` **逐字段一致**（`id`/`date`/`title`/`bg` + 科目作顶层键 + `笔记`），
  `id` 沿用 `n261010` 这种。第一次打开从随包的离线副本导一份**基线**（只导一次、不覆盖本机），
  另给一个显式的「重新导入基线」入口。
- **离线副本只放「看作业」链路的最小集**（约 0.7MB）：明确排除 `class/data/english/**`
  （36MB 听力音频，页面上直接引线上地址、离线时按设计静默降级）、`p/docs-md.js`（1.45MB）、
  `p/fonts/`、`asset/background/**`（游戏壁纸）。清单在
  `android\tools\sync-site-assets.mjs` 里**逐条列出**（不是通配），加文件要有意识。
- **作业编辑器界面直接复用 `desktop\src\ui\hwk\`**（HTML/CSS/JS 一个字节不改）：
  那套界面只依赖两个入口（`window.hwk.getState()` / `window.hwk.action()`），
  安卓侧由 `HomeworkBridge` 按**同一份契约**实现（和 `desktop\src\ui\hwk-preload.js` 对称）。
- **同步：看作业走来源回落链，传作业只走 Gitee 收件箱**，两条是独立通道（同 §5.3）。
  上传格式与桌面版逐字节兼容：`inbox/<时间戳>/hwk.tar.gz` + `_manifest.json`（**最后写**）。
  断网写进 `filesDir\sync\queue\`，下次点「立刻同步」重放 —— **没有后台任务**
  （WorkManager 会被系统杀掉，同学还会以为已经传上去了）。
- **令牌打包时明文注入** `assets/sync-config.json`（不入库）。这是**有意选择**：
  加密只让解包难度上升一档，不改变「能被解包」这件事，却会把复杂度拉满。
  代价是「发出去的包等于发出去一份令牌」，所以 **`android\README.md` 里那四步令牌轮换
  流程必须真的能走**（撤销 → 改 `.env` → 重打 → 换发）。
- **PHP / Range / 固定 origin 这三条有测试盯着**；跨端的一致性（来源表 / 保留字 /
  收件箱常量 / tar 字节格式 / manifest 最后写）由 `build\test-android.mjs` 逐条比对，
  别只改一边。
- **签名**：keystore 在 `android/keystore/jinsuper.jks`，**进备份仓库**（`.gitignore` 里有一条
  `!android/keystore/jinsuper.jks` 专门把它捞回来——安全的是口令，不是文件）。
  **口令不入库**，存密码管理器。口令与 App 内作业密码相同（`114514`）这件事是
  **用户明确拍板接受的风险**，详见 `android/README.md` 那一节，别当 bug 改。
  正式发出去的包必须一直用这把钥匙签，换了就等于装过旧版的机器永远无法覆盖安装。
- **本地账号**（`AccountStore`）：只收**姓名 + 性别**，纯本机、不联网、不上传。
  性别决定主题（**男蓝女粉**；没填回落蓝 —— 和桌面图标同一套色系）。
  首次启动弹「个性化使用体验」，**必须能跳过**（第一次打开就被表单拦住，同学会直接卸载）。
  用户明确说过「不需要其他」，加字段前先问。
- **离线缓存的正确做法是切缓存模式，不是自己写 HTTP 层**：
  有网 `LOAD_DEFAULT`（拿最新内容并自动进缓存）、断网 `LOAD_CACHE_ELSE_NETWORK`
  （不验证直接用缓存）。**别去 `shouldInterceptRequest` 里接管整站** ——
  那等于把 Chromium 的网络栈搬一遍，重定向 / Cookie / gzip / Range 漏一条站点就当场坏。
  这条**必须切**的原因：站点 HTML 的缓存头是 `cache-control: private, max-age=1`，
  1 秒后就过期，默认模式下断网时会去重新验证然后白屏（缓存里明明有内容）。
  联网判据要带 `NET_CAPABILITY_VALIDATED` —— 只连上一个没有出口的 WiFi（学校很常见）
  同样是断网。
- **桌面图标只有两枚**，加之前先问用户（多出来的图标是负担）。当前：
  `811 班级百宝箱`（mode=box）/ `811 看作业`（mode=homework）。
  `build/test-android.mjs` 有一条断言钉住「正好两枚」，防止以后悄悄加回来。
- **图标是满幅瓷砖**（浅蓝 `#D6E4F7` 底 + 深蓝 `#1E3A6E` 图案，对比度 8.64:1）。
  原设计（`.agents/general.svg` 的圆角方块 + 圆环 + 立方体）**几何一个数没动**，
  只换了配色 —— 用户说过「稍微改一下」，不要重画。
  做成满幅是因为**启动器遮罩是圆形/squircle**：原来那版按方形画布设计、
  四周留白，深色壁纸下那圈透明就显成「大黑边」，而且三枚填充率差了 2.5 倍。
- **图标只有矢量图，没有光栅兜底**：`drawable/ic_launcher_general.xml`（API 24/25 用
  `android:icon` 直接指）+ `mipmap-anydpi-v26/ic_launcher_general.xml`（自适应）。
  矢量图 API 21+ 就支持，所以**不需要** mdpi~xxxhdpi 那 5 套 PNG。
  ★ 别再想着用 ImageMagick 生成 PNG 兜底 —— **这台机器上它的内建 SVG 渲染器是坏的**
  （连一个圆角矩形都渲染成空白，实测三种基本图元全空）。要看图标长什么样，
  起个本地 http 服务用真浏览器看（`localhostForwarding` 开着，Windows 侧能访问）。
- **写这个目录时三条硬规矩**（都踩过）：
  1. `.gradle.kts` **顶上只能用 `//` 行注释** —— 用块注释会让 Kotlin 脚本编译器
     把整个文件编译成**空脚本**（不报错、plugin 全不生效），报出来的是
     「找不到 AGP 插件 / Searched in: Gradle Central Plugin Repository」，极难查；
  2. Kotlin 注释里**别写「斜杠 + 星号」**（比如 `queue/` 后面跟个 `*`）—— 会嵌套开一层，
     括号配不平，报的行号在文件末尾；
  3. XML 注释里**别写连续两个减号** —— 那是 XML 语法错误，aapt 直接拦下
     （写 CSS 变量名时最容易犯：`--bg` 要写成「背景色」）；
  4. **`JinSuperApp.onCreate` 里调任何「要求 WebView 还没初始化」的方法，都必须
     `try / catch (IllegalStateException)` 兜住**（2026-10 真机闪退换来的，见下面那条）。

- **真机闪退过：`setDataDirectorySuffix` 在小米 HyperOS 上必炸**（2026-10-16 修）。
  那次的现象是**三个桌面图标一点全闪退**，抓到的栈是：

  ```
  RuntimeException: Unable to create application xyz.rth1.jinsuper811.JinSuperApp:
    IllegalStateException: Can't set data directory suffix: WebView already initialized
      at WebViewFactory.setDataDirectorySuffix
      at xyz.rth1.jinsuper811.JinSuperApp.onCreate
  ```

  病根不是我们写错了，而是**这句能不能生效不由我们决定**：它要求
  「WebView 还没初始化」，而这行写在 `Application.onCreate` 里 —— 那已经是进程起来之后
  最早能跑用户代码的地方，没有更早的位置可挪。小米 HyperOS 2（Android 15）会在这之前
  先起 WebView 的沙箱子进程预热，日志里那 100 毫秒的时间差一眼可见：

  ```
  22:23:25.675  Start proc .../SandboxedProcessService0:0  caller=xyz.rth1.jinsuper811
  22:23:25.775  FATAL EXCEPTION
  ```

  修法是加大 try/catch 退回系统默认目录（`JinSuperApp.kt` 里那段注释写了完整来龙去脉）。
  **为什么不是删掉那一句**：它在 API 28+ 上对**多进程**应用是真需求（每个进程的 WebView
  要各自的数据目录）。我们是单进程（manifest 里没有任何 `android:process`），所以这层
  隔离当前用不上 —— 但留着 try 不亏，真加多进程时 Chromium 会抛它自己的另一个异常，藏不住。

  ★ 这条最值钱的地方在于**它为什么没被测出来**：那 100 条 JVM 单测跑在纯 JVM 上，
  没有 WebView；`build\test-android.mjs` 当时也只测了「写没写」而不是「崩不崩」。
  现在 `test-android.mjs` 补了两条静态断言钉住它 —— 单进程前提 + `JinSuperApp.kt` 里
  所有 `WebView.*(` 静态调用要么带 `catch (IllegalStateException)`、要么在显式白名单里
  （目前白名单只有随时可调的 `setWebContentsDebuggingEnabled`）。**但静态断言只能防复发，
  改了启动路径还是要真机点一遍图标**，别只看测试绿。

### 4.10 作业留言板（`class/data/msg-api.php` + KV）

作业页最下面那块「留言板」（`#msgCard`），头上的「留言」按钮滚过去并把光标放进输入框。

- **接口**：`class/data/msg-api.php`，四个动作 `list` / `post` / `del` / `ping`，
  **永远回一段能 parse 的 JSON**（错误也塞进 `ok:false`）。用热铁盒 PHP 云函数 + KV（`new Database('hw_msg')`）。
- **键**：一条留言一个键 `m-<date>-<11 位秒级时间戳>-<6 位十六进制>`（时间戳定宽 ⇒ 字典序 = 时间序），
  值 `{"n":名字,"t":正文,"at":ISO}`。键名只能 ASCII，中文名字先 md5 再当键。
- **名单**：`class/data/roster.json`（811.xlsx 那份 51 人），服务端也按它校验；
  名单读不到就「放行但截长度」并在响应里标 `roster:false`（否则一次漏拷名单整块就用不了）。
- **治理**：同一人 20 秒冷却、每人每天 40 条、全库 600 条（超了从最旧的删）、正文 160 字（页面 120）。
- **删除**：只有 **金旭 + 口令 `114514`**（用户原话：不用藏，同学看不懂 HTML）。
  页面选中「金旭」才出现口令框和每条的「删除」，服务端再校验一遍名字和口令。

**三端降级（这块最容易改坏，别改成「拿不到就报错」）**：

| 环境 | `.php` 会怎样 | 留言板变成 |
|:--|:--|:--|
| 热铁盒 `www.jinsuper.cn` | 真执行 | 云端 |
| GitHub Pages | 当**源码**返回（text/plain） | 本机（`localStorage['hw.msg.local.<日期>']`） |
| 桌面 / 安卓的离线副本 | 本地服务一律 404 | 本机 |

页面只认「能不能拿到合法 JSON」：拿不到就切本机、并明说「只在这个浏览器里」；
上次从云端拉到的留言会留在 `hw.msg.cache.<日期>`，本机模式里一起显示（不会丢）。
留言正文一律 `textContent` 写入，不拼 innerHTML。

★ **本机没有 PHP**：`npm run check` 里用 jsdom 把「本机」「云端」两种都跑了一遍
（`test-homework.mjs` 的 F8b / F8c），但**没有真的执行过一次 PHP** —— 上线后先自己发一条试试。

### 4.11 作业报表与随机抽选（`class/report.html` / `class/random.html`）

两个新页面都挂在 811 工具箱的「桌面」上（`class/tools.json` 两条 + `lib/manifest.js` 两个图标
`chart` / `draw`），纯静态、没有后端。

- **作业报表**：读 `class/data/hwk/index.json` 再并发取每份记录，按科目聚合
  **天数**（出现过几天）+ **条数**（该科正文的非空行数），按 ISO 周出分布，点一科看它哪天留过，
  右上「找科目」过滤。口径与作业页同源：`splitLines` 那套拆行（也认被转义的 `\n`）、
  保留字 = 作业页 `INLINE_RESERVED` + `笔记`、五科别名（`chinese` / `yuwen` / `math` …）算同一科。
  **不算完成率** —— 勾选状态在本机 localStorage，重算哈希迟早走样，一份实现就够了。
- **随机抽选（大屏舞台）**：从同一份 `roster.json` 抽 1–6 人；`crypto.getRandomValues` + 拒绝采样
  （不取模，避免偏）+ 洗牌取前 n。勾「不重复」时本轮抽过的人不再进池子，记在
  `localStorage['pick.drawn']`。整页铺满视口：动态光束 / 极光 / 粒子画布 / 冲击波 / 逐字揭晓，
  空格抽、F 全屏、R 重置；`prefers-reduced-motion` 时全部停下。舞台只有一份实现
  `class/random-stage.css` + `class/random-stage.js`，`dock/gen-html.mjs` 把它原样内联进
  `class/pick.html` 与 `dock/out/随机抽选.html`，所以站点版和单文件版不会各写一套。
  签筒那张图仍是手画的 inline SVG（`<svg class="art">`），没有任何外部资源。

### 4.12 Windows 小工具（`dock/`，C++ 静态编译）

仓库里**唯一一份 C++ 源码**，产物不进站点（`prep-deploy` 只镜像 `jinsuper.rth1.xyz/`），
发到网盘，链接写在站点的 `/download.html`。

| 产物 | 说明 |
|:--|:--|
| `smart_dock.exe` | 智慧悬浮窗 v1.1.0：当前科目 + 剩余分钟 / 下节课 / 北京时间；按钮「随机抽选 / 作业 / 笔 / 设置」；设置里「开机自启」+「显示优先级（置顶 / 仅次于全屏 / 普通窗口）」+「退出」 |
| `random_pick.exe` | 随机抽选启动器：优先打开同目录的 `随机抽选.html`（大屏舞台），找不到才退回 280×206 小窗；51 人、一次运行内不重复 |
| `随机抽选.html` | 大屏网页版（单文件、名单内嵌），站点上那份是 `/class/pick.html`，两边由同一个脚本从 `random-stage.*` 内联生成 |

- **编译**：`dock/build.cmd`（在 Windows 上跑，MinGW-w64 g++ + windres）。
  参数里有 `-static -static-libgcc -static-libstdc++` ⇒ 不依赖任何运行时 DLL，
  这就是需求里的「无需运行时环境」。脚本先 `xcopy` 到 `%TEMP%` 再编译 ——
  g++ 打不开 `\\wsl.localhost\…`（`Invalid argument`）。
- **`build.cmd` 必须 CRLF + 纯 ASCII**：LF 换行会让 cmd 按字节偏移读错行
  （实测 `windres` 被读成 `'NDRES'`）。这条和 `部署.cmd` 是同一类坑。
- **数据在编译期**：`node dock/gen-data.mjs` 从 `class/classtable.html` 的 `NORMAL.rows`
  与 `class/data/roster.json` 生成 `dock/src/data_gen.h`；中文一律 `L"\uXXXX"` 转义，
  源文件保持纯 ASCII。**改了课表或名单必须重跑 + 重编**（`test-class-pages.mjs` 会比对）。
- **没有屏幕也能看排版**：`smart_dock.exe --shot out.bmp [--settings|--mini] [--wday 1] [--at 10:30]`、
  `random_pick.exe --shot out.bmp` —— 不建窗口，直接把卡片画成 2 倍 BMP。
  批注层另有 `smart_dock.exe --pen-test out.bmp`：起一层**不显示**的批注层、真画两笔 + 擦一下、
  存成图 —— 不需要屏幕也能确认「笔迹真的落在画布上」。
- **概述页不能关**（用户要求）：概述页右上角是「收起成侧边栏」，右键也不退；
  唯一退出口是设置页的「退出」（或那个 ×）。别「顺手」把右键改回退出。
- **随机抽选 / 作业 = 本地优先**：先找 `JinSuper.exe`（`<exe>\..\..`、同级、`%LOCALAPPDATA%\Programs`、
  安装表的 `InstallLocation`），找到就用 `--page=/class/xxx.html` 叫起来，由桌面版用**自带离线副本**
  开那一页（学校没网、.php 也不跑，但作业页的 fetch 必须同源，所以不能 file://）；
  找不到才开 exe 旁边的本地 html，最后才是网址。位图里的网址常量别再当成「第一个选择」。
- **笔 = 全屏批注层**（`dock/src/annotation.cpp`）：分层窗口 + 色键（背景涂 `RGB(1,2,3)`，
  画成这个色的地方就是透明的），笔画画在一张屏幕大小的内存位图里，脏矩形重绘；
  橡皮就是「用透明色画粗笔」。希沃白板自己的批注是 EasiNote 里的模式，**没有命令行入口**，
  外部程序唤不起来 —— 所以这层是我们画的，在任何 Windows（含希沃一体机）上都是同一个效果。
- **迷你侧边栏**：58×272 的竖条（环形剩余分钟 / 科目 / 时间 / 抽·业·笔·设 / 展开箭头），
  和大卡片是同一个窗口的两种排版，状态记在 `HKCU\Software\JinSuper\SmartDock\Min`。
- **设置存哪**：优先级 / 位置在 `HKCU\Software\JinSuper\SmartDock`；
  开机自启在 `HKCU\…\CurrentVersion\Run` 的 `JinSuperSmartDock`（只有点那个开关才写）。
- **「仅次于全屏」怎么实现**：平时 topmost；`GetForegroundWindow()` 盖满它的显示器时
  自动 `HWND_NOTOPMOST` 让位，退出全屏再顶回来（1 秒定时器里判断，不是钩子）。
- **英语听力音频包**（`desktop/build/audio-pack.nsi`）：整站 47MB 里 36MB 是 mp3，
  主安装包塞不下网盘 100MB 的单文件上限，所以音频单独一个扩展包
  （`JinSuper-811-AudioPack-<版本>.exe`，约 28MB）。它把 mp3 放进
  `<安装目录>\resources\site\class\data\english\` —— 离线副本就是那个目录，
  所以学校没网也能听。用 electron-builder 自带的 makensis 编译（不用起 electron-builder）：
  `makensis desktop/build/audio-pack.nsi`（产物落 `desktop/release/`）。
  **重装客户端会把 `resources\site` 覆盖掉**，音频包要再装一次（这条写在下载页上）。
- 发布：`dock/out/*.exe` → 把 `random_pick.exe` 改名成「随机抽选.exe」→ 和
  `随机抽选.html` 一起传网盘 → 链接填进 `/download.html`。

限制（故意的）：没有托盘图标（悬浮窗本来就不在任务栏；退出只在设置页）、不跟随活动显示器、
课表/名单是编译期快照、批注层不认「掌擦」（橡皮得自己点）、不存批注内容。

---

## 5. 发布链路

```
部署.cmd                    纯 ASCII 启动器：切目录、切 UTF-8 码页、转发参数
  └─ build/deploy-cli.mjs   菜单 / 命令行，负责交互和步骤编排
       ├─ build/build.mjs           重新生成 docs.html / docs-md.js / docs-md.css / fonts
       │                            + 作业清单（hwk/index.json、class/data/index-produce.json）
       ├─ test-render + verify      快速自检（不过就拦下发布）
       └─ build/deploy.mjs          组装 → 逐个站点上传 → 检查域名
            ├─ prep-deploy.mjs      jinsuper.rth1.xyz\ + asset\ → dist\（增量 + 清理）
            │                       （dist\.github\ 按 KEEP_ROOT 保留：那是给仓库用的 CI）
            ├─ push-github.mjs      推之前把 build\template\github\ 与 build\lib\hwk-index.mjs
            │                       复制进 dist\.github\（workflow + 它调的脚本）
            ├─ 热铁盒 CLI（Deno）    每个站点跑一次，失败自动重试 3 次
            └─ push-github.mjs      git push dist\ → GitHub Pages
```

关键点：

- **只有热铁盒站点上传成功才会推 GitHub**。有站点没传上去会以失败退出，
  免得两个平台内容对不上还以为都好了。
- **GitHub 推失败不影响热铁盒**（那边已经成功了），只提示。
- 站点清单在 `rth-sites.json`。加站点就往里加一项，`domains` 是上传后要检查的域名。
  条目可以带 `outdir`（只传那个目录，目前作业专用域名用它传 `dist-homework/`）
  和 `shell: true`（外壳站，控制台比对时跳过）。
- **推 GitHub 时会顺带两个仓库文件**：`dist\.github\workflows\hwk-index.yml` 与
  `dist\.github\scripts\hwk-index.mjs`（来自 `build\template\github\` 与 `build\lib\hwk-index.mjs`）。
  它们是给仓库的 CI 用的，热铁盒那边不会多出来（`prep-deploy` 的 EXCLUDE / KEEP_ROOT 见 §4.7）。

### 5.1 博客／文档站（p\）是怎么工作的

对外它是博客 **JinSuper 奇思妙想**（名字 / 简介 / 主域名在 `site.json` 的 `blog` 段），
内部还是那套东西：`p\docs.html` 是**静态页面 + 浏览器端渲染器**，Markdown 在浏览器里现场排版。

- `p\docs-md.js`（1.45 MB）= 打包好的渲染器（markdown-it + KaTeX + highlight.js + 插件）
- `p\docs-md.css` + `p\fonts\`（20 个 woff2）= 样式与公式字体
  （正文排版现在住在这份 CSS 里，阅读器和文章页共用，见 `build\template\docs-content.css`）
- `p\raw.php` = **云函数，别删**。热铁盒会把 `.md` 直接渲染成 HTML 再返回，
  公式源码在这一层就丢了；`raw.php` 能取到真原文，公式才完整
- 布局是「整页滚动」：左边栏与目录**嵌在页面里、不跟随滚动**（无边框、不铺底色），站点顶栏常驻在最上面；顶栏、博客首页、文章页共用同一份导航（`build/build.mjs` 的 `siteNavHtml()`），当前项：博客 / 时间线 / 标签 / 阅读器 / RSS / 百宝箱（工具站不再单列，总入口只留「百宝箱」）
- `p\index.html` = **博客首页**（构建产出）：最新几篇 + 标签筛选 + 时间线，模板在 `build\template\blog.html`；以前这里是个浏览器端写作台，已经舍弃。
  「最新」只放活稿，**时间线与标签里活稿 + `/p/archive/` 归档稿一起列**（归档条目带一枚「归档」徽标，标签栏里也有一枚「归档」可单独筛）；百宝箱首页的博客卡片指向这一页（不是阅读器）
- `p\post\` 与 `p\feed.xml` = **构建产出**：每篇文章一个独立网址（服务端渲染 + frontmatter 元数据 +
  canonical / OG / JSON-LD + 上下篇），加上 RSS。搜索引擎收录的是这一份，
  `/p/docs.html#某篇.md` 那种 hash 地址在爬虫眼里还是同一页（字段表见 `MANIFEST.md` §7.1）
- §10.1 讲了为什么改 `p\docs.html` 是错的

### 5.2 备份源码（另外一条线，和发布互不影响）

发到线上的是 `dist\`（网页产物），源码本身另有一条备份通道：

```bat
部署.cmd bakup --check     :: 先看会备份什么（不提交、不推、不打 tag）
部署.cmd bakup             :: 提交并推送（会问要不要打 tag）
部署.cmd bakup --tag v1.0.0 :: 顺手打个版本 tag 并推上去
```

- 目标仓库 **`https://github.com/JinSuperOfficial/JinSuperKitBakup.git`**（和发布用的
  `JinSuper.github.io` 不是同一个）。它和 `dist\.git` 是两份独立的仓库，别混。
- 推的是**项目根**那份 `.git` 里的**源码全量**（约 1400 个文件 / 46 MB），
  遵守项目根 `.gitignore`：`node_modules`、`dist`、`.env`、`.deploy-logs`、各种缓存都不进。
- **版本标记靠 tag**：`git push <远程> <分支>` 默认**不推 tag**，所以不打 tag 就没有，
  GitHub 的「标签」页会一直是空的。要留可回滚的版本记号就用 `--tag`（TUI 里是
  `版本 tag` 那一栏，默认 `v1.0.0`）；打的是附注 tag，推的时候单独 `git push --tags`。
  重名不覆盖，只提醒换个名字。
- **不进 `full` 管线**：`build\lib\pipeline.mjs` 里没有它，`JOB_PIPELINES`（控制台白名单）里也没有，
  所以备份失败不会影响部署，部署也不会顺手把源码推出去。
  实现上是 `build\backup-github.mjs` + `build\lib\git-backup.mjs`，
  和推 Pages 的 `push-github.mjs` + `lib\git-dist.mjs` **刻意不复用代码** ——
  两条通道的目标仓库、工作目录、排除规则都不一样，混在一起迟早误推。
- 自带 `.git` 的子目录（现在只剩 `dist\`）会被**跳过并提醒**：
  直接 `git add -A` 只会把它们记成一个 commit 号（空壳），源码等于没备份。
  要让它们真的进备份，得删掉里面的 `.git` 或声明成正经的 submodule。
  （原先的 `.agents\skills\theme-plus` 就是这种情况，已经从仓库移出去、改成 DSH 全局技能了。）

**回滚**：备份仓库里每个 tag / 提交都是完整快照，要退回去就在那儿 `git checkout <tag>`
（或 `git switch -c 旧版本 <tag>`），比在本地凭记忆改安全。

### 5.3 跨网同步（第三条线）

学校那台机器只能上 Gitee（连自己的站点、GitHub、微软都打不开），所以发布完之后还要把
`dist\` 送到学校够得着的地方，学校录的作业也要能回来。这条线**既不是发布也不是备份**：

```bat
部署.cmd sync check        :: 探通道 + 看云端版本（学校第一次用之前先跑）
部署.cmd sync push         :: 组装 dist → 写 _sync.json → 推 GitHub Pages + Gitee 镜像
部署.cmd sync pull         :: 拉收件箱（学校传上来的）→ sync\inbox\<时间戳>\
部署.cmd sync apply --write:: 按 roots 落进仓库（默认只预览）
部署.cmd sync home         :: 到家一条龙：pull → apply（确认）→ full
部署.cmd sync push --to I:\jsd-out   :: 不发网络，镜像到 U 盘目录（兜底）
```

- **实现只有一份**：`sync\lib\*.mjs`（清单、收件箱、tar.gz、通道、纯规则）。
  家里那侧是 `build\sync-cli.mjs`（`部署.cmd sync` 委托给它，和 `hwk` 一个套路），
  控制台是网页「跨网同步」面板 + `控制台.cmd sync`，桌面版是 `desktop\src\sync.js`。
  加功能三处一起动；四个入口脚本的用法列表一起改。
- **镜像**就是 `dist\` 的内容（与热铁盒 / GitHub Pages 一致），根上多一个 `_sync.json`
  （路径 → sha256）。学校那边比对清单只下变化的文件。它在 `KEEP_ROOT` 里保着，
  否则下一次组装会被 prune 掉。
- **收件箱**是 `inbox\<时间戳>\<root>.tar.gz` + `_manifest.json`（**最后写**，
  所以传到一半断线不会被当成完整的一份）。`root` 决定落到仓库哪里：
  `hwk` → `class\data\hwk\`、`site` → 网站内容、`misc` → `sync\inbox\`。
- 站点镜像走 `dist\.git` 的**第二个 remote**（`gitee`），复用 `git-dist.mjs` 那套；
  Gitee 是国内站，**显式清空代理**，别拿 GitHub 的代理去连它。
- **读写两条路不是同一条代码**：镜像（家里 → 云端）走 **git push**；收件箱（学校 → 家里）
  走 **Gitee OpenAPI v5 的 contents 接口**（`sync\lib\gitee.mjs` 的 `get/put/del/list`）。
  所以「家里 push 通了」**不等于**「学校传得上」—— 2026-10-16 就是栽在这儿：
  `put()` 里误写成 `api.stat()`（`api` 只是箭头函数），学校每次点「同步到云端」第一行就
  `TypeError`，而本地目录通道的用例全绿。现在 `build\test-sync.mjs` 用**假 fetch** 盯着这条写路径。
- 配额（Gitee 社区版）：单文件 ≤ 50MB、单仓库 ≤ 500MB；本地目录 / U 盘通道是同一套接口的
  另一个实现，**不认盘符、不自动探测可移动盘**（U 盘不常住电脑）。
- 完整说明见 **`sync\README.md`**。

---

## 6. 构建系统

`build\build.mjs` 做六件事：同步插件副本 → 预渲染 `PRE_RENDER` 里列的文档
（目前只有 `TEST.md`）→ 打 `docs-md.js` → 合并 `docs-md.css` 并拷字体 →
输出 `p\docs.html` → **生成 `p\post\` 文章页与 `p\feed.xml`**。
末尾还会跑 `add-favicon.mjs` 给全站 HTML 注入图标，并重新生成 `sitemap.xml` /
`docs\info\site-index.js`（文章条目就在这里进 sitemap）。

**为什么自己写打包器**：这个沙箱环境不允许程序创建命名管道，esbuild / rollup /
webpack 的任何 API 都要 spawn 子进程，直接 EPERM。所以 `lib\bundler.mjs` 是个
两百行的 CJS 打包器，够用且可控。

详细内容（预渲染机制、样式怎么合并、favicon/logo 怎么注入、对比度脚本怎么用）
都在 **`build\README.md`**，改构建相关的代码前先读那个。

配套脚本：

```bash
node build\audit-contrast.mjs        # 全站 WCAG 对比度审计
node build\fix-contrast.mjs --apply  # 按 4.6:1 求解并就地改（只动亮度，不动色相）
node build\make-favicon.mjs          # logo.svg → favicon.svg + apple-touch-icon.svg
```

---

## 7. Markdown 支持

渲染器支持的能力分两类：插件直接给的，和自己写的适配器补的。

**已支持**：**frontmatter**（正文顶上的头信息，渲染成元数据卡片，见 §7.1）、
CommonMark、GFM 表格/任务列表/删除线/自动链接/脚注、Emoji、上下标、
`==高亮==`、缩写、定义列表、插入删除、Ruby 注音、数学公式（`$…$` / `$$…$$` /
`\(…\)` / `\[…\]`）、代码高亮、行号（`:line-numbers`）、高亮指定行（`{1,3-5}`）、
代码组 `::: code-group`、选项卡 `::: tabs`、GitHub 告示 `> [!NOTE]`、提示框 `::: tip`、
目录 `[[toc]]`、图片尺寸/主题图、块级剧透 `>!`、行内剧透 `!!…!!`、卡片 `<card>`。

**未支持**（写了会原样显示，不会报错）：Mermaid、PlantUML、ECharts、Flowchart、
`::: layout`、`@include`、`@snippet`、`@embed`、`->对齐<-`。

**完整的逐条对照表在 `jinsuper.rth1.xyz\p\TEST.md`**（打开阅读器就能看渲染效果），
最后一节 §9 是「支持 / 不支持」速查。加新语法时请同步更新那个文件和
`build\test-render.mjs` 的断言。

### 7.1 Frontmatter（文章头信息）

文章顶上写一段 `---` 包起来的 `键: 值`，渲染器把它变成正文开头的**元数据卡片**
（标题 / 摘要 / 日期 / 作者 / 分类 / 阅读时间 / 标签，其余键原样列在下半部分）。

- 解析规则只有一份：`build\lib\markdown.cjs` 的 `parseFrontmatter()`，
  **构建期（预渲染）与浏览器端（现场渲染）走同一份**，两边排版不会走样
- 支持的 YAML 子集：标量、行内数组 `[a, b]`、块数组（`- ` 项）、一层嵌套映射、
  `>` 与 `|` 块标量、行尾 `#` 注释；文件开头是水平线（`---` 但中间没有 `键: 值`）时不会被吃掉
- `title` 写了之后，正文开头**一模一样**的 `# 标题` 会自动去掉（不然一页两个 h1）；
  没写 title 时，正文自带 h1 就不另造标题，没有 h1 才回落到清单里的名字
- `date` / `updated` / `tags` / `summary` 会进 sitemap、RSS 与 JSON-LD，字段表见 `MANIFEST.md` §7.1
- 作者默认 `JinSuper`（`site.json` 的 `blog.author`）：`author: JinSuper` 与 `author: [JinSuper, ABC]` 都收，多作者画成多枚，并分别进 RSS 的 `<dc:creator>` 与 JSON-LD
- 目录：阅读器是左边栏那份（嵌在页面里跟着滚），**文章页左侧也有一列目录**（sticky 跟随、高亮当前小节，少于两节就整块不生成、正文单列铺满）；
  三处共用 `tocEntries()` + `normalizeTocLevels()`（把层级归一成相对级别，最浅的一级 = lv-1，缩进才有层次）；想在正文开头再摆一份就写 `toc: true`
- 断言在 `build\test-render.mjs` 的「Frontmatter」一节（解析 + 渲染 + 不重复标题 + 不误吃正文）

---

## 8. 设计系统与平台硬规则

### 硬规则（平台限制，违反会出问题）

- **禁止 base64**。图标一律用文件路径或内联 SVG
- **不引用任何 CDN**，不加载外部字体。字体放在 `p\fonts\`
- 站点内的相对路径引用要能过 `verify.mjs` 的「无外链残留」检查

### 主题

分两块，别混：

**① 三张列表页**（`/index.html`、`/Skills/index.html`、`/class/index.html`）——明暗 + 主题色，
只有一份实现：**`jinsuper.rth1.xyz\lib\theme.js`**（在 `<head>` 里同步跑，属性先落到 `<html>` 上，首屏不闪）。

| 维度 | `<html>` 上的属性 | 取值 | 默认 |
|:--|:--|:--|:--|
| 明暗 | `data-appearance` | `light` / `dark` | 跟随系统（`prefers-color-scheme`） |
| 主题色 | `data-accent` | `amber` / `blue` | 暗色 = 现在的暖橘；亮色 = DeepSeek 蓝 |

- 右上角那组按钮（「跟随系统 / 亮色 / 暗色」+「跟随明暗 / 现在的颜色 / DeepSeek 蓝」）由 `theme.js`
  自己注入，**三个页面共用一份**，别在页面里再写一遍；偏好存 `localStorage`
  （`site.appearance` / `site.accent`），跨标签页同步，系统换主题时跟随项自动跟。
- 页面 CSS 里的颜色**一律走 token**：`--accent` / `--accent-rgb`（配 `rgba(var(--accent-rgb),.1)`）、
  `--tint-rgb`（白色叠加）、`--shadow-rgb` / `--overlay-rgb`（浮层）、`--glow-a..-b` / `--grad-a..-b`（背景）、
  `--tx-*` / `--sf-*` / `--bd-*`（文字 / 面 / 边框）。亮色只覆盖 `:root[data-appearance="light"]{…}` 一段。
  **再往规则里写死 `#RRGGBB` 或 `rgba(215,119,87,…)`，亮色模式就会花掉一块。**
- 蓝色取自 deepseek.com 自己的设计变量（`--ds-color-brand:#4d6bfe`，暗色用它的 `deepseek-450`）：
  暗色 `#5686FE` 对 `#0E1214` 约 6.0:1，亮色 `#3964FE` 对白底约 4.7:1，都过 4.5:1。
- 811 专区是最暖的一套（纸/OAK/橄榄），亮色基准本来就是浅色，所以它只换了 `--accent` / `--clay` / `--glow-1`，
  暗色仍然是原来的暖橘，观感没动。
- 改动前的首页留了一份：`jinsuper.rth1.xyz\web\index-bak2.html`（`web\` 里还有更早的 `bak.html`、`index.html`）。

**② 文档站**（`/p/`）——自带 **12 套配色**，默认 `obsidian`（对比度最高的一套）。定义在
`build\template\docs.html` 里，改完要重新构建。它和上面那套是两条线。

正文对比度要求 ≥ 4.5:1（WCAG AA）。改样式后用 `audit-contrast.mjs` 复查
（`node build/audit-contrast.mjs`）。**注意：「146/146 全绿」是 2026-10 的旧快照** ——
那一版脚本只扫了 146 个组合，现在扫 760 组，有 3 处历史遗留不达标（`--faint` / `--dim`
的亮色定义，在 `Skills/index.html`、`Skills/tools/tiermaker.html`、`index.html`）。
改这两处会动到桌面端的亮色视觉，所以**留着没动**；谁要清就单独开一轮，别混在响应式改造里。

### 交互约束

正文对比度 ≥ 4.5:1、悬停位移 ≤ 4px、入场动画 ≤ 700ms、反馈 ≤ 300ms、
尊重 `prefers-reduced-motion`、图标用内联 SVG 不用 emoji。

### 响应式：桌面 + 平板 + 手机（断点与规矩）

站点页面做了完整的响应式适配（重点是 `class/homework.html`）。**断点统一，只写在
各自页面 CSS 末尾一段带注释的响应式块里**：

| 档 | 宽度 | 说明 |
|:--|:--|:--|
| 桌面 | ≥ 1024px | **改造前什么样，现在就什么样，一条新规则都不许命中** |
| 平板 | 768 – 1023px | 紧凑版（通用收一档内距 / 图标） |
| 手机 | ≤ 767px | 重点适配 |
| 窄屏 | ≤ 400px | 小屏微调 |

**规矩（违反会出问题）**：

- **一律用 `@media (max-width: …)` 覆盖**，不改现有桌面规则；不许出现 `min-width` 断点
  （`build/test-responsive.mjs` 会拦）。这样桌面端天然不受影响 —— 这是「逐像素一致」的
  结构性保证，不是靠人眼。
- 颜色**一律走 token**：响应式块里不许出现写死的 `#RRGGBB` 或 `rgba(数字…)`
  （否则亮色模式会花一块；测试会拦）。
- **触摸目标 ≥ 48px**；触屏没有 hover，所以 `:hover` 与 `:active` **成对写**。
- **底部固定元素必须留 `env(safe-area-inset-bottom)`**（作业页的手机动作面板、
  听力页的迷你播放条）—— 否则 iPhone 的 home 指示条会压住控制键。
- 页面左右留白：手机 ≥16px、平板 ≥24px；正文 ≥16px（防 iOS 自动放大）。
- 表格 / 代码块在小屏**横向滚动**，不挤压、不换行。
- 不许出现 `width:100vw`（含滚动条时会带出横向滚动条）。

**作业页（`class/homework.html`）的手机端做法**（最容易被以后改坏，写清楚）：

- 顶部那四个按钮（背景 / 时光机 / 更新日志 / 更多工具）**不搬家、不复制** ——
  整条 `.head-acts` 在 ≤767px 变成**底部动作面板**（`position:fixed` 沉到底部），
  另插一枚开关（`.acts-toggle`，**是 `.head-acts` 的第一个孩子**）来控制开合。
  这样做的好处是 **Tab 顺序天然正确**（DOM 顺序就是视觉顺序），不需要用 CSS `order`
  去改视觉序（那会把键盘顺序搞乱）。开关由 JS 插进 DOM（桌面是 `display:none`）。
- 表格在手机上一列到底；条目行整行可点、命中区 ≥48px。
- 两个弹窗（更新日志 / 时光机）近全屏；它们的左日期列折到顶部、横向可滑。
- 滚动轨道在手机上加大刻度、关掉悬停标签（触屏没有 hover）。

**验收入口**：

```bash
node build/test-responsive.mjs   # 静态断言（viewport / 断点 / 安全区 / 触摸目标 / 100vw / 写死颜色 / 站外地址）
node build/audit-contrast.mjs    # 对比度（见 §8 里那条快照说明）
node build/test-dom.mjs          # jsdom 真跑页面（行为不受影响）
```

**`test-responsive.mjs` 能测什么、不能测什么**：它只钉「能从源码里查证的东西」——
恰恰也是最容易被以后改回去的那些。**真实布局（折行 / 溢出 / 遮挡）它测不了**
（jsdom 不算布局），那部分要在几个视口下**人眼对照**：
375×667 / 390×844 / 360×640 / 412×915 / 768×1024 / 1024×768 / 1440×900。
截图留档在 `docs/responsive/`（进仓库，不进 `dist`）。

**真浏览器验过了**（2026-10-16，`browser_*` 工具，浏览器在 Windows 侧走 bsk 扩展）：
390×844 / 768×1024 / 1440×900 三档都拍了图，存在 `docs/responsive/`（含 README 说明怎么补拍）。
结论：手机档表格塌成一列、科目成横幅、底部动作面板可用；桌面档四个按钮横排、
表格两列带表头、`class/index.html` 卡片列表原样 —— **桌面没被改到**。

> ⚠️ 用 `browser_*` 量的时候**必须 `emulate`（或核对页面自己打的视口日志）**，
> 别只 `resize` 窗口：Windows 窗口有最小宽度，`resize` 到 375 会被夹到约 500px，
> **767 那条断点根本不命中**，拍出来不是手机档。

**这一轮真浏览器抓出两个纯 CSS 的 bug（静态断言一条都拦不住），已修 + 已回归**，
都出在作业页手机档的「底部动作面板开关」上：

1. **`display` 没翻过来** —— 开关基础规则是 `display:none`（桌面永不显示），
   手机档漏了改回 `flex`。表现：**手机上没有任何入口能打开面板**（DOM 和 CSS 规则都在）。
2. **`transform` 成了 `position:fixed` 后代的包含块** —— 面板用
   `transform:translate3d(0, calc(100% + 14px), 0)` 滑出屏幕；开关原本是它的孩子，
   于是即使 `position:fixed` 也被钉在那条**已经移出屏幕的坐标系**里，可见面积 = 0。
   DevTools 只报 `element not visible` / `not focusable`，源码、选择器、DOM 全都正常。
   修法：开关改成面板的**兄弟**（`acts.parentNode.insertBefore(btn, acts)`）。

两条都有回归断言（`build/test-responsive.mjs` 第 13/14 条），并且**验证过它们真的会红**。
这是「只做静态断言不够」最实在的一个例子。

**还没做的**：`docs/responsive/` 目前覆盖 3 视口 × 2 页面（清单是 7 视口 × 10 页面）；
`/p/archive/*.html` 这些控制台烘的旧产物还没有新外壳，要在控制台点一次**重刷外壳**。

---

## 9. 测试

三套，都是 Node 脚本，不需要额外服务：

| 脚本 | 覆盖 | 耗时 |
|:--|:--|:--|
| `build\test-render.mjs` | 拿真实文档跑一遍渲染，逐条断言语法点 | ~10s |
| `build\verify.mjs` | 检查产物结构：脚本语法、资源存在、id 引用、无外链、favicon | ~1s |
| `build\test-dom.mjs` | jsdom 真跑页面：切换、复制按钮、搜索、主题、加文档流程 | ~1–2min |
| `build\test-pipeline.mjs` | 部署管线：步骤顺序与 id、开关映射、遇错停 / soft 步骤、上传文件规则（EXCLUDE、asset 覆盖）、`部署.cmd` 必须纯 ASCII、源码备份不混进管线 | ~4s |
| `build\test-tui.mjs` | ink TUI：用假终端渲染，验菜单 / 计划开关 / 状态页 / 执行→结果 / Ctrl+C 中止 | ~8s |
| `build\test-homework.mjs` | 作业页：811→class 改名与迁移、主页新旧两种数据、时光机多级降级（API → 生产清单 → index.json → 同源）、超时/缓存/并发、一次 5 天分页、清单生成器、控制台与 CI 的装配契约、**留言板三端降级（F8：本机 / 云端两套都跑）**（191 项）。**期望值钉在旧 `homework.json` 那一天**：以前拿「目录里最新那天」比，加一天作业就红一次 | ~14s |
| `build\test-class-pages.mjs` | 811 这一轮加的页面 **69 项**：名单 51 人与 `run.html` 逐字一致、`msg-api.php` 契约（动作/键/名单/节流/删除权/不碰系统命令）、作业页接线、报表口径（保留字/别名/拆行）、抽选的 crypto 与不重复、`tools.json` 两条 + 两个图标、sitemap 里两个新页面 | ~1s |
| `console\test\` | 控制台：文章 / 归档 / 队列 / 片段预览 / 深链接 20 条 + 预览面板 3 条 + 部署作业 9 条 + **作业数据 14 条**（一天一文件、顶目录、备份、JSON 源码、重建清单） | ~6s |
| `build\test-sync.mjs` | 跨网同步 15 条：tar.gz 往返与路径穿越、镜像清单生成/比对、收件箱上传→列出→拉取→apply（dry-run 不写仓库）、分卷读写、作业规则、四个入口脚本都有 sync；**Gitee 后端 5 条用假 fetch 测请求形状**（新文件 POST / 已存在 PUT 带 sha / del 带 sha / raw 读 / pushInbox 先 tar.gz 后 `_manifest.json`）—— 学校那条写路径只有这里覆盖得到 | ~8s |
| `console\test\` 之二 | 控制台「跨网同步」面板 5 条：5 条路由、5 个导出、面板与导航、配置不全时不白屏 | ~1s |
| `desktop\test\` | 桌面版纯逻辑 **34 条**：来源表、回落链、设置归一、URL 归属、离线服务路径/MIME、**两种模式（--app=）**、**作业本机存储（形状/基线/快照/脏标记/备份）**、**安装包硬规矩（`.nsh` 必须带 BOM、强制只给当前用户装、不许 `menuCategory`、两份快捷方式自己建）** | ~2s |

```bash
部署.cmd check        # 上面全部
npm run check         # 同上（在项目根）
npm run test:dom      # 只跑慢的那套（改了阅读器 / 模板时跑）
```

> **新增测试文件要登记**：`npm run check` / `check:desktop` 是**逐个文件列出来**跑的
> （不是 `--test 目录`，那个在这台机器上会 MODULE_NOT_FOUND）。`desktop\test\installer.test.cjs`
> 就是这么漏掉过一轮：文件在、测试也绿，但 `npm run check` 根本不跑它。
>
> 测试用的临时目录都会在 `process.on('exit')` 里删掉（以前一次 `npm run check`
> 会在 `/tmp` 留下几十个目录，分卷那份一个就 17MB）。

`deploy-cli.mjs` 的 `full` 会自动跑快的那几套，不过就拦下发布。
改动渲染器后请手动跑一遍 `test-dom`；改了控制台或 TUI 请跑 `npm run check`。

---

## 10. 地雷清单

按踩到的概率排序。这一节是本文档最值得读的部分。

### 10.1 `p\docs.html` 是构建产物，改它会被覆盖

真正要改的是 `build\template\docs.html` 和 `build\template\docs-md.css`。
下次 `node build.mjs` 会把直接改在 `p\` 里的内容冲掉。

### 10.2 证书与 DNS：`jinsuper.cn` 现在走 Cloudflare 代理

**2026-10-07 起改的，之前是「仅 DNS」，因为裸域证书的事故由这里解决。**

- 事故：热铁盒为 `jinsuper.cn` 这个站只签了 **`CN=www.jinsuper.cn`** 一张证书，
  裸域没有 SAN。而热铁盒自己的 http→https 跳转偏偏跳到裸域
  （`http://www.jinsuper.cn/x` → 301 → `https://jinsuper.cn/x`），
  于是任何 http 入口都落到一张名称不匹配的证书上：浏览器报
  `ERR_CERT_COMMON_NAME_INVALID`，爬虫记 SSL 错误。控制台那边
  「配置 HTTPS」只有「手动上传 / 删除」，没有重新签发；把域名重填一遍会被拒
  （提示「此域名已被您注册」）。
- 现在的做法：Cloudflare 里 `jinsuper.cn` 和 `www.jinsuper.cn` 两条 CNAME
  都改成**已代理**，于是边缘用 Cloudflare 的通用证书（SAN = `jinsuper.cn`
  + `*.jinsuper.cn`，自动续期）覆盖两个主机名。
- 配套设置（都在 Cloudflare 控制台，别再手动关掉）：
  - **SSL/TLS 加密模式 = 完全（Full）**。⚠️ 不能改成「完全（严格）」：
    回源时裸域依旧只有那张 www 证书，严格模式会直接 526。也不能用
    「灵活（Flexible）」——源站自己会 http→https，两条一撞就是
    ERR_TOO_MANY_REDIRECTS。
  - **始终使用 HTTPS = 开**（SSL/TLS → 边缘证书）。
  - 裸域 → www 的 301 规则本来就在（`规则` 里），现在链路是
    `http://jinsuper.cn` → 301 `https://jinsuper.cn` → 301 `https://www.jinsuper.cn`。
  - **Bot Fight 模式保持关闭**（安全性 → 设置）：开了会去挑战爬虫。
  - AI Crawl Control 没有拦 `robots.txt` 里放行的那些 Bot（实测 GPTBot /
    ClaudeBot / PerplexityBot / Google-Extended 都是 200）。
- 源站那边 `网站设置 → 首页路径` 也要看一眼：`jinsuper.cn` 这个站曾经是
  `web/index.html`，于是自定义域名首页一直是 10-01 的旧页面；已改回 `index.html`。
  （热铁盒里 `jinsuper` 和 `jinsuper.cn` 是**两个站**，两份配置互不相干。）

### 10.3 `asset\` 有两份

`jinsuper.rth1.xyz\asset\`（604 个）和项目根 `asset\`（603 个）。
603 个同名文件**内容完全一致**，站点那份只多一个 `asset\icon\logo.svg`。

`prep-deploy.mjs` 会把两边都镜像进 `dist\asset\`，项目根那份**后写入、覆盖**同名文件。
`logo.svg` 因为只存在于站点那份而保留下来。

- **`logo.svg` 的权威位置是 `jinsuper.rth1.xyz\asset\icon\logo.svg`** ——
  `make-favicon.mjs` 和 `lib\logo.mjs` 都从这个路径读
- 两份内容一旦分叉会很难查，改图标时**两边都要改**，或者干脆合并成一份
- **例外**：作业页的游戏壁纸（`asset\background\`，§4.7）**只放项目根那一份**，
  站点那份没有 —— 镜像进 `dist\asset\` 后线上路径一样是 `/asset/background/…`，
  没必要再复制一份（两份加起来就是 5.6 MB 白占地方）。
  所以现在两边的文件数不再相等，**这是故意的**，不是漏拷。

### 10.4 `部署.cmd` 必须保持纯 ASCII

cmd.exe 按「当前代码页」逐字节解码批处理文件，而且会按字节偏移回头重读。
文件里只要有非 ASCII 字符，`chcp 65001` 一执行偏移就错位，**cmd 会把某行的后半截
当命令执行**（实测中文注释真的被当成命令跑过）。

所以界面文案全在 `deploy-cli.mjs` 那边。改 `部署.cmd` 时务必保持纯 ASCII。

### 10.5 `build.mjs` 里的 `DOCS_JS` 是 `String.raw` 模板字符串

里面**不能出现反引号**，否则整个构建挂掉。写注释时注意别用 `` ` `` 包代码。
同理 `${…}` 会被当插值。

### 10.6 esbuild / rollup / webpack 在这个环境里用不了

任何 API 都要 spawn 子进程 → 命名管道被禁 → EPERM。打包器是自己写的。

### 10.7 `prep-deploy.mjs` 会删除 dist 里的旧文件

增量镜像只会新增/覆盖，所以额外加了一步 `prune()`，把源站已删除的文件从 `dist\`
清掉（否则旧的 favicon 之类会一直挂在线上）。

例外保留：`dist\.git` 整个跳过，根部的 `CNAME` / `.nojekyll` / `.gitignore` 保留。
如果以后要在 dist 根放别的手工文件，记得加进 `KEEP_ROOT`。

### 10.8 GitHub Pages 不执行 PHP

`p\raw.php` 和 `Skills\tools\hw-api.php` 在 GitHub Pages 上会被当**源文件**返回
（`text/plain`），页面得靠降级逻辑兜底。热铁盒那边才真的执行。

### 10.9 `robots.txt` / `sitemap.xml` 不再用平台变量（曾经的坑）

`robots.txt` 的 `Sitemap:` 和 `sitemap.xml` 里的 `<loc>` 现在都写**绝对地址**，
前缀取 `site.json` 的 `blog.origin`（即 `https://www.jinsuper.cn`）。

以前这两处写的是热铁盒的服务端变量 `jinsuper{$rthSuffix}`，它在自定义域名上
也照样展开成 `.rth1.xyz`。当时以为「不影响使用」，其实代价很大：**
免费域名 `*.rth1.xyz` 对搜索引擎 UA 一律回 404「您的请求可疑，已被阻止」**
（2026-10 实测 Googlebot / Bingbot / Baiduspider / 任意 `*Bot` 全是 404，
只有浏览器 UA 才 200）。于是站点地图里 35 条 URL 全指向一个抓不到的域名，
Google Search Console 的状态是「无法抓取 / 已发现的网页 0」，
`site:jinsuper.cn` 一条结果都没有。canonical 也一起指向那里，等于让搜索引擎
别收录真正能访问的 www。

换域名之后如果还有老产物（`/p/archive/**.html`），控制台点「重刷外壳」即可；
`console/lib/render.mjs` 会丢掉不属于当前 `blog.origin` 的 canonical，落回产物自己的地址。

### 10.10 中文文件名要 percent-encode

源码里引中文文件名（如 `p\idea\1.归途且慢.md`）时，URL 要逐段编码，
但 `..` 和 `.` 要保持原样。这个逻辑已经在编码函数里了，别自己拼。

### 10.11 热铁盒对非浏览器 UA 会拦

`fetch` / `Invoke-WebRequest` 默认 UA 可能拿到 403 拦截页。
要验证线上内容就带浏览器 UA（`deploy.mjs` 的域名检查已经这么做了）。

更要注意的是：**免费域名 `*.rth1.xyz` 对爬虫 UA 一律回 404**
（`<h1>错误 404</h1><p>您的请求可疑，已被阻止。</p>`），Googlebot / Bingbot /
Baiduspider / 随便什么 `*Bot` 都一样，只有浏览器 UA 才 200。所以自有域名是唯一
能被搜索引擎抓到的入口，也正因为如此 `robots.txt` / `sitemap.xml` / canonical
都写死 `https://www.jinsuper.cn`（见 §10.9）。

### 10.12 静态资源会 302 到 CDN

`/favicon.svg` 之类会跳去 `cdn.rthe.cn/cached-<hash>/jinsuper/…`。
写检查脚本时要 `redirect: 'follow'`，否则只能看到一个空的 302。

### 10.13 项目在 WSL 里，而控制台可能跑在 Windows（UNC 路径）

项目根在 WSL（`/home/<用户>/project/node`），Windows 侧的控制台是通过
`\\wsl.localhost\Ubuntu-26.04\home\...` 这个 UNC 路径访问它的。两件事会撞车：

1. **cmd.exe 不支持把 UNC 当当前目录**：它会打印
   `UNC paths are not supported. Defaulting to Windows directory.`，退到
   `C:\Windows`，于是 `--env-file=.env`、`dist/` 这些相对路径全都找不到
   （报 `node: .env: not found`）。所以 `deploy.mjs` 只在 Deno 是 `.cmd/.bat`
   包装时才经 `cmd /c` 起，真 `deno.exe` 直接起 —— 原生 exe 允许 UNC 当前目录。
2. **deno 这个 npm 包是按平台分发二进制的**（`@deno/win32-x64`、
   `@deno/linux-x64-glibc`…）。项目里同时留着两份，谁在跑就用谁：
   `build/lib/deno.mjs` 的 `findLocalDeno()` 按当前平台找，顺序是
   `@deno/<本平台>/deno(.exe)` → `node_modules/deno/deno(.exe)` → `.bin/deno(.cmd)`。
3. **git 也会拒绝干活**：UNC 路径里的仓库在 Windows 看来「不属于当前用户」，
   于是 `git add` 报 `fatal: detected dubious ownership in repository`。
   `build/lib/git-safe.mjs` 的 `safeArgs()` 给每次 git 调用加上
   `-c safe.directory=<本仓库>` 放行 —— **不用去改全局配置**
   （改全局那步每台机器都要再做一遍，还会一直留在用户配置里）。
   `git-dist.mjs` / `git-backup.mjs` / `deploy-cli.mjs` 三个入口都走这个包装。

⚠️ `deno` **没有写进 `package.json`**，所以它和 `@deno/*` 都算"外挂包"：
在根目录跑一次 `npm install` 会把它们清掉。清掉也不要紧 —— `deploy.mjs`
找不到会自动 `npm install deno` 补上，再按平台重新找。想彻底省心，就在
Windows 上装个系统 Deno（`winget install DenoLand.Deno`），脚本优先用系统的。

### 10.14 我们跑在 WSL 里：别用 `pkill -f`

**这个项目日常是在 WSL（Linux）里干活的**，不是 Windows 侧。这条本身没坑，
但它和下面这件东西组合起来会咬人 —— **已经咬过我两次**：

```bash
pkill -f "SdkManagerCli"      # ← 结果：把自己的 shell 杀了
# [killed by signal: SIGTERM]
```

原因：`pkill -f` 匹配的是**整个命令行字符串**，而 agent 起的每条命令都是
`bash -c '…… pkill -f "SdkManagerCli" ……'` —— 命令行里**字面就含这个关键字**，
正则一匹配，自己就是第一个中标的。更糟的是被杀的是外层的 bash，
于是**本次工具调用连结果都拿不到**（上面那行 `[killed by signal: SIGTERM]` 就是这么来的），
看起来像「命令莫名其妙失败了」，很容易误判成别的问题。

**正确做法：先列 PID，再按 PID 杀。**

```bash
# 借 grep 自己的方括号技巧：命令行里是 "[X]xx"，正则不匹配它自己
ps -eo pid,args | grep "[S]dkManagerCli" | awk '{print $1}' | while read p; do kill "$p"; done
```

- 拆成**两步**跑更稳：先 `ps … | grep "[关键字]"` 肉眼看一遍命中的是谁，再决定杀哪个。
- 一次性的清理尽量用 `kill <PID>`（精确），把 `pkill` / `killall` 当最后手段。
- **不要**为了绕开这个去写 `pkill -f "^/usr/bin/java.*SdkManager"`：锚不住，
  还是可能先匹配到自己那条命令行。判断依据是「这条命令行里有没有那个关键字」，不是位置。
- 同理要小心的是任何「按名字筛进程」的写法，不只是 `pkill`：`killall`、`taskkill /IM`、
  以及 `ps aux | grep xxx` 里没加方括号的裸关键字，都会把自己算进去。

顺带一条 WSL 常识（排障时用得上）：磁盘空间要看**两层**。
`df -h /` 是 WSL 虚拟磁盘**内部**的容量，和 Windows 的 C 盘不是一回事 ——
WSL2 整个虚拟机是 C 盘上的一个 `ext4.vhdx`（形如
`C:\Users\<用户>\AppData\Local\wsl\{GUID}\ext4.vhdx`），**它才占 C 盘**。
所以「WSL 里还有 900G 可用」和「C 盘只剩 2G」可以同时成立，
往 `~/` 下写大文件（SDK、缓存）短期不额外吃 C 盘，但长期会把那个 vhdx 撑大。

---

## 11. 密钥

- `RTH_API_KEY` 在项目根的 **`.env`**（已在 `.gitignore` 里）
- **这个 key 等同于账号密码**，不要提交、不要外发、不要贴进任何会被发布的文件
- 交接时请通过安全渠道单独传递，不要写在这份文档里
- GitHub 推送凭据存在 `dist\.git` 的 remote URL 里（Personal Access Token）。
  换机器时记得重新配
- 源码备份（§5.2）用**同一套** GitHub 凭据（本机 `gh auth login` 或 token）；
  它自己的 remote 在项目根 `.git\config`，那个文件也不会被提交

---

## 12. 排障

| 现象 | 原因 / 处理 |
|:--|:--|
| `npm install` 报 EPERM | npm 缓存目录在工作区外。`.npmrc` 已把 cache 指到项目内 |
| 热铁盒上传 `error reading a body from connection` | 网络抖动，`部署.cmd` 会自动重试 3 次；也可手动重跑 `部署.cmd rth` |
| 热铁盒上传卡在 `Getting current site content` 然后 `AbortError: The signal has been aborted` | CLI 内部对「列远端文件清单」有约 28 秒超时，站点有 700+ 个文件时偶尔会踩到，然后自己重试。**这不是代码问题**：网络通的时候重跑就好 `部署.cmd rth`（只上传，跳过构建）。真反复卡就先确认网络，再重试；上传是幂等的 |
| 本地预览 `EADDRINUSE` | 上次的预览还开着。`部署.cmd serve` 会直接告诉你地址；换端口用 `--port N` |
| GitHub 推送报连不上 | 需要代理。`push-github.mjs` 已内建：优先用环境变量，否则退到 `127.0.0.1:7890` |
| `部署.cmd bakup` 报「远程不是备份仓库」 | 项目根的 `origin` 被改成别的地址了。脚本**不会擅自改**你的 remote：确认要备份就 `git remote set-url origin https://github.com/JinSuperOfficial/JinSuperKitBakup.git`，要推到别处就用 git 自己来 |
| `部署.cmd bakup` 报有些文件超过 95MB | GitHub 单文件上限 100MB。把大文件加进 `.gitignore` 或改用 Git LFS（`dist\` 那种产物本来就不该进源码备份） |
| `部署.cmd bakup` 说某个子目录「不进本次备份」 | 那个目录自带 `.git`（现在只剩 `dist\`）。直接加进去只会存一个 commit 号，所以脚本跳过并提醒；要真备份就先删掉里面的 `.git`，或声明成 submodule |
| 改了文档却没生效 | 确认是发到**两个**热铁盒站点（§5）；或浏览器缓存，强刷 |
| 公式不显示 / 退化成平台渲染的样子 | `p\raw.php` 没生效，检查云函数是否还在 |
| 构建后 `p\docs.html` 里改动没了 | 你改的是产物不是模板，见 §10.1 |
| 文章页（`/p/post/…`）没生成 | 看 `sk.json` 里那一条：路径要存在；frontmatter 里 `draft / nopage / hidden` 为真会**故意**不生成。`p\post\` 下不是这一轮生成的文件会被构建清掉（改了 slug 留下的旧页面也在这里清） |
| frontmatter 的元数据卡片没出现 | 必须以文件**第一行**的 `---` 开头、单独一行的 `---` 收尾，中间至少有一个 `键: 值`；开头是水平线的正文不会被吃 |
| 文章标题/日期在阅读器和文章页不一致 | 两边都读同一个 `parseFrontmatter`；若不一致多半是浏览器缓存了旧的 `docs-md.js`（改了渲染器要重新构建，`?v` 会跟着 `ASSET_VERSION` 抬） |
| 阅读器里侧栏/目录跟着滚动 | 那是**故意的**：侧栏与目录现在是嵌入式的，随页面一起滚；常驻导航在顶栏 |
| 博客首页还是旧的写作台 | `p/index.html` 也是构建产物（模板 `build/template/blog.html`），跑一次 `node build/build.mjs` |
| 文章页正文被挤成窄窄一条 | 那一篇没有目录（少于两节），`.wrap` 要是还摆着两列网格就会把文章挤进 212px 的第一列。生成时用 `has-toc` 类决定单列 / 两列，别手改产物 |
| 时间线 / 标签里看不到归档稿 | 归档稿（`/p/archive/**.html`）由 `listArchivedPosts()` 从 `sk.json` + 成品页 head 里读出来，不进「最新」卡片；只改了归档产物而没重新构建，时间线也不会变（跑 `node build/build.mjs`） |
| 站点地图里没有文章 | `sitemap.xml` 是生成物：跑 `node build/gen-site-index.mjs`（或 `部署.cmd build`）。文章条目由 `build\lib\site-index.mjs` 调 `listPosts()` 算出来 |
| 搜索引擎收录的还是 `/p/docs.html` | 正常：先让 sitemap 上线、在 Google Search Console / Bing 站长工具里提交 `sitemap.xml`。canonical 指 `site.json` 的 `blog.origin`，换主域名要同步改这一处 |
| 作业页显示「示例清单」 | 没读到数据。作业数据在 `class\data\hwk\`（`index.json` + `hwk-<id>.json` + 内容片；旧的大文件 `homework.json` 只是备份）。老路径 `Skills\tools\data\` 已废弃 |
| 时光机说「暂时迷路了」 | 三级降级都没通：GitHub Contents API（可能被限流）、jsDelivr、同源 `./data/hwk/index.json`。刚迁完还没 `部署.cmd full` 时属正常（GitHub / CDN 上还没有 `class/data/hwk/`）；本地 `部署.cmd serve` 下会走同源兜底 |
| 老链接 `/811/homework.html` 404 | 专区目录已改名 `class`（只改路径，人看的名还叫「811 专区」）。站内引用 / 博客里的 iframe / sitemap / 站点索引都已同步；`404.html` 里已经做了 `/811/*` → `/class/*` 的前缀跳转，站外老链接会自动落到新地址 |
| GitHub Pages 404 | 去仓库 Settings → Pages 确认已启用（Source: main / root） |
| 控制台打不开 / 端口占用 | `控制台.cmd --port 8792` 换端口；同一时间只跑一个实例 |
| 控制台说「读不到预渲染核心」 | `build\node_modules` 没装：在 `build\` 里跑一次 `npm install` |
| 归档失败 | 流程里有自检：产物没写成功就把原文搬回 `/p`，不会留下「登记了但文件不在」的状态。看界面提示的原文/产物路径 |
| 阅读器里归档篇显示成源码 | 只有 **sk.json 里指向 `archive/*.html`** 的才当预渲染稿注入；手写放在别处的 `.html` 仍按源码显示 |
| 英语页（`/class/english.html`）没声音 | 音频是直接读 `/class/data/english/<单元>/<文件>.mp3`；用 `file://` 打开读不到清单，`部署.cmd serve` 或线上访问 |
| 传热铁盒报 `UNC paths are not supported` / `node: .env: not found` | 控制台在 Windows、项目在 WSL（UNC 路径），而 Deno 落在 `.cmd` 包装上。见 §10.13。最快的办法：Windows 上 `winget install DenoLand.Deno`，或改用 WSL/Linux 侧的 `./部署.sh` |
| `./部署.sh` 到最后一步「推 GitHub Pages」失败：`Invalid username or token` | `dist/.git` 的 remote 里没 token（§11 说过换机器要重配）：`git -C dist remote set-url origin https://<TOKEN>@github.com/JinSuperOfficial/JinSuper.github.io.git` |
| 推 GitHub Pages 报 `fatal: detected dubious ownership in repository at '//wsl.localhost/...'` | Windows 工具链 + WSL 里的项目（UNC）：git 认为仓库不属于当前用户。已经由 `build/lib/git-safe.mjs` 给每次调用加 `-c safe.directory=<本仓库>` 放行（见 §10.13），重跑即可 |
| 推 GitHub Pages 报 `error: open("xxx"): No such file or directory` / `unable to index file` | Windows 通过 UNC 访问 WSL 里的 dist 时，`git add` 要哈希七百多个文件，偶发一次 open 失败（**文件其实好好在着**，重跑就过）。`push-github.mjs` 现在自己重试 3 次；真失败再 `npm run deploy:prep` 重新组装 |
| 推 GitHub Pages 时满屏 `warning: in the working copy of '...', LF will be replaced by CRLF` | Windows 侧 git 默认 `core.autocrlf=true`，那只是**警告**，暂存内容不变。**不要去改 autocrlf**：dist 里 HTML 本来就是 CRLF、其它是 LF，关掉它会让所有 CRLF 文件都变成「有改动」并改写发布出去的字节，白白搞出一个巨大的 diff |
| 控制台部署面板：日志盖在作业列表上 / 整页滚不动 | 面板是满屏高度的 flex 列，子块被压扁后内容会溢出画到邻居身上。规则在 `console/web/console.css` 的「部署面板」一节：面板自己滚、子块不收缩、日志卡片固定高度 |
| 控制台写作业报「清单生成器跑不了」 | 少了 `build/lib/hwk-index.mjs`（或者站点根不对）。项目拉全、在项目根跑一次 `node build/gen-hwk-index.mjs` 看看报什么 |
| 手放了一份 `hwk-<id>.json`，页面/时光机里没有它 | 它还没进目录。跑 `node build/gen-hwk-index.mjs`（或控制台「重建清单」），`部署.cmd build` 也会自动做这一步 |
| 时光机里看不到刚写的那天 | 时光机读的是**仓库上**那份。本地 / 热铁盒走同源那两级，写了马上就能看；要 GitHub 与 CDN 也有，得 `部署.cmd full -y` 把数据推上去。CI（`hwk-index.yml`）会在收到推送后自己重建清单并提交 |
| GitHub 仓库里没跑「作业清单」这个 workflow | 它住在 **dist 仓库**（`jinsuperofficial.github.io`），不在源码备份仓库。第一次推送后去仓库的 Actions 标签页看；本地 `dist/.github/` 是 `push-github.mjs` 复制进去的，组装时会按 `KEEP_ROOT` 保留 |
| `部署.cmd hwk` / `控制台.cmd hwk` 说没这个命令 | 终端入口在 Node 里（`console/hwk-cli.mjs`）：先确认文件在、再确认参数没写错（`hwk --list`、`hwk --json`、`hwk --help`） |
| 桌面版（`desktop\`）起不来 / 打包报错 | 八成是 Electron 二进制没下下来：`node desktop\node_modules\electron\install.js`；开发机上挂了本地代理用 `JSD_PROXY=http://127.0.0.1:7890 npm start`。详见 `desktop\README.md`（§4.8） |
| 学校点「同步到云端」报上传失败，但 Gitee 明明能打开 | **先看错误原文，别急着怪网络**：写路径（`sync\lib\gitee.mjs` 的 `put/del`）只有 Gitee 后端走得到，而家里 `sync push` 走的是 git —— 「家里通」证明不了「学校通」。2026-10-16 那个 `api.stat()` → `transport.stat()` 的 TypeError 就这么活了一轮（见 §15）。复现：`node -e` 里 `createTransport(loadConfig().config)` → `pushInbox` 传个小文件 → `del` 清掉 |
| 桌面版装到了 `C:\Program Files\811 套装\JinSuper`，和用户目录那份并存 | 老毛病：模式页会读注册表记住上次选择，而 `menuCategory` 会被拼进「所有用户」安装的默认路径。1.0.1 起 `installer.nsh` 的 `customInstallMode` 强制只给当前用户装（`%LOCALAPPDATA%\Programs\JinSuper`），并且**不许再用 `menuCategory`**；机器上遗留的那份 Program Files 安装要手动卸一次（安装器启动时会弹提醒） |
| 安装完没快捷方式，或快捷方式名变乱码 | `.nsh` 的 **UTF-8 BOM 被编辑器/写文件工具吃掉了**：NSIS 靠 BOM 认 Unicode，少了不报错、只出乱码。`desktop\test\installer.test.cjs` 盯着这一条 |
| 作业页测试突然红一片（科目数 / 条目数对不上） | 站点新加了一天作业，而测试原来拿「最新那天」当期望值。现在期望值钉在旧 `homework.json` 那一天（`LEGACY_NAME` / `serveFile` 里的固定索引），再加作业也不会红 |
| 要出新安装包 / 看它在哪打的 | GitHub Actions：`gh workflow run desktop-win.yml --repo JinSuperOfficial/JinSuperKitBakup`，产物名 `JinSuper-811-win-x64`（Windows runner 原生命中 NSIS；Linux/WSL 侧没 wine 打不出卸载器）。打完 `7z t` 验一遍，再 `node desktop\build\upload-release.mjs --bakup-tag <源码tag>` 传到两个 Release |

---

## 13. 文档索引

| 文件 | 内容 |
|:--|:--|
| `AGENTS.md` | **项目级约定**：硬规则 + UI 圆角规范（按 `theme-plus` 全局技能的 `references/circle_angle.md`） |
| `MANIFEST.md` | **清单规范**：加工具只改 json、字段表、三条硬规则、校验命令 |
| `build\README.md` | **构建系统详解**：打包器、预渲染、样式合并、对比度脚本、图标生成、部署细节 |
| `desktop\README.md` | **桌面版（Electron）**：来源与回落规则、两个 WebContentsView 的窗口结构、离线副本、打包与快捷键、安装位置规则；要点见 §4.8 |
| `desktop\build\installer.nsh` + `desktop\test\installer.test.cjs` | **811 套装的安装规矩**：两条快捷方式、强制只给当前用户装、`.nsh` 必须带 BOM；规矩被测试盯着，别绕过去改 |
| `sync\README.md` | **跨网同步**：Gitee 通道怎么建、四个入口命令、镜像与收件箱格式、配额、U 盘兜底、备案那项选项、排障表；要点见 §5.3 |
| `console\lib\store.mjs` / `api.mjs` / `render.mjs` | **发布控制台**的实现（sk.json 保形读写、归档流程、预渲染器与「重刷外壳」、接口）；用法见 §4.5 |
| `console\lib\hwk.mjs` / `console\hwk-cli.mjs` | **作业数据读写**：网页面板与终端入口共用这一份（写一天、顶目录、备份、重建清单）；数据格式见 §4.7 |
| `build\lib\hwk-index.mjs` / `build\gen-hwk-index.mjs` | **作业清单生成**：`hwk\index.json` + `class\data\index-produce.json`；GitHub Actions 里跑的是它的拷贝，见 §4.7 |
| `jinsuper.rth1.xyz\p\TEST.md` | **Markdown 语法逐条对照稿** + 支持/不支持速查表 |
| `jinsuper.rth1.xyz\p\blog.md` | **写作指南**：怎么加一篇文章、frontmatter 字段、构建产出什么（站点上也能读） |
| `build\template\blog.html` | **博客首页模板**（`p/index.html` 是产物）：最新卡片 / 标签筛选 / 时间线 |
| `jinsuper.rth1.xyz\site.json` | 站点目录 + **博客身份**（`blog` 段：标题 / 简介 / 主域名） |
| `jinsuper.rth1.xyz\class\data\hwk-log\index.json` | **作业页更新日志目录**（每条日志同目录下一个 json；只增不改，见 §4.7） |
| `asset\background\` | **作业页游戏壁纸**（`mc\<宽x高>\wallpaper.png` + `ut.png`，见 §4.7） |
| `rth-sites.json` | 要发布的站点清单 |
| `部署.cmd --help` / `控制台.cmd` | 部署命令与选项（含 `sync` 跨网同步）/ 启动本地控制台 |
| `.Skills\retiehe-web\SKILL.md` | 热铁盒平台参考资料 |
| `F:\@AI\skills\theme-plus\` | 主题相关参考资料（**DSH 全局技能，不在本仓库**；原先在 `.agents\skills\theme-plus`） |

---

## 14. 交接检查清单

- [ ] 拿到 `.env`（RTH_API_KEY），放到项目根
- [ ] 确认 `部署.cmd status` 各项都是 ✓
- [ ] 确认能打开三个域名
- [ ] 跑一次 `部署.cmd check`（= `npm run check`），确认 §9 那张表**全绿**
      （作业页 116 项、桌面 34 条、同步 15 条、控制台 54 条，外加管线 / TUI / 渲染 / DOM 各若干）
- [ ] 双击 `控制台.cmd`，确认能起在 127.0.0.1:8791，且 `dist\` 里没有 `console\`
- [ ] 在 `sk.json` 加一篇测试文档，跑一次 `部署.cmd full -y`，确认两个热铁盒站点都更新
- [ ] 处理 §10.2 的裸域证书问题
- [ ] 决定 §10.3 的两份 `asset\` 要不要合并
- [ ] 确认 GitHub 推送凭据（`dist\.git` 的 remote）可用，或重新配置
- [ ] 确认备份通道可用：`部署.cmd bakup --check` 能列出文件，`部署.cmd bakup` 能推到 `JinSuperKitBakup`
- [x] `theme-plus` 已移出仓库、改成 DSH 全局技能（`F:\@AI\skills\theme-plus\`），源码备份不再受它拖累

---

## 15. 最近这一轮：811 套装 1.0.1 + 学校上传修复（2026-10-16）

一句话：**作业发布了、桌面版出了 1.0.1、学校那台「同步到云端」上传失败的真凶找到了**
（跟网络无关），顺手把「安装位置会漂」和「回归测试太脆」两个隐患一起修了。

### 15.1 交付物

| 东西 | 在哪 |
|:--|:--|
| 安装版 `JinSuper-811-Setup-1.0.1.exe`（126,284,573 B · sha256 `e3f13da7…c56923a9`） | Release `JinSuper.github.io@desktop-v1.0.1` 与 `JinSuperKitBakup@v1.7.1`；U 盘 `I:\811-latest-setup.exe`；仓库根 `desktop\release\` |
| 免安装版 `JinSuper-1.0.1-portable.exe`（126,045,921 B · `c22a5389…73715259`） | 同上，U 盘 `I:\811-latest-portable.exe` |
| 源码快照 | 备份仓库 tag **v1.7.1**（commit 153ac00） |
| 作业数据 | `class\data\hwk\hwk-n261017.json`（10-17，社会那栏加了「背诵道德与法治第二单元知识点（周一要默写）」）+ 重建的两个清单；热铁盒 / GitHub Pages / Gitee 镜像三处都已上线 |
| CI 构建记录 | run **38872148122**（`desktop-win.yml`，Windows runner；唯一失败的是 post-cache 步骤，无害） |

打包顺序（Linux/WSL 侧打不出 NSIS —— 要 wine 先烘卸载器，所以正式包一律走 Actions）：

```bash
JINS_NO_TERM=1 ./部署.sh bakup -y --tag v1.7.1 --tag-message "…"    # 先推源码：CI 只从仓库取代码
gh workflow run desktop-win.yml --repo JinSuperOfficial/JinSuperKitBakup
gh run download <run-id> -n JinSuper-811-win-x64 -D <目录>          # 下下来先 7z t + sha256 验一遍
node desktop/build/upload-release.mjs --bakup-tag v1.7.1           # 传两个 Release
```

> 在 WSL 里跑 `部署.sh` 一定要带 `JINS_NO_TERM=1`：不带的话它看 `DISPLAY` 有值，
> 会自己弹一个图形终端去干活（屏幕上闪窗口，还看不到输出）。

### 15.2 修了什么

1. **Gitee 写路径 `api.stat` → `transport.stat`**（`sync\lib\gitee.mjs`）：`api` 只是箭头函数，
   所以 `put()` / `del()` 第一行就 `TypeError` —— 这就是学校「同步到云端」失败的**唯一原因**，
   和 Gitee 通不通无关（浏览器能打开 Gitee 也没用）。验证方式：拿真令牌、真 Gitee 跑
   `pushInbox → listInbox → del` 全通；并补了 5 条**假 fetch** 用例 —— 本地目录通道的用例
   永远覆盖不到这条后端，这是教训本身。
2. **安装位置固定**：`desktop\build\installer.nsh` 加 `customInstallMode` 宏（强制
   `$isForceCurrentInstall`）→ 不再弹「给谁装」那一页、不要管理员权限、固定装到
   `%LOCALAPPDATA%\Programs\JinSuper`；`desktop\package.json` 去掉 `menuCategory`
   （它就是 `C:\Program Files\811 套装\JinSuper` 那层目录的来源）。另加 `customInit`：
   机器上还有「所有用户」装的旧版就先弹一条提醒让先卸掉。
3. **测试加固**：新增 `desktop\test\installer.test.cjs`（`.nsh` 必须带 BOM、必须强制当前用户、
   不许 `menuCategory`、两份快捷方式自己建）；`build\test-homework.mjs` 的期望值改成钉在
   旧 `homework.json` 那一天（以前拿「目录里最新那天」比，站点**每加一天作业就红 9 项**）。

`npm run check`：作业页 **116/116**，其余四套全过；桌面 **34/34**；同步 **15/15**。

### 15.3 学校那台怎么用

1. 装 `I:\811-latest-setup.exe`（不需要管理员）。
2. 打开「作业编辑器」→ 点 **「重试队列（N 天待同步）」** → 之前传失败的会补传
   （失败的作业一直躺在 `%APPDATA%\JinSuper\sync\queue\`，**没丢**）。
3. 家里：`部署.cmd sync pull` → `sync apply --write` → `部署.cmd full`。

数据目录和安装目录无关：`%APPDATA%\JinSuper`（作业 / 设置 / 离线副本 / 队列都在这，卸载也不删）。
同一个 exe 两种模式（看 `--app=`）：`班级百宝箱`（浏览站点）与 `作业编辑器`（离线录作业，先写本机）。

### 15.4 这一轮留下的待办与实话

- ⚠️ **令牌是明文**：`desktop\build\sync-config.json` 要打包进安装包（学校那台得能离线用），
  仓库根 `.env` 也一样（已 gitignore + chmod 600）。它是「**可撤销**」而不是「不可读」——
  要更严就再加一层 DPAPI / AES 包装，**现在没有**。
- 机器上遗留的 `C:\Program Files\811 套装\JinSuper`（老配置装的）要手动卸一次；
  「设置 → 应用」里能看到两个条目就是它。
- 学校那台的实际安装目录还没确认：`C:\Users\seewo\JinSuper` **不是**我们任何一条默认路径
  （程序默认 `%LOCALAPPDATA%\Programs\JinSuper`，数据 `%APPDATA%\JinSuper`）。
  那个文件夹里若只有 `JinSuper.exe` + `resources\`，就是手工拷贝/手选目录装出来的
  「绿色版」——**换成 1.0.1 的安装包**最省事。
- `desktop\release\` 里留着 1.0.0 的两个 exe 和 `JinSuper-Setup-1.0.0.exe`（Release 上都有），
  想省地方可以删；`win-unpacked\` / `linux-unpacked\` / `*.nsis.7z` 是构建中间物（约 807MB），
  2026-10-16 已删，要重来就跑 `npm run dist:win`。
- 缓存清理（2026-10-16，共约 **2.8GB**）：`/tmp` 1.1G → 7M、`F:\@Project\@temp\jsd-build` 998MB、
  `desktop\release\` 构建中间物 807MB。留在原地的「有用缓存」：`~/.cache/electron` 388M
  （Electron 二进制）、`~/.npm/_cacache` 344M（npm）、`~/.cache/electron-builder` 20M（NSIS 等）。
  顺手给所有测试加了临时目录清理钩子，跑测试不再往 `/tmp` 里堆东西。

---

## 16. 这一轮：作业页三件套 + 作业专用域名 + 桌面 1.1.0（2026-11-06）

### 16.1 交付物

- 作业页 `class/homework.html`：DeepSeek 蓝色极简外观、单栏/双栏布局、一键截图（2 倍 PNG）。
- 作业专用域名 `https://homework.jinsuper.cn/`：外壳页（iframe 主站作业页），独立站点、只发 3 个文件。
- 桌面版 **1.1.0**：作业编辑器加「应用」按钮（写进内置站点副本 + 重建清单）。
- 安装包：`JinSuper-811-Setup-1.1.0.exe`。

### 16.2 测试

- `build/test-homework.mjs`：116 → **160** 项（F1–F7：默认状态、记住偏好、URL 参数、
  按钮切换、截图降级、皮肤对比度、布局/截图 CSS 形状）。
- `build/test-deploy-sites.mjs`（新，30 项）：站点清单、外壳目录组装幂等、外壳页本身、四条接线、
  `--outdir` 必须是相对路径（绝对路径会被热铁盒 CLI 直接拒）。
- `desktop/test/hwk-apply.test.cjs`（新，6 项）：复制/清单/幂等/不删除/失败上报/打包资源。
- `build/test-responsive.mjs`：外壳模板也纳入 viewport 检查。

### 16.3 实话

- **截图不是像素级拷屏**：Chromium 封了 `foreignObject` 那条路（canvas 会被污染），
  现在是 Canvas 2D 按当前外观重画正文 —— 正文、颜色、勾选都对得上，但排版是"分享卡片"。
- **外壳站依赖主站可达**：iframe 指向 `www.jinsuper.cn`；主站挂了，作业域名会显示浏览器错误页。
- 本机验证用 Windows Chrome（headless）走 CDP；这台机器的无代理 Chrome 连不上 www.jinsuper.cn
  （`ERR_HTTP2_PROTOCOL_ERROR`，WSL 里的 curl 正常、桌面版 Electron 走系统代理也能开），
  所以"外壳 + iframe"的组合页面是用**本地副本**验的，线上那次只做了 curl 级检查。

---

## 17. 这一轮：留言板 + 报表 + 抽选 + 「提功能清单」（2026-11-07）

### 17.1 交付物

- **作业留言板**（§4.10）：`class/data/msg-api.php`（PHP 云函数 + KV）、`class/data/roster.json`、
  作业页底部一块（选名字 → 写 → 按当天归档；金旭 + 口令可删）。
- **作业报表** `/class/report.html`（§4.11）：各科天数 / 条数 / 每周分布 / 找科目。
- **随机抽选** `/class/random.html`（§4.11）：`crypto` 随机、1–6 人、不重复、手画签筒 SVG。
- 两张卡片进 `class/tools.json`（`chart` / `draw` 两个新图标在 `lib/manifest.js`）。
- `cad.html`（**仓库根目录，不进站点**）：提功能用的清单页 —— 勾选 + 每项备注 → 生成 JSON。
  以后提功能走它，规矩写进 `AGENTS.md` 的「提功能先走升级清单」。

### 17.2 测试

- `build/test-homework.mjs`：160 → **191** 项（新增 F8 / F8b / F8c：留言板标记与 CSS、
  本机模式（.php 不是 JSON → localStorage → 删留言要口令）、云端模式（POST body 与回填））。
  `boot()` 的 `fetchPlan` 现在也收到 `opt`，所以能断言 POST 的请求体。
- `build/test-class-pages.mjs`（新，**69 项**）：名单一致、PHP 契约、三处接线、报表口径、
  抽选随机源、清单与图标、sitemap。
- `build/test-responsive.mjs`：两个新页面纳入 viewport / 移动断点 / 无 `100vw` 检查。
- 安卓离线副本清单补了 `class/report.html` / `class/random.html` / `class/data/roster.json`
  （0.85MB / 27 个文件），`sync-site-assets --check` 绿。

### 17.3 实话

- **PHP 没在本机跑过**（这台机器没有 PHP）：接口形状靠静态断言 + jsdom 两端模拟，
  真正的 KV 行为只有热铁盒上才验证得到。**上线后先自己发一条、删一条**。
- **GitHub Pages 上留言只在本机**：`.php` 会被当源码返回，页面按设计降级，
  但这也意味着「同一个班在不同网址看到的留言不是一份」。
  android/desktop 的离线副本同理（本地服务对 `.php` 一律 404）。
- **`hwk-n261023.json` 里有个手误键 `Union: "复习"`**：作业页会把它当一科画一行，报表也会统计它。
  数据在 `class/data/hwk/` 里，改数据不是我该擅自动的 —— 你确认后我把这个键并回「社会」或删掉。
- 报表只统计到「条数」，不含完成率（理由见 §4.11）；想看完成率得在作业页本机看。
- 顺手修了两处上一轮留下的过期断言：`build/test-pipeline.mjs` 的白名单没跟上
  `hwksync` 管线与它的 `from/out/force/noShot/noDeploy` 开关（`npm run check` 因此变红）；
  Android 离线副本（`android/app/src/main/assets/site|hwk-ui`）重新 `sync-site-assets.mjs` 同步。

---

## 18. 这一轮：智慧悬浮窗 + 随机抽选 + 下载页 + 桌面 1.2.0（2026-11-07）

### 18.1 交付物

- **`dock/`**（C++，静态编译）：`smart_dock.exe`（当前课 / 下节课 / 北京时间 / 三个按钮 /
  开机自启 / 显示优先级）、`random_pick.exe`、`随机抽选.html`（生成物）。
  源码 + `build.cmd` + `gen-data.mjs` + `gen-html.mjs` + 两个图标（`.svg` → `.ico`）。
- **`/class/pick.html`**：随机抽选的网页版（单文件、名单内嵌，双击也能用）。
- **`/download.html`**：下载页 —— Windows 安装版（123 云盘）、免安装三件（123 云盘 + 蓝奏云盘
  密码 1234）、网页版入口；811 工具箱页脚加了「下载客户端」。
- **桌面版 1.2.0**：把两个 exe 打进 `resources/bin/`，安装时多一条
  「智慧悬浮窗」快捷方式（桌面 + 开始菜单）。
- `site.json` 的 `extraUrls` 加了下载页与网页版（否则它们不进 sitemap）。

### 18.2 桌面 1.2.0 安装包（这一版的坑值得记一笔）

安装包已经打出来了（`JinSuper-811-Setup-1.2.0.exe`，126,559,717 B，含
`resources\bin\smart_dock.exe` + 「智慧悬浮窗」快捷方式）。但它在**这台机器上**连着失败 6 次：

```
Internal compiler error #12345: error creating mmap the size of 114014706 / 142385515
```

- 不是脚本 / NSIS 模板的问题：`compression` 改过、`nsis.useZip` 试过、`--prepackaged` 试过、
  用本地 `electronDist` 绕开 electron 下载也试过，**全都倒在最后一个 exe 组装**那步。
- 真因是**系统提交内存（commit）不够**：21GB 虚拟内存已用 18.5GB、只剩约 2.4GB，
  NSIS（32 位）映射那块 110–142MB 的成品数据失败。把占内存的程序关掉
  （free physical 2.1GB → 5.5GB、free virtual 2.4GB → 4.2GB）之后，同一条命令**一次通过**。
- 顺带记两条环境坑：① Windows 侧 `npm ci` 偶发 `ENOTEMPTY`（Defender 锁文件）会留下
  **残缺的 node_modules**（`ajv/dist/vocabularies/validation/pattern.js`、
  `app-builder-lib/templates/nsis/*` 都缺过）—— 报错是莫名其妙找模块，重装对应包即可；
  ② `electron-builder` 打包时会去 GitHub 下 electron zip，网络抽风就 `fetch failed`，
  可以手动下 `electron-v44.7.2-win32-x64.zip` 解压后 `--config.electronDist=<目录>` 指过去。

### 18.3 测试

- `build/test-class-pages.mjs`：69 → **98** 项。新增第 8 节：`data_gen.h` 与
  roster / classtable 逐项比对、`build.cmd` 纯 ASCII + CRLF + 静态链接参数、
  两个 `.ico` 与 `.rc`、网页版名单内嵌且不 fetch、下载页两个链接与 `rel=noopener`、
  sitemap 两条、`.gitignore` 排除 `dock/out`。
- `desktop/test/installer.test.cjs`：6 → 7 条（新增「智慧悬浮窗快捷方式指向
  `resources\bin\smart_dock.exe`，桌面 / 开始菜单各一条」）。

### 18.4 实话

- **没有在这台机器上真点过窗口**：用 `--shot` 把两种卡片、上课中 / 周末两种状态画成图看排版，
  再跑了一次「启动 2 秒确认没崩」。**真机交互（拖动、置顶让位、开机自启）要你自己点一遍**。
- 安装包**没有在这台机器上装一遍**（装完会多一条快捷方式、还会往 `%LOCALAPPDATA%` 写东西）：
  只验到「打出来 + `resources\bin` 里两个 exe 都在 + NSIS 脚本里两条快捷方式都在（有测试钉住）」。
- **两个 exe 是 x64 + Windows 10/11 起**：`SetProcessDpiAwarenessContext` 用的是动态取址，
  老系统会退回系统 DPI（不炸，但不锐）。
- 悬浮窗的课表是**编译期快照**，改了 `classtable.html` 必须重编译，不会自动跟。
- 安装包里那条第三条快捷方式指向 `resources\bin\smart_dock.exe`；
  如果你把安装目录挪走，快捷方式就失效（NSIS 的常规行为，不是这一版特有的问题）。

---

## 19. 这一轮：听力音频拆成扩展包 + 桌面报表/时光机的离线行为（2026-11-07 晚）

### 19.1 干了什么

- **主安装包瘦身**：`extraResources` 的站点副本排除 `class/data/english/**`（36MB mp3，
  压缩比 ~1:1，正是它把安装包顶过 100MB）。1.2.1 = **约 90MB**，落在网盘免费额度内。
- **音频单独成包**：`desktop/build/audio-pack.nsi` → `JinSuper-811-AudioPack-1.0.0.exe`
  （约 28MB）。它自己在卸装表里找「811 套装」的 `InstallLocation`，把 mp3 放进
  `<安装目录>\resources\site\class\data\english\`，并写一条独立的卸载项。
- 下载页多了「英语听力音频包」一张卡（123 云盘 / 蓝奏云 + 密码），安装版卡片标 1.2.1 / 约 90MB。
- 测试：`installer.test.cjs` 6 → **8 条**（audio 被排除、audio-pack.nsi 带 BOM 且目标路径对）。

### 19.2 桌面版的报表 / 时光机，离线时读哪里（用户问的）

- **作业报表** `/class/report.html`：纯同源 `fetch('./data/hwk/index.json')` + 每份
  `hwk-*.json`。离线副本里有整个 `class/data/hwk/`，所以**完全走本地、零网络**。
- **时光机**：来源顺序是 GitHub API（超时 3s）→ CDN 生产清单 → CDN index.json →
  **同源生产清单 `./data/index-produce.json`** → **同源 `./data/hwk/index.json`**。
  桌面版离线时前三个都会失败/超时（各 3 秒），最后落到**本地那份** ——
  功能是通的，但**开窗会先等几秒**。想让它秒开，得把「先本地后网络」做成一个开关
  （会动到 `test-homework.mjs` 里「先 GitHub API」的断言），这一轮没动。

### 19.3 实话

- 音频包**装完不会自动通知客户端**：它只是把文件放进目录，页面下次打开就能读到。
  卸载时会把整个 `class/data/english` 删掉（那是它自己的东西）。
- 音频包也跟着 `resources\site` 走，**重装客户端会丢**，要再装一次。
- 两个包都没在这台机器上真装过（只验到编译成功 + 产物在 + 路径/注册表项在脚本里）。

---

## 20. 这一轮：金旭的号（登录 + 跨设备同步）+ 悬浮窗 1.1.0（笔 / 迷你条 / 本地优先）（2026-11-07 深夜）

用户一口气提了五件事，这一轮全部落地：

| 要的 | 落在哪 |
|:--|:--|
| 网页版加「金旭的号」：token 登录、左上角头像、跨设备同步 | `class/data/account-api.php` + `lib/account.js/.css`，四张 811 页面引入 |
| 悬浮窗的「随机抽选 / 作业」为什么开网页？学校连不上 | `dock/src/smart_dock.cpp` 的 `OpenPage()`：本地优先；桌面版加了 `--page=` |
| 悬浮窗概述页不允许关闭，只有设置里能关 | 概述页右上角改成「收起」，右键/ESC 都不退，退出只在设置页 |
| 支持小侧边栏（像截图那种竖条） | 悬浮窗的迷你模式（58×272），`--shot --mini` 可出图 |
| 加一支笔，按一下就打开希沃一体机的批注 | `dock/src/annotation.cpp`：自带全屏批注层（希沃的批注没有命令行入口） |

### 20.1 「金旭的号」怎么工作

- **只有金旭一个号**：`ACCOUNT = '金旭'`、`ADMIN_TOKEN = '114514'`（和留言板删留言同一个口令），
  **服务端校验**，前端 JS / CSS 里一个字都没有 —— `build/test-account.mjs` 会盯着这条
  （写注释里也不行，这轮就抓到过一次自己写进注释的 token）。
- 动作就四个：`ping` / `login`（第一次登录 = 注册）/ `load` / `save`。KV 库 `hw_acc`，
  键 `a-<md5 前 10 位>`，值里**不存 token**；一份状态上限 60000 字节，写入 3 秒节流。
- 同步口径写死在客户端：`{v:1, done:{'2026-11-07':['a1b2c3', …]}, prefs:{'hw.skin':'deepseek'}, at}`。
  打勾键本来就是 `hw:<日期>:<条目哈希>`，上云时按日期收起来，比一条一条小一个量级；
  `MAX_IDS = 400`（云端最多留 400 天），离 65535 的值上限很远。
- **只增不减**：两边取并集，「取消打勾」不会传到别的设备 —— 面板上写了这句，
  想改就得先想清楚「谁删的、什么时候删的」，别顺手加个 union 完事。
- 落点：作业页 `.head-top` 最前、811 工具箱标题栏（红绿灯后）、报表/抽选的「回 811 工具箱」前，
  都没有就贴视口左上角；面板用 `position:fixed` 读 chip 的位置摆，绕开父元素的 `overflow:hidden`。
- 降级：探不到接口（GitHub Pages 把 .php 当源码、桌面/安卓离线副本 404、断网）就只写一行
  「这台设备连不上账号服务」，本地打勾照旧 —— 和留言板同一套思路，不弹错误框。

### 20.2 悬浮窗 1.1.0

- **本地优先**：`FindAppExe()` 依次找 `<exe>\..\..\JinSuper.exe`（安装布局）、同级、
  `%LOCALAPPDATA%\Programs\JinSuper\JinSuper.exe`、HKCU/HKLM 卸装表的 `InstallLocation`
  （中文名不算数，只认「目录里真有 JinSuper.exe」的那条）；找到就 `JinSuper.exe --page=/class/xxx.html`。
  桌面版新增 `--page=<站内路径>`（`desktop/src/modes.js` 的 `pageFromArgv`）：
  启动时用它当起始页，第二个实例带着它就把现有窗口导过去。
  为什么不能直接 file://：作业页要同源 `fetch` 作业清单，`file://` 下会被 CORS 拦掉。
- **概述页不能关**：右上角「×」→「收起成侧边栏」；右键在概述页不再退出，在设置页 = 返回概述；
  ESC 同理。退出口只剩设置页的「退出」/那个 ×。
- **迷你侧边栏**：环形（还剩多少分钟，`Arc` + `AD_CLOCKWISE` 画）+ 科目 + 时间 + 四个方按钮（抽/业/笔/设）
  + 展开箭头；`Min` 记在注册表，收起时右边缘不动。
- **笔**：全屏分层窗口（`WS_EX_LAYERED` + `LWA_COLORKEY`，色键 `RGB(1,2,3)`），
  笔画进一张屏幕大小的内存位图，只重绘脏矩形；橡皮 = 用色键画粗笔；工具栏「清空 / 橡皮 / 关闭」，
  右键 / ESC 退出。**希沃的批注**是 EasiNote 里的模式，没有命令行入口、外部唤不起来，
  所以这层是我们自己的 —— 好处是任何机器（含希沃一体机）都一样能用，不依赖它装没装白板。

### 20.3 测试

- 新增 `build/test-account.mjs`（**47 条**）：PHP 契约（白名单 / token 只在服务端 / 体积上限 /
  节流）、四张页面都引了 `lib/account.*`、**前端文件里不许出现 token**、
  用 jsdom 真跑一遍 `lib/account.js`：已登录时并集合并且回写、未登录不打请求、token 错有提示、
  fetch 全挂时降级不崩。
- `desktop/test/modes.test.cjs` 6 → **9 条**：`--page=` 只认站内路径（`..` / 带参数 / 空都回 null）、
  `main.js` 真的用了它。
- 悬浮窗没法单测，所以给了两条自检：`--shot --mini`（排版）与 `--pen-test`（批注层真能画）。

### 20.4 上线时踩到的两个真问题（都写进测试了）

1. **热铁盒会给请求再转义一层引号**（等于 magic_quotes）。客户端把状态序列化成**字符串**
   塞进 `data` 字段，服务端收到的是 `{\"v\":1,…}`，`json_decode` 永远失败
   （错误信息是「data 解析不了」，看着像客户端发错了，其实是平台转义）。
   现在规定 **`data` 只收对象**（服务端自己 `json_encode`，跟平台转义无关）——
   `build/test-account.mjs` 里有一条钉住「前端发的是对象不是字符串」。
2. **PHP 的 `{}` 与 `[]`**：`json_decode(…, true)` 把 `{}` 变成空数组，再 encode 就成了 `[]`，
   于是 `{"done":{}}` 往返一次变 `{"done":[]}`。现在两处都治了：存之前把 `done`/`prefs`
   的空数组换成 `stdClass`；回包时 `data` 那一截直接拼存着的 JSON 原文，不再 decode→encode。

顺带：改这个 PHP 时把 `auth()` 留了两份，线上直接 **500**（PHP 不允许重复声明函数）。
这台机器没有 php 二进制、跑不了 `php -l`，所以测试里加了两条静态检查：
**没有重复的函数声明** + **花括号配平**（先抹掉字符串字面量再数）。

### 20.5 实话

- **希沃的批注唤不起来**：它的批注是 EasiNote 内部模式，没有公开命令行参数。这轮给的是
  自己画的一层（能写、能擦、能清空），不是点开希沃白板那个批注。真要那个，得在希沃里点。
- 批注层**不认掌擦**（橡皮要自己点），也不保存内容，关掉就没了。
- 登录态里的 token 是明文存在 `localStorage`（这台机器上的东西都能看到它）——
  和「口令 114514 不藏」是同一个取舍；换设备在新设备上登一次即可。
- 两个安装包 / 两个 exe 都只验到「编译成功 + 自检图 + 打包内容对」，**没在这台机器上真装过**。

## 21. 悬浮窗 2.0：排队 / 时间语义 / 托盘（只有意见稿）

> 这一轮**没改代码**。设计、原型、代价、待拍板的点全在仓库根目录的 `意见书.html`
> （单文件、无外链，双击就能看；和 `cad.html` 一样不进站点）。这一节只记查到的事实
> 和为什么这么定，免得下次从头问一遍。

### 21.1 叮铃开饭系统（昆阳三中）的接口

- 地址 `http://10.132.14.62:2026/`，是**本地测试部署**（`Server: Apache/2.4.39 + PHP 7.3.4`，
  `version 1.5`）。学校那台机器能不能访问它，要现场确认（同网段、别被防火墙挡）。
- `GET /api/classes` → 全校 38 个班：`id / name / floor / account / password / status / queueOrder / isTop`
- `GET /api/batch-schedule/lunch` 与 `/dinner` → `batch1Time / batch2Time` + 每层的分组
- `GET /api/settings` → `schoolName / title / version / eventSeq / serverTime`
- `GET /api/announcement` → 公告；`GET /api/events?since=N` → 页面用的 1.5 秒事件轮询
- 状态四色：`white` 未排队 / `orange` 排队中（`queueOrder` 是队号）/ `green` 已叫号（可以去食堂）/
  `red` 已进入食堂；`isTop` = 队首（界面加红框）。公告原文：「叫号（变绿）才能去食堂排队」
- **811 = 八11班**（`id 24`、三楼、账号 `cls36`）：午饭三楼第 2 批 11:47，晚饭三楼第 1 批 17:00。
  批次每月会换，所以窗口时间要从 `batch-schedule` 现算，不能写死
- ⚠️ 这个接口把 38 个班的 `account` / `password` **明文**返回，而且口令是同一个弱口令 ——
  同一局域网里谁都能拿到全校班级账号。意见书里建议学校删字段 / 换口令 / 管理端加来源限制。
  我们自己落盘时必须删掉这两个字段（见 21.5）

### 21.2 显示规则覆盖在课表之上，不改 data_gen.h

课表把中午 11:45–12:40 记成一整块「午间 · 休息」，傍晚 17:00–17:45 是一块「晚间 · 休息」，
18:00 之后才是「晚自习一/二/三」。用户要的 12:20 / 17:25 是块内的切口，所以做成**显示层**：

| 时段 | 显示 | 响铃 |
|:--|:--|:--|
| 11:45–12:20 | 午休 | — |
| 12:20–12:40 | 午自修 | 12:20 一次 |
| 12:40–13:20 | 照课表（社会 / 英语 …） | — |
| 17:00–17:25 | 晚饭 | — |
| 17:25–17:45 | 晚自修 | 17:25 一次 |
| 17:45–18:00 | 晚读（`kind=2` 只显示短标签） | — |

**别去改 `classtable.html`**：`gen-data.mjs` 从它生成 `data_gen.h`，网页也在读它，改一处三处歪。

### 21.3 三条设计约束（用户明确要求，别改回去）

1. **默认顶栏**：贴屏幕上沿一条，占左上角一小段（高约 36–44px、宽约屏宽 1/3–1/2，**按屏幕分辨率现算，别照抄示意图**）；
   两侧工具条区 / 底部任务栏 / 右半边不碰。老师会因为「挡课件」把它关掉（2026-11-10 已发生一次），
   所以默认优先级也要从「置顶」改成「**次于全屏**」，全屏课件自动让位。
2. **改位置先问一次**：第一次运行、第一次切形态时弹一条细确认条（「放这里可以吗」），
   记住后不再问；「恢复默认位置」放设置页。
3. 开机自启默认**顶栏**（Run 项带 `--top`）。
4. 排队要在**顶栏 / 侧栏 / 概述卡三处**都显示（用户要求）。侧栏那条 16px 药丸在分隔线下面，高度 272 → 288。
5. 概述页不能关；设置页也不许关 —— 只留「最小化到托盘」，真退出在托盘右键（托盘里只响叫号）。
   ⚠️ 托盘和「模拟模式 / `dinner\` 快照」这两件**不进对外文档**（意见书、投标书都不写），
   但需求本身还在，别顺手删掉。

### 21.4 升级包：可以，但还没做

整包 98MB（装完 332MB），其中 Electron 主体 245.9MB、站点副本 9.8MB / 740 文件、
`app.asar` 160KB、悬浮窗 331KB。这次真正变的只有悬浮窗，所以：

- **组件补丁包**（推荐主线）：覆盖式 NSIS，读注册表里的安装位置 + 比对版本，只换变了的文件，
  2MB 上下。**额外好处**：不像整包那样整体覆盖 `resources\site`，听力音频不用重装
- **Electron blockmap 差量**：`electron-updater` + `latest.yml`，1–10MB，要一个静态更新地址，
  学校网络不一定通、没签名会被 SmartScreen 提醒
- **只换悬浮窗**：331KB 的 exe 打个 zip，0.15MB

### 21.5 模拟模式与快照（未实施，且**不写进对外文档**）

「模拟」开着 = 只读本地快照回放；关着 = 连真机，并把每次变化落盘到
`%APPDATA%\jinsuper-desktop\dinner\`（和作业那份 `hwk\` 同级）。

- **不能放站点目录**（`class/data/dinner`）：`部署.cmd full` 会把整个站点目录传上公网，
  38 个班的排队快照就成了公开文件
- 每接口每天一个 json，内容去重、5 分钟一条、留 30 天；落盘前删 `account` / `password`
- 只读 GET，20 秒一次（饭点前后 2 小时之外 5 分钟一次）

### 21.6 给老师的投标书

**两个版本**：网页 `投标书.html`（仓库根目录，和 `意见书.html` 同一套视觉、单文件、可打印；**12 节 + 附**，含一体机示意图、一天的时间线、四件事对照表、一页速查）+ 桌面 `投标书.docx`（简版，3 页）。
docx 由 **`build/make-bid-docx.py`** 生成（python3 + python-docx，`python3 build/make-bid-docx.py [输出路径]`），要改就改脚本重跑，别手改 docx。
口径：**完全介绍 SmartDock 的用法**（老师还不知道这是什么东西），
删掉托盘、数据收集、明文口令这些内部细节；用词不用术语（不写 Electron / NSIS / token）。
结构：一句话 → 长什么样 / 待哪儿（顶栏·侧栏·概述卡）→ 能看到什么 → 四个按钮 → 三步用法 →
为什么不会挡课件 → 不会动学校的东西（站点所有页面原样保留）→ 需要老师点头的三件事 → 交付与维护 → 常见问题。

### 21.7 第一批已落地（1.2.0-rc）

`dock/src` 里已经写了：顶栏（默认，左上/右上，尺寸按屏宽算，`--top` 自检）、
侧栏改图标 + 16px 排队药丸（高 288）、概述卡缩字号防溢出 + 饭点排队带、午休/午自修/晚饭/晚自修
显示覆盖 + 12:20/17:25 各响一次（内存合成 WAV，注册表按日期去重）、排队客户端（WinHTTP，只读，
20 秒一次，`src/queue.cpp`）、首次运行「放这里可以吗」（记住 / 换个角）。
自检：`--shot out.bmp --top --queue`、`--mini`、`--at 12:25 --wday 1`、`--at 17:50 --wday 1`、`--ask`。
**还没做**：托盘（设置里那个「退出」仍在）、安装包、"收成 6px 细条"（顶栏右端那个「—」现在只是收成侧栏）。

## 22. 这一轮：站点页脚组件化 + 用户协议页（2026-11-14）

### 22.1 交付物

- **页脚模板** `build/template/footer.html`：四栏站点导航 + 版权行，就是个能直接打开的预览页；
  真正被取走的是 `@footer:start` / `@footer:end` 之间那块。
- **页脚样式** `jinsuper.rth1.xyz/lib/footer.css`：不写死颜色，靠 token 桥接
  （`--ink` / `--ink-soft|--dim` / `--line` / `--line-soft` / `--foot-text` / `--sans`），
  纸感、DeepSeek 蓝、明暗都自动跟随；带 767 / 420 断点、`prefers-reduced-motion`、打印样式。
- **组装器** `build/gen-footer.mjs` + `build/lib/footer.mjs`（唯一实现）：
  写进页面那对标记之间；内容没变不写盘；`--check` 给 `npm run check` 用。
- **装机清单** `build/footer-pages.json`：`pages`（手写页面）/ `generated`（构建生成物）/ `skip`（不装 + 原因）。
  站点里新出现一个 html 三边都没登记 → `--check` 报错，逼着做一次「装 / 不装」的决定。
- **接入组装**：`build/prep-deploy.mjs` 在镜像进 `dist/` **之前**先跑一次 gen-footer；
  `build/build.mjs` 写 `p/index.html` / `p/docs.html` 时直接注入同一份。
- **用户协议** `jinsuper.rth1.xyz/docs/terms.html`：DeepSeek 蓝极简（和作业页 deepseek 皮肤同一套 token）。
- `site.json` 的 `extraUrls` 加了 `/docs/terms.html`；页脚版权行链到它。

### 22.2 为什么写进源码，而不是只写 `dist/`

桌面版（`extraResources` 拷 `jinsuper.rth1.xyz/`）和安卓离线副本（`android/tools/sync-site-assets.mjs`
从站点源码拷）都**直接读源码**，本地预览服务也是服务源码。只写 dist 的话，这三处都没有页脚。
写源码 = 三端一致，代价是「页脚是生成物」这条规矩要写进 AGENTS.md。

### 22.3 装与不装

- **装（20 个手写页 + 2 个生成物）**：首页 / 404 / 下载 / 811 六个正文页 / 工具站 / Skills 的 5 个工具与
  3 个 idea 页 / `docs/info` / `p/index.html` / `p/docs.html` / 协议页。
- **不装（都在 `footer-pages.json` 的 skip 里写了原因）**：
  `class/function.html`（全屏 Plot 应用）、`Skills/tools/htmlview.html`（全屏编辑器）——
  两者 `body{overflow:hidden}`，塞进去会被裁掉；
  `class/pick.html`（单文件网页版：要能从 `file://` 离线打开，`test-class-pages` 钉着「全文不许出现外站链接」）；
  `old/`、`web/`、`p/archive/`、`p/post/`（文章外壳自带博客页脚）、碎片页与空文件。

### 22.4 以后要改页脚

改 `build/template/footer.html`（或 `lib/footer.css`）→ 跑 `node build/gen-footer.mjs`
（组装时 `prep-deploy` 也会自动跑）→ 所有页面里那一段一起更新。**别去改页面里生成出来的那份。**
`npm run check` 里的 `gen-footer --check` 会在「改了模板忘了跑」时直接失败。

### 22.5 协议页的几个设计决定

- 820px 正文列（和作业页 `.page` 同宽）；标题用无衬线大字，前言用衬线（像一段「引用」）。
- 右侧一条**条款轨**：按 `<section data-clause>` 生成 9 枚刻度 + 当前条款高亮，呼应作业页那条自绘滚动条；
  ≤1023px 收起。顶部 2px 阅读进度。
- 「条款速查」是**静态 HTML**（无 JS 也能跳），轨、进度、当前条款由脚本按 DOM 生成 —— 加一节只需加一个 `<section>`。
- 打印：隐藏顶栏 / 条款轨 / 速查，白底黑字，`mailto:` 链接把地址打出来。

### 22.6 测试与踩到的东西

- 新增 `build/test-footer.mjs`（11 项，已登记进 `npm run check`）：模板只有一对标记、四栏 / 版权 / 协议链接、
  坏链已修、样式表不写死颜色、装机清单全覆盖、每页与模板逐字一致、样式引用带内容哈希、幂等。
- `test-responsive.mjs`：把 `docs/terms.html` 纳入断言；**外链检查改成只看「会发起请求的标签」**
  （script/link/img/iframe/source/video/audio + CSS `url()`），`<a href>` 这一类导航链接不再误报。
- `verify.mjs`：本地资源解析支持站内绝对路径 `/lib/…`（以前只按 `p/` 解析），并剥掉 `?v=`。
- 安卓离线副本会因此「过期」：改完站点要跑一次 `node android/tools/sync-site-assets.mjs`。
- 线上那份页脚的 `https://jinsuper{$rthSuffix}` 是没渲染的占位符（坏链），导入时改成了 `https://jinsuper.cn`。

### 22.7 页脚是怎么从线上拉回来的（备查）

热铁盒 CLI 没有下载命令，但它部署时用的那个后端接口会**连同文本文件正文**一起返回：
`GET https://api-overseas.retiehe.com/backend/host/site/content?domain=<站>&username=<用户>`
（`Authorization: Bearer $RTH_API_KEY`，用户名先问 `/api-key-v2/verification`）。
`deno` 起个脚本读 `.env` 就能把线上文件全取回来 —— 只读，别在这条路上写。
当时线上 `jinsuper.cn` 比本地多三个文件：`class/mega-footer.css`、`class/homework-ui.css`、`class/homework-ui.js`；
页脚只出现在线上 `class/homework.html` 里（本地那份没有）。

### 22.8 还没做的

- 线上 `homework.html` 的 `homework-ui.css/js`（顶部导航 + 菜单）**没有**合进本地，属于另一件事。
- `class/index.html` 窗口里那条 `.foot` 小导航（百宝箱首页 / 工具站 / 文档站 / 下载客户端）和站点页脚并存，
  没删：它属于窗口内部的设计，删不删等用户定。


## 23. 这一轮：悬浮窗 2.0（四形态 / 改大小 / 画笔三模式 / 演示模式）+ 作业编辑器 DeepSeek 风（2026-11-16）

### 23.1 悬浮窗 2.0：`dock/src`（产物 `smart_dock.exe` 2.0.0）

- **四种形态**（设置里四选一，托盘右键也能切，注册表 `Lay`）：
  0 顶栏（默认）/ 1 侧栏 58×288 / 2 概述卡 / 3 左上角小球（只显示一圈进度）。
  顶栏右端「—」→ 小球，小球点一下 → 顶栏；侧栏箭头 → 概述卡。
  **原来的「6px 细条」不做了**：用户这轮要的是小球（`HIT_BALL` 取代 `HIT_STRIP`）。
- **改大小**：概述卡拖右下角、侧栏 / 顶栏拖右边缘（`HIT_GRIP` + 手动拖拽循环，不走非客户区）。
  实现只有一处：`ui::SetUiScale()` 把比例乘进 `Dp()`（字体缓存跟着重建），
  所以排版、字号、圆角一起缩；70%–180%，注册表 `Size` / 顶栏 `TopPct`。
  自检：`--shot x.bmp --size 70|120|180`。
- **顶栏圆形进度**：和侧栏同一套 `DrawRing()`（28–30px，中间是分钟数），
  取代原来那行「剩余 N min」；**课间也倒计时**：`NowInfo` 新增 `onBreak / breakRemainMin / breakFrac`，
  由「上一节的 end → 下一节的 start」算，超过 90 分钟不算课间（那是午饭 / 放学那种整块休息）。
  概述卡同步显示「距上课 N min」。
- **画笔三模式**（注册表 `Pen`，默认 2）：0 关闭 / 1 屏幕笔 / 2 SeewoPen 五指捏合。
  五指捏合 = `pen.cpp` 的 `InjectTouchInput` 注入五点（张开→收拢→抬起，约 140ms，点在光标那台显示器的
  工作区中心，避免点到自己）；注入失败自动退回屏幕笔。`--pinch-test out.txt` 只探测能不能注入，
  **不真的捏**（怕影响老师正在用的窗口）。
- **演示模式** `--demo`：`seewo.cpp` 只读扫 HKCU/HKLM 里带 seewo / easinote / 希沃 / 视睿 的键
  （含 Classes / App Paths / 三份卸载表 / Services），导到
  `%APPDATA%\jinsuper-desktop\hwk\seewo_application_reg\`（index.txt + 每个键一份可读 txt）。
  30394 那台机器上就是用户要的 `C:\Users\30394\AppData\Roaming\…`。开发机上实测扫到 5 处
  （Seewo / ProjectionBoardTool / easinote 类 / iseewo.plugin）。
- 设置页重排：形态 4 格 + 画笔 3 格 + 优先级 3 格 + 两行说明 + 返回 / 最小化到托盘（高 312）。
  设置页的「×」只回概述 —— 概述和设置都不许关（用户要求），真退出在托盘右键。
- **编出来是能编的**：这台 WSL 里通过 `cmd.exe` 调 Windows 的 MinGW 跑 `dock\build.cmd`
  （脚本自己拷到 `%TEMP%` 再编），编译通过；所有界面截图都是 `--shot` 出的 2 倍图。

### 23.2 作业编辑器（`desktop/src/ui/hwk`）：DeepSeek 风 + 不显示同步状态

- `hwk.css` 整份重写：token 抄作业页 `data-hw-skin="deepseek"` 那套（暗色版），
  平（去纸边、去投影）、净（留白、细线、字距收紧）、蓝（`--accent:#4D6BFE`，文字用 `--accent-text:#8AA2FF`）。
  桌面版整套界面固定暗色，所以这边是「DeepSeek 暗」而不是作业页默认的亮色。
- **不显示是否已经同步**（用户要求）：右栏去掉「· 待同步」和 dirty 高亮，
  计数只留「N 天」；保存提示只写「已保存到本地」；队列按钮改成「重试上传队列」；
  同步成功只写「已提交到云端收件箱（N 个文件）」。内部 `state.dirty` 还在用（保存 / 应用流程），只是不显示。
- 安卓那份编辑器界面是生成物：改了这里要跑 `node android/tools/sync-site-assets.mjs`。
- 这一轮的界面截图（2 倍图）在 `docs/dock-2.0/`：四种形态 + 设置页 + 编辑器。

### 23.3 还没做的 / 要现场验的

- 五指捏合到底唤不唤得动希沃的笔：开发机不是希沃，只验到「能注入五点触摸」。
  真机不行的话，拿 `--demo` 导出的注册表条目找它的组件 / 手势入口。
- 组件补丁包（只换悬浮窗）还没做，方案见 §21.4。
- **桌面版安装包已经重打了**：`JinSuper-811-Setup-1.4.0.exe`（`desktop` 版本 1.3.0 → 1.4.0，
  带新的 `resources\bin\smart_dock.exe` 2.0.0 + 新的作业编辑器 + `sync-config.json`）。
  98,156,626 字节（93.6 MiB）——**在用户要求的 100MB 以内**。构建细节见下。

### 23.4 安装包是怎么在这台机器上打出来的（备查）

仓库在 WSL，Windows 那边只挂了只读盘，所以：把 `desktop` / `jinsuper.rth1.xyz` / `dock\out` /
`build\lib` / `sync\lib` / `.env` / `sync.json` robocopy 到 `%TEMP%\js811`，在 Windows 上
`npm install` + `electron-builder --win nsis --x64`，产物再拷回 F 盘。

踩到的两个坑：

- **`make-sync-config` 缺 `sync.json` 就不带令牌**（会打印「还没配好同步」但不失败）——
  这次得把仓库根的 `sync.json` 也拷过去，才会写出 `desktop/build/sync-config.json`。
- **electron-builder 会去 GitHub 拉 Electron 和 SHASUMS，卡在 `packaging` 十几分钟**：
  这台机器上 `%LOCALAPPDATA%\electron\Cache` 里明明有 `electron-v44.7.2-win32-x64.zip`，
  它却反复新建 `electron-download-*` 临时目录（`SHASUMS256.txt` 是 0 字节）。
  解法：把那个 zip 解到 `desktop/node_modules/electron/dist`（再写 `path.txt` = `electron.exe`），
  然后 `electron-builder ... -c.electronDist=node_modules/electron/dist` —— 直接「using custom
  unpacked Electron distribution」，不再联网。

---

## 24. 这一轮：常用内容预设重构 + 桌面 1.7.1（2026-12-08）

### 24.1 修了什么

- **名师面对面 / 精彩练习都显示作业本**：`TEMPLATES` 初始化时只按 `kind` 建 `blankState`，
  没把模板自己的 `book` 带进去。现在 `blankState(kind, book)` / `stateFromPreset` 都保留书名，
  并加了 `hwk-editor.test.cjs` 回归。
- **解析放宽**：不再要求「书名 + 卷次 + P + 页码」严格相邻。先摘括号备注，再分别解析
  卷次 / 页码 / 小题；`P` 可省、`-P` 可有、`P12 - P14`、`（八上）/（九上）` 在书名后或行尾都认，
  作业本也支持小题。输出仍是规整的一行（宽进严出）。
- **预设字段**：科目 `语文…地理/自定义/无`（只作标签）、卷次 `①/②/A/B/自定义/无`、
  每个模板的「允许括号备注」勾选 + 输入、作业本小题。
- **自定义 `%字母` 填空**：模板里 `%p` / `%e` 会在弹窗生成 `p=[] / e=[]`，没填完不能插入；
  填入后替换成实际值（例：`作业本P%p - P%e` → `作业本P12 - P14`）。

### 24.2 1.7.1 安装包（Security Update）

- `JinSuper-811-Setup-1.7.1.exe`，**100,379,283 字节（95.7 MiB）**，
  SHA256 `cb0f9bde74bd9be191e5479f8427baaa1e241aa15f448d2b303deac369059f88`；
  这一版额外修了「行首列表编号」：`1.作业本` / `1.  作业本` / `（1）作业本` 都能剥掉编号再解析，
  不是已知内容的 `1. 数学卷子两张` 仍原样保留。
- 位置：`F:\@AI\Productions\`、`C:\Users\30394\Desktop\`、`desktop\release\`。
- 包内 `resources\site` 已是新的 `random.html/random-stage.*`、`homework.html?v=3`、`hwk-markup.js`；
  `resources\bin` 里是新的 `smart_dock.exe`（`b99b13ef…`）与 `random_pick.exe`（`2d22c67a…`）；
  `app.asar` 里的编辑器 `hwk.js/format.js/presets.js` 与仓库逐字一致。
- 构建仍走 §23.4 的 F 盘 staging + `-c.electronDist=node_modules/electron/dist`；
  7za 用 `F:\@temp\7za-wrap\wrap.exe`（`-mmt=1 -ms=off`）绕开内存失败。

# dock/ · 811 的两个 Windows 小工具

> 这是仓库里**唯一一份 C++ 源码**，产物不进站点（`prep-deploy` 只镜像
> `jinsuper.rth1.xyz/`），发到网盘给人下载。

## 是什么

| 产物 | 干什么 |
|:--|:--|
| `smart_dock.exe` | **智慧悬浮窗 2.0.0**：四种形态（概述卡 / 58px 侧栏 / 顶栏 / 左上角小球），都能拖边缘改大小；当前科目 + 环形剩余分钟 / 下节课 / 北京时间 / 排队；四个按钮「随机抽选 / 作业 / 笔 / 设置」；设置里选形态、画笔功能（关闭 / 屏幕笔 / **五指捏合（默认）**）、显示优先级、开机自启；退出在托盘右键 |
| `random_pick.exe` | **随机抽选（启动器）**：优先打开同目录的 `随机抽选.html`（大屏舞台）；找不到那份 html 才退回自带的 280×206 小窗 |
| `随机抽选.html` | **大屏抽选**（单文件、名单内嵌、双击就开）：动态光束 / 极光 / 粒子 / 冲击波、逐字揭晓、全屏、1–6 人、不重复；站点上那份是 `/class/pick.html`，两边逐字一致，都由 `gen-html.mjs` 从 `class/random-stage.css` + `class/random-stage.js` 内联生成 |

## 大屏抽选（`random-stage`）

站点版 `/class/random.html` 和单文件版共用同一份舞台：

```
jinsuper.rth1.xyz/class/random-stage.css   舞台样式（暗色 token / 光束 / 粒子层 / 响应式）
jinsuper.rth1.xyz/class/random-stage.js    抽签规则 + 舞台 DOM + 全屏 / 键盘 / 粒子
            ↓ dock/gen-html.mjs 原样内联
jinsuper.rth1.xyz/class/pick.html           站点单文件版
dock/out/随机抽选.html                       发布用单文件版
```

- 大屏操作：空格 / 回车抽一次，`F` 全屏，`R` 重置；手机底部是大按钮，触摸目标 ≥46px。
- 抽签规则仍是 `crypto.getRandomValues` + 拒绝采样 + Fisher–Yates；「不重复」记在
  `localStorage['pick.drawn']`。
- `prefers-reduced-motion: reduce` 时停光束、不画粒子、名字直接出现（也不摇签）。

两个 exe 都是 **MinGW-w64 编译的 C++ 静态链接程序**：

```
g++ -std=c++17 -DUNICODE -D_UNICODE -municode -mwindows -O2 -s
    -static -static-libgcc -static-libstdc++ …
```

`-static` + `-static-libgcc` + `-static-libstdc++` ⇒ 除了 Windows 自带的 DLL
（kernel32 / user32 / gdi32 / shell32 / advapi32 / bcrypt）以外**不依赖任何运行库**：
没有 .NET、没有 VC++ Redist、没有 MinGW 的 `libstdc++-6.dll`。拷过去双击就能跑。

## 四种形态（设置里四选一，托盘右键也能切）

| 形态 | 长什么样 | 收起 / 展开 |
|:--|:--|:--|
| 概述卡 | 300×168（饭点 212），大卡片 + 四个按钮 | 右上角箭头 → 侧栏 |
| 侧栏 | 58×288 竖条：环形进度 + 4 枚图标 + 排队药丸 | 底部箭头 → 概述卡 |
| 顶栏（默认） | 屏幕左上（或右上）一条：环形进度 + 科目 + 下节课 + 排队 + 四个图标 | 右端「—」→ 左上角小球 |
| 小球 | 64px 圆球贴在左上角，只显示一圈进度 + 中间分钟数 | 点一下 → 顶栏 |

- **课间也算倒计时**：两节课之间（比如 08:45–09:10）环形进度和数字都是「距上课还有几分钟」，
  科目位置显示「课间」；概述卡上是「距上课 N min」。
- **改大小**：概述卡拖右下角、侧栏 / 顶栏拖右边缘；整套排版（含字号、圆角）按比例缩，
  70%–180%，记在注册表 `Size` / `TopPct`，重启还在。
- 注册表 `Lay`：0 顶栏（默认）/ 1 侧栏 / 2 概述卡 / 3 小球。

## 怎么编译

在 Windows 上（不是 WSL）：

```bat
dock\build.cmd          :: 两个 exe 出到 dock\out\
dock\build.cmd clean    :: 先清掉 out\
```

要求：

- **MinGW-w64 g++ 15+ 和 windres 在 PATH 上**（这台机器是 `C:\Program Files\mingw64\bin`）
- Node（用来重新生成 `src\data_gen.h`；没有就沿用仓库里那份，会提示）

脚本里为什么要先 `xcopy` 到 `%TEMP%`：仓库在 WSL 里，g++ 打不开
`\\wsl.localhost\…` 这种路径（报 `Invalid argument`），所以「拷过去 → 编译 → 拷回来」。

> `build.cmd` 必须是 **CRLF 换行 + 纯 ASCII**。LF 换行会让 cmd 按字节偏移读错行
> （实测会把 `windres` 读成 `'NDRES'`），中文注释也会在某些代码页下被解释成命令。

## 数据是编译期塞进去的

课程表和名单都**不是**运行时读文件，而是 `gen-data.mjs` 生成的 `src/data_gen.h`：

```
node dock/gen-data.mjs
```

- 课程表 ← `jinsuper.rth1.xyz/class/classtable.html` 的 `NORMAL.rows`
  （`{ label, time:'08:00–08:45', cells:['数学|张新新', …] }`，`cells` 的下标 = 周一到周五）
- 名单 ← `jinsuper.rth1.xyz/class/data/roster.json`（51 人，和网页版留言板/抽选共用）

中文字符串一律输出成 `L"\u6570\u5B66"` 转义 ⇒ 源文件保持纯 ASCII，
不受编译器/控制台代码页影响（不然换台机器就是乱码）。

**改了课表或名单 → 重跑 `gen-data.mjs` + 重新编译**，否则 exe 里还是旧数据。
`build/test-class-pages.mjs` 会比对 `data_gen.h` 和这两处源头，对不上就红。

## 没有屏幕也要看排版：`--shot`

```
smart_dock.exe --shot C:\temp\a.bmp [--settings | --rail | --top | --ball | --ask] [--size 120]
                 [--wday 1] [--at 10:30] [--queue]
smart_dock.exe --pen-test C:\temp\pen.bmp
smart_dock.exe --pinch-test C:\temp\pinch.txt
smart_dock.exe --demo
random_pick.exe --shot C:\temp\b.bmp
```

不建窗口，把卡片直接画进一张 **2 倍图**（内部把 DPI 假装成 192），存成 BMP。
`--wday/--at` 是给「当前科目」那几行做状态检查用的（周末 / 上课中 / 两节课之间）。
`--rail`（旧名 `--mini`）出侧栏，`--ball` 出小球，`--size 120` 出一版 120% 大小。
`--pinch-test` 只探测「这台机器能不能注入五点触摸」，**不会真的捏**（怕影响正在用的窗口），
结果写进那个文本文件；`--demo` 见下一节。

`--pen-test` 是批注层的自检：起一层**不显示**的批注层、真画两笔 + 擦一下，存成
320×200 的小图 —— 这台机器没有屏幕也能确认「笔迹真的落在画布上」。

这一轮所有界面截图都是这么出的 —— 免得为了看一眼排版，窗口在别人屏幕上闪。

## 「随机抽选 / 作业」为什么先找本地

学校那台机器连不上 `jinsuper.cn`（没备案），所以这两个按钮默认**不开网址**。
`OpenPage()` 的顺序是：

1. 找 `JinSuper.exe`：`<exe>\..\..\JinSuper.exe`（安装布局 `resources\bin`）、同目录、
   `%LOCALAPPDATA%\Programs\JinSuper\JinSuper.exe`、最后扫 HKCU / HKLM 卸装表的
   `InstallLocation`（只认「目录里真有 JinSuper.exe」的那条，同名的别的软件不算）；
   找到就跑 `JinSuper.exe --page=/class/xxx.html`，由桌面版用**自带离线副本**打开那一页
2. 找不到就开 exe 旁边的本地 html（`随机抽选.html` / `class\homework.html`）
3. 都没有才退到网址（回家、有网的时候）

**为什么不直接 `file://` 打开作业页**：作业页要同源 `fetch` 作业清单，
`file://` 下会被 CORS 拦掉；桌面版的本地服务（`http://127.0.0.1`）才是对的路子。

## 「笔」有三种，默认是五指捏合（SeewoPen）

设置里的「画笔功能」：

| 值 | 名字 | 按「笔」会做什么 |
|:--|:--|:--|
| 0 | 关闭 | 什么都不做（画笔图标留着，表示这一项存在） |
| 1 | 屏幕笔 | 打开 `annotation.cpp` 里自己画的全屏批注层 |
| 2 | 五指捏合 · 默认 | **InjectTouchInput 注入一次真的五点触摸**：五点张开 → 收拢 → 抬起，约 140ms。希沃一体机认这个手势唤笔；注入不了（没触摸屏 / 被策略挡）就自动退回屏幕笔，按钮不会是死的 |

为什么不是直接调希沃的笔：希沃白板（EasiNote）的批注是它的内部模式，**没有命令行入口**，
外部程序唤不起来。所以「SeewoPen」走的是「替老师捏一下」这条路；`屏幕笔` 是兜底：

这里是 `annotation.cpp` 自己画的一层：

- 全屏 + 置顶 + 透明（`WS_EX_LAYERED` + `LWA_COLORKEY`，色键 `RGB(1,2,3)`），
  画成这个色的地方就是透明的；
- 笔画画进一张屏幕大小的内存位图，只重绘脏矩形，写字不闪；
- 橡皮 = 用色键画一支粗笔（擦掉的地方正好回到透明）；
- 工具栏「清空 / 橡皮 / 关闭」在右上角，右键 / `ESC` 退出。

好处是任何 Windows（含希沃一体机）都是一样的效果，不依赖它装没装白板；
代价是不认「掌擦」、不保存内容。

## 设置项存在哪

| 设置 | 位置 |
|:--|:--|
| 显示形态 + 大小 + 顶栏宽度 + 窗口位置 | `HKCU\Software\JinSuper\SmartDock`（`Lay` / `Size` / `TopPct` / `X` / `Y` / `Corner` / `Ask`） |
| 画笔功能 | 同一处，`Pen`（0 关闭 / 1 屏幕笔 / 2 五指捏合） |
| 显示优先级 | 同一处，`Prio`（0 置顶 / 1 仅次于全屏 / 2 普通） |
| 开机自启 | `HKCU\Software\Microsoft\Windows\CurrentVersion\Run` 的 `JinSuperSmartDock` |
| 响铃去重 | 同一处，`Rung<日期>_<时段>`（12:20 / 17:25 各一次） |

「仅次于全屏」的实现：平时保持 topmost；`GetForegroundWindow()` 盖满它所在显示器的
工作区时（游戏 / 全屏视频）自动 `HWND_NOTOPMOST` 让位，退出全屏再顶上来。
判断在 1 秒的定时器里做，不是钩子 —— 这点开销可以接受。

## 发布

```
dock\out\smart_dock.exe       → 同名
dock\out\random_pick.exe      → 改名成「随机抽选.exe」
dock\out\随机抽选.html         → 同名
```

三个一起传到 123 云盘 / 蓝奏云盘，链接写在站点的 `/download.html`。

## 演示模式：把希沃相关的注册表条目导出来

```
smart_dock.exe --demo
```

启动时扫一遍本机注册表（**只读，不改任何一处**），把名字或安装信息带
`seewo` / `easinote` / `希沃` / `视睿` 的键导成可读文本：

```
%APPDATA%\jinsuper-desktop\hwk\seewo_application_reg\
  index.txt                 这次扫到什么（时间 + 目录 + 清单）
  HKLM_SOFTWARE_Seewo.txt   命中键的完整内容（值名 + 类型 + 内容）
  ...                       Classes / App Paths / 卸载表 / 服务 各一份
```

为什么有它：要接希沃的笔（五指捏合 / 它自己的组件），得先知道这台一体机上装了哪些希沃组件、
注册在哪儿。输出目录和桌面版的作业数据是同一个（`hwk\` 旁边新开一个子目录），
30394 那台机器上就正好是用户要的
`C:\Users\30394\AppData\Roaming\jinsuper-desktop\hwk\seewo_application_reg\`。

## 已知限制（故意的，不是忘了）

- **概述页和设置页都不能关**（用户要求）：设置里只有「最小化到托盘」，真退出在托盘右键；
  `ESC` / 右键在设置页 = 返回概述，在概述页什么都不做
- **不跟随活动显示器**：位置记的是绝对坐标，换显示器掉到屏幕外会回到默认位置
- **课表/名单是编译期快照**：不会自动跟站点更新，要重新编译（见上）
- **只有点「开机自启」才碰 Run 键**，其余设置都在 `HKCU\Software\JinSuper\SmartDock`；
  卸载说明写在 `download.html` 里
- **五指捏合能不能唤出希沃的笔，要在希沃一体机上肉眼看**：注入的是标准五点触摸，
  但这台开发机没有希沃，验证不了最后那一步（`--pinch-test` 只能证明「能注入」）

## 下一步

- 五指捏合在真希沃一体机上验一次；如果希沃不是这个手势，`--demo` 导出的注册表条目就是线索
  （看它装了哪些组件、注册在哪儿）
- 排队客户端（`queue.cpp`）在学校网段里验一次（20 秒一次、只读、连不上就显示「离线」）
- 组件补丁包（只换悬浮窗那 300–400KB）还没做，方案见 `project.md` §21.4

⚠️ 顶栏是硬要求：2026-11-10 老师因为「挡住课件」把它关掉过一次。默认顶栏 + 默认「次于全屏」；
改位置会先问一次。

托盘和数据收集这两件**不进对外文档**（意见书 / 投标书都不写），但需求还在，别顺手删。

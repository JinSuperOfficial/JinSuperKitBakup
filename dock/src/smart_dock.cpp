/* ===========================================================================
   smart_dock.cpp —— JinSuper 智慧悬浮窗（Windows，静态链接，无需运行时）
   ---------------------------------------------------------------------------
   一块贴在桌面上的小卡片，显示：
     · 当前科目 + 剩余多少分钟（课表来自 classtable.html，编译期嵌进 exe）
     · 下节课（科目 + 几点开始；今天没了就说明天 / 下周一）
     · 北京时间（时:分:秒）
   四个按钮：随机抽选 / 作业 / 笔（全屏批注）/ 设置。

   ★ 随机抽选和作业**先找本地**：学校那台机器连不上 jinsuper.cn（没备案），
     所以这两个按钮的默认动作是「叫起桌面版打开那一页」，顺序见 OpenPage()：
       ① 找到 JinSuper.exe（<exe>\..\..、同目录、%LOCALAPPDATA%\Programs、安装表）
          → JinSuper.exe --page=/class/xxx.html
          （桌面版自带离线副本，断网也能看；作业页的 fetch 也必须走它的本地服务）
       ② 找不到程序就开 exe 旁边的本地 html（随机抽选.html / class\homework.html）
       ③ 都没有才退回网址（回家、有网的时候）
     网址还在，只是从「第一选择」降成了「最后选择」。

   ★ 概述页**不允许关闭**（用户要求）：只有设置页才有「退出」；右键不再直接退，
     概述页右上角那个 × 换成了「收起为侧边栏」。

   ★ 四种形态（同一个窗口的四种排版，设置里四选一，状态记在注册表 Lay 里）：
       0 概述卡  300×168（饭点 212）—— 大卡片，四个按钮
       1 侧栏     58×288 竖条 —— 环形剩余时间 + 4 枚图标 + 展开箭头
       2 顶栏     贴屏幕上沿一条（默认）—— 环形进度 + 科目 + 下节课 + 时间，
                  课间（两节课之间）显示距上课的倒计时
       3 小球     左上角一颗只显示进度的圆球 —— 顶栏点「—」就收成它
     四种都允许拖边缘改大小（卡片拖右下角，侧栏 / 顶栏拖右边缘），
     大小记在注册表 Size / TopPct 里，重启还在。

   ★ 画笔功能（设置里三选一，默认五指捏合，见 pen.h）：
       关闭 / 屏幕笔（annotation.cpp 的全屏批注层）/ SeewoPen 五指捏合
       —— 向系统注入一次真的五点触摸；希沃一体机认这个手势唤笔，
         我们自己那层批注是备用（任何 Windows 上都能写）。

   ★ 演示模式（--demo）：启动时把本机「希沃 / 视睿」相关的注册表条目导出到
     %APPDATA%\jinsuper-desktop\hwk\seewo_application_reg\（见 seewo.h）。

    设置（同一块窗口里翻页）：
     · 开机自启（HKCU\…\Run）
     · 显示优先级：置顶 / 仅次于全屏软件 / 普通窗口

    调试：smart_dock.exe --shot out.bmp [--settings] [--mini]
         不建窗口，直接把卡片画进一张 2 倍图里（这台机器没有显示器也能检查排版）。
   =========================================================================== */
#include <windows.h>
#include <commdlg.h>
#include <shellapi.h>

#include <cmath>
#include <cstdlib>
#include <string>

#include "annotation.h"
#include "bell.h"
#include "editor.h"
#include "pen.h"
#include "proxy.h"
#include "queue.h"
#include "seewo.h"
#include "timetable.h"
#include "ui.h"

namespace {

/* ---- 注册表 ---- */
const wchar_t* kRunKey = L"Software\\Microsoft\\Windows\\CurrentVersion\\Run";
const wchar_t* kRunName = L"JinSuperSmartDock";
const wchar_t* kAppKey = L"Software\\JinSuper\\SmartDock";

/* ---- 网址（和站点一致，只当最后选择） ---- */
const wchar_t* kUrlRandom = L"https://www.jinsuper.cn/class/random.html";
const wchar_t* kUrlHomework = L"https://www.jinsuper.cn/class/homework.html";

/* 托盘回调 */
#define WM_TRAYICON (WM_APP + 2)
NOTIFYICONDATAW g_nid = {};

/* ---- 设计尺寸（96 DPI 下），运行期一律走 ui::Dp() ---- */
const int kW = 300;
const int kHOverview = 168;
const int kHOverviewMeal = 212;   /* 饭点：多一条排队带 */
const int kHSettings = 348;       /* 设置页：四形态 + 三画笔 + 三优先级 + 课表 / 开放系统 */
const int kRailW = 58;
const int kRailH = 288;           /* 侧栏：多一条 16px 排队药丸 */
const int kTopH = 38;             /* 顶栏条高 */
const int kBallD = 64;            /* 小球直径（左上角那颗，只显示进度） */
const int kAskH = 30;             /* 「放这里可以吗」那一行 */
const int kRadius = 12;

/* 命中区编号 */
enum Hit {
    HIT_NONE = -1,
    HIT_RANDOM = 0,
    HIT_HOMEWORK = 1,
    HIT_SETTINGS = 2,
    HIT_CLOSE = 3,
    HIT_AUTOSTART = 4,
    HIT_PRIO0 = 5,
    HIT_PRIO1 = 6,
    HIT_PRIO2 = 7,
    HIT_BACK = 8,
    HIT_QUIT = 9,
    HIT_PEN = 10,
    HIT_MINI = 11,   /* 概述 → 收成侧栏 */
    HIT_EXPAND = 12, /* 侧栏 → 概述卡；小球 → 顶栏 */
    HIT_SNAP = 15,   /* 「记住这个位置」 */
    HIT_MOVE = 16,   /* 「换个角」 */
    HIT_BALL = 17,   /* 顶栏「—」→ 收成左上角的小球 */
    HIT_FORM0 = 18,  /* 设置：显示形态（卡片 / 侧栏 / 顶栏 / 小球） */
    HIT_FORM1 = 19,
    HIT_FORM2 = 20,
    HIT_FORM3 = 21,
    HIT_PEN0 = 22,   /* 设置：画笔功能（关闭 / 屏幕笔 / 五指捏合） */
    HIT_PEN1 = 23,
    HIT_PEN2 = 24,
    HIT_GRIP = 25,   /* 拖边缘改大小的把手 */
    HIT_QUEUE = 26,  /* 排队药丸：点开「开放系统」 */
    HIT_TT = 27,     /* 设置：课表 / 时间编辑器 */
    HIT_SYSTEM = 28, /* 设置：打开开放系统 */
};

/* 四种形态：同一个窗口的四种排版 */
enum Form {
    F_CARD = 0, /* 概述卡 */
    F_RAIL = 1, /* 侧栏 58×288 */
    F_TOP = 2,  /* 顶栏（默认） */
    F_BALL = 3, /* 左上角的小球：只显示进度 */
};

struct State {
    int mode = 0;      /* 0 = 概述, 1 = 设置 */
    Form form = F_TOP; /* 四种形态 */
    bool ask = false;  /* 还没确认位置：多一条「放这里可以吗」 */
    int corner = 0;    /* 顶栏的角：0 = 左上, 1 = 右上 */
    int prio = 1;      /* 0 = 置顶, 1 = 仅次于全屏（默认）, 2 = 普通 */
    int pen = 2;       /* 画笔功能：0 关闭 / 1 屏幕笔 / 2 五指捏合（默认） */
    int topPct = 46;   /* 顶栏宽度占工作区的百分比（拖右边缘改） */
    int hover = HIT_NONE;
    int pressed = HIT_NONE;
};

State g_state;
HWND g_hwnd = nullptr;
bool g_shot = false;   /* --shot：不要真屏幕尺寸 */

/* 拖边缘改大小：按下时记起点，松开时落注册表 */
bool g_sizing = false;
POINT g_sizeStart = { 0, 0 };
int g_sizeStartW = 0;
double g_sizeStartScale = 1.0;
int g_sizeStartPct = 46;
Form g_settingsFrom = F_TOP;  /* 从顶栏 / 侧栏点「设置」时临时切到卡片 */
bool g_settingsTemp = false;

bool CardMeal();
int  TopW();
int  WindowWidth();
int  WindowHeight();
int  HitTestTop(POINT pt);
void MaybeRing(int minute_of_day);
void PlaceWindow(HWND hwnd);
void ClampToWork(HWND hwnd);
void ResizeForMode(HWND hwnd, bool keepRightEdge);
void SetForm(HWND hwnd, Form f);

/* =========================================================== 找桌面版主程序 */

bool HasFile(const std::wstring& p) {
    if (p.empty()) return false;
    const DWORD a = GetFileAttributesW(p.c_str());
    return a != INVALID_FILE_ATTRIBUTES && (a & FILE_ATTRIBUTE_DIRECTORY) == 0;
}

std::wstring DirOf(const std::wstring& path) {
    const size_t pos = path.find_last_of(L"\\/");
    return pos == std::wstring::npos ? std::wstring() : path.substr(0, pos);
}

/* 扫一个「卸载」根：InstallLocation 里真有 JinSuper.exe 的那条才算（同名别的软件不算） */
std::wstring ScanUninstall(HKEY hive, const wchar_t* root) {
    HKEY key = nullptr;
    if (RegOpenKeyExW(hive, root, 0, KEY_READ, &key) != ERROR_SUCCESS) return std::wstring();

    std::wstring found;
    for (DWORD i = 0;; ++i) {
        wchar_t name[512] = {};
        DWORD len = 512;
        if (RegEnumKeyExW(key, i, name, &len, nullptr, nullptr, nullptr, nullptr) != ERROR_SUCCESS)
            break;

        HKEY sub = nullptr;
        if (RegOpenKeyExW(key, name, 0, KEY_READ, &sub) != ERROR_SUCCESS) continue;
        wchar_t loc[MAX_PATH * 2] = {};
        DWORD bytes = sizeof(loc);
        DWORD type = 0;
        const LSTATUS st = RegQueryValueExW(sub, L"InstallLocation", nullptr, &type,
                                           reinterpret_cast<BYTE*>(loc), &bytes);
        /* 有些安装器只写 DisplayIcon / UninstallString，没有 InstallLocation */
        wchar_t icon[MAX_PATH * 2] = {};
        DWORD ibytes = sizeof(icon);
        DWORD itype = 0;
        RegQueryValueExW(sub, L"DisplayIcon", nullptr, &itype,
                         reinterpret_cast<BYTE*>(icon), &ibytes);
        RegCloseKey(sub);
        std::wstring dir;
        if (st == ERROR_SUCCESS && type == REG_SZ) dir = loc;
        if (dir.empty() && itype == REG_SZ && icon[0]) {
            std::wstring s = icon;
            if (s.size() > 1 && s[0] == L'"') {
                const size_t q = s.find(L'"', 1);
                if (q != std::wstring::npos) s = s.substr(1, q - 1);
            }
            const size_t comma = s.find_last_of(L',');
            if (comma != std::wstring::npos && comma > 3) s = s.substr(0, comma);
            dir = DirOf(s);
        }
        while (!dir.empty() && (dir.back() == L'\\' || dir.back() == L'/')) dir.pop_back();
        if (dir.empty()) continue;
        const std::wstring exe = dir + L"\\JinSuper.exe";
        if (HasFile(exe)) {
            found = exe; /* 多份安装时取最后一条（通常就是最新的那次） */
        }
    }
    RegCloseKey(key);
    return found;
}

/* 便携版 / 自定义目录：扫固定盘上几个常见位置（F:\@Program\JinSuper 这类） */
std::wstring ScanFixedDrives() {
    const wchar_t* subs[] = {
        L"@Program\\JinSuper\\JinSuper.exe",
        L"Program Files\\JinSuper\\JinSuper.exe",
        L"Program Files (x86)\\JinSuper\\JinSuper.exe",
        L"JinSuper\\JinSuper.exe",
    };
    const DWORD mask = GetLogicalDrives();
    for (int i = 0; i < 26; ++i) {
        if (!(mask & (1u << i))) continue;
        wchar_t root[4] = { static_cast<wchar_t>(L'A' + i), L':', L'\\', 0 };
        if (GetDriveTypeW(root) != DRIVE_FIXED) continue;
        for (const wchar_t* sub : subs) {
            const std::wstring p = std::wstring(root) + sub;
            if (HasFile(p)) return p;
        }
    }
    return std::wstring();
}

/* 手动定位一次：存注册表 AppPath，以后照这个找 */
std::wstring PickAppExe() {
    wchar_t file[MAX_PATH * 2] = {};
    OPENFILENAMEW ofn = { sizeof(OPENFILENAMEW) };
    ofn.hwndOwner = g_hwnd;
    ofn.lpstrFilter = L"JinSuper.exe\0JinSuper.exe\0程序 (*.exe)\0*.exe\0\0";
    ofn.lpstrFile = file;
    ofn.nMaxFile = MAX_PATH * 2;
    ofn.lpstrTitle = L"选择 JinSuper.exe（桌面版主程序）";
    ofn.Flags = OFN_FILEMUSTEXIST | OFN_PATHMUSTEXIST | OFN_NOCHANGEDIR;
    if (!GetOpenFileNameW(&ofn)) return std::wstring();
    const std::wstring p = file;
    ui::RegistryWriteStr(kAppKey, L"AppPath", p);
    return p;
}

/* 桌面版主程序在哪；找不到回空串 */
std::wstring FindAppExe() {
    /* ⓪ 手动定位过的路径优先 */
    std::wstring manual;
    if (ui::RegistryReadStr(kAppKey, L"AppPath", &manual) && HasFile(manual)) return manual;

    const std::wstring dir = ui::ExeDir();
    if (!dir.empty()) {
        /* ① 安装布局：<安装目录>\resources\bin\smart_dock.exe */
        const std::wstring up2 = dir + L"\\..\\..\\JinSuper.exe";
        if (HasFile(up2)) return up2;
        /* ② 免安装三件套 + 程序放在同一个文件夹里 */
        const std::wstring same = dir + L"\\JinSuper.exe";
        if (HasFile(same)) return same;
    }
    /* ③ 默认安装位置（NSIS 的 per-user 默认值） */
    {
        wchar_t buf[MAX_PATH * 2] = {};
        if (GetEnvironmentVariableW(L"LOCALAPPDATA", buf, MAX_PATH * 2) > 0) {
            const std::wstring p = std::wstring(buf) + L"\\Programs\\JinSuper\\JinSuper.exe";
            if (HasFile(p)) return p;
        }
    }
    /* ④ 安装表（用户装到别的盘也认） */
    std::wstring p = ScanUninstall(HKEY_CURRENT_USER,
                                   L"Software\\Microsoft\\Windows\\CurrentVersion\\Uninstall");
    if (!p.empty()) return p;
    p = ScanUninstall(HKEY_LOCAL_MACHINE,
                      L"SOFTWARE\\Microsoft\\Windows\\CurrentVersion\\Uninstall");
    if (!p.empty()) return p;
    p = ScanUninstall(HKEY_LOCAL_MACHINE,
                      L"SOFTWARE\\WOW6432Node\\Microsoft\\Windows\\CurrentVersion\\Uninstall");
    if (!p.empty()) return p;
    /* ⑤ 便携版：固定盘常见目录 */
    return ScanFixedDrives();
}

enum PageKind { PAGE_RANDOM = 0, PAGE_HOMEWORK = 1 };

/* 打开一页：本地优先（理由见文件头） */
void OpenPage(int kind) {
    const wchar_t* path = (kind == PAGE_RANDOM) ? L"/class/random.html" : L"/class/homework.html";
    const wchar_t* local = (kind == PAGE_RANDOM) ? L"随机抽选.html" : L"class\\homework.html";
    const wchar_t* url = (kind == PAGE_RANDOM) ? kUrlRandom : kUrlHomework;

    std::wstring app = FindAppExe();
    if (app.empty()) app = PickAppExe();  /* 找不到就让人选一次，记进注册表 */
    if (!app.empty()) {
        const std::wstring args = std::wstring(L"--page=") + path;
        const std::wstring dir = DirOf(app);
        const HINSTANCE h = ShellExecuteW(nullptr, L"open", app.c_str(), args.c_str(),
                                          dir.empty() ? nullptr : dir.c_str(), SW_SHOWNORMAL);
        if (reinterpret_cast<INT_PTR>(h) > 32) return;
    }

    const std::wstring here = ui::ExeDir();
    const std::wstring file = here + L"\\" + local;
    if (HasFile(file)) {
        const HINSTANCE h = ShellExecuteW(nullptr, L"open", file.c_str(), nullptr, here.c_str(),
                                          SW_SHOWNORMAL);
        if (reinterpret_cast<INT_PTR>(h) > 32) return;
    }

    ShellExecuteW(nullptr, L"open", url, nullptr, nullptr, SW_SHOWNORMAL);
}

/* ------------------------------------------------------------------ 开放系统 */
/* 点排队药丸打开「叮铃开饭系统」：
   ① 优先 exe 旁边那份 open-system.html（想自己改就改这份）
   ② 没有就把 exe 里嵌的那份释放到 %LOCALAPPDATA%\JinSuperSmartDock\ 再打开
   ③ 都没有就退到学校服务器网址 */
void OpenSystem() {
    /* 首选：内置本地反代，页面与 /api 同源，跨域问题直接消失 */
    if (proxy::Start()) {
        const std::wstring url = ui::Format(L"http://127.0.0.1:%d/", proxy::Port());
        ShellExecuteW(nullptr, L"open", url.c_str(), nullptr, nullptr, SW_SHOWNORMAL);
        return;
    }

    std::wstring file = ui::ExeDir() + L"\\open-system.html";
    if (!HasFile(file)) {
        wchar_t base[MAX_PATH * 2] = {};
        if (GetEnvironmentVariableW(L"LOCALAPPDATA", base, MAX_PATH * 2) == 0) return;
        const std::wstring dir = std::wstring(base) + L"\\JinSuperSmartDock";
        CreateDirectoryW(dir.c_str(), nullptr);
        file = dir + L"\\open-system.html";

        HRSRC res = FindResourceW(nullptr, MAKEINTRESOURCEW(101), RT_RCDATA);
        if (res) {
            const DWORD size = SizeofResource(nullptr, res);
            HGLOBAL glob = LoadResource(nullptr, res);
            const void* data = glob ? LockResource(glob) : nullptr;
            if (data && size) {
                HANDLE f = CreateFileW(file.c_str(), GENERIC_WRITE, 0, nullptr, CREATE_ALWAYS,
                                       FILE_ATTRIBUTE_NORMAL, nullptr);
                if (f != INVALID_HANDLE_VALUE) {
                    DWORD wrote = 0;
                    WriteFile(f, data, size, &wrote, nullptr);
                    CloseHandle(f);
                }
            }
        }
    }
    if (HasFile(file)) {
        const std::wstring dir = DirOf(file);
        const HINSTANCE h = ShellExecuteW(nullptr, L"open", file.c_str(), nullptr,
                                          dir.empty() ? nullptr : dir.c_str(), SW_SHOWNORMAL);
        if (reinterpret_cast<INT_PTR>(h) > 32) return;
    }
    ShellExecuteW(nullptr, L"open", L"http://10.132.14.62:2026/", nullptr, nullptr,
                  SW_SHOWNORMAL);
}

/* ------------------------------------------------------------------ 课表 */
struct NowInfo {
    int wday = -1;             /* 0 = 周一 … 4 = 周五；周末 = -1 */
    int minuteOfDay = 0;
    int secondOfDay = 0;
    int periodIdx = -1;
    int remainMin = 0;
    int curStart = 0;          /* 当前这节的起止（分钟），画环形进度用 */
    int curEnd = 0;
    bool hasCurrent = false;
    bool hasNext = false;
    int nextIdx = 0;
    int nextDayOffset = 0;     /* 0 = 今天 */
    int nextDay = 0;
    bool onBreak = false;      /* 两节课之间（课间） */
    int breakRemainMin = 0;    /* 距下一节上课还有几分钟 */
    double breakFrac = 0.0;    /* 课间还剩多少（0…1），画环形进度用 */
};

const wchar_t* kWeekNames[7] = { L"周日", L"周一", L"周二", L"周三", L"周四", L"周五", L"周六" };

SYSTEMTIME g_fakeTime;
bool g_useFakeTime = false;

SYSTEMTIME NowTime() {
    if (g_useFakeTime) return g_fakeTime;
    SYSTEMTIME st;
    GetLocalTime(&st);
    return st;
}

NowInfo ComputeNow() {
    NowInfo ni;
    SYSTEMTIME st = NowTime();
    ni.minuteOfDay = st.wHour * 60 + st.wMinute;
    ni.secondOfDay = st.wHour * 3600 + st.wMinute * 60 + st.wSecond;

    const int wd = st.wDayOfWeek;                 /* 0 = 周日 */
    ni.wday = (wd == 0 || wd == 6) ? -1 : wd - 1; /* 周一=0 … 周五=4 */

    if (ni.wday >= 0) {
        for (int i = 0; i < tt::Count(); ++i) {
            const tt::Period& p = tt::At(i);
            if (ni.minuteOfDay >= p.start && ni.minuteOfDay < p.end) {
                ni.periodIdx = i;
                ni.hasCurrent = true;
                ni.curStart = p.start;
                ni.curEnd = p.end;
                const int endSec = p.end * 60;
                int left = endSec - ni.secondOfDay;
                if (left < 0) left = 0;
                ni.remainMin = (left + 59) / 60;
                break;
            }
        }
        for (int i = 0; i < tt::Count(); ++i) {
            if (tt::At(i).start > ni.minuteOfDay) {
                ni.hasNext = true;
                ni.nextIdx = i;
                ni.nextDayOffset = 0;
                break;
            }
        }
    }

    if (!ni.hasNext) {
        for (int off = 1; off <= 7; ++off) {
            const int wd2 = (wd + off) % 7;
            if (wd2 == 0 || wd2 == 6) continue;
            ni.hasNext = true;
            ni.nextIdx = 0;
            ni.nextDayOffset = off;
            ni.nextDay = wd2 - 1;
            break;
        }
    }

    /* 课间：现在不在任何一节里，但今天还有下一节 —— 算「距上课」的倒计时。
       上一节的结束 = 现在之前最近的那个 end；超过一个半小时的间隔不算课间
       （那是放学到晚自习、或者午饭那种整块休息，各有各的显示）。 */
    if (!ni.hasCurrent && ni.hasNext && ni.nextDayOffset == 0) {
        int prevEndSec = -1;
        for (int i = 0; i < tt::Count(); ++i) {
            const int e = tt::At(i).end * 60;
            if (e <= ni.secondOfDay && e > prevEndSec) prevEndSec = e;
        }
        const int nextStartSec = tt::At(ni.nextIdx).start * 60;
        if (prevEndSec > 0 && nextStartSec > ni.secondOfDay) {
            const int total = nextStartSec - prevEndSec;
            const int left = nextStartSec - ni.secondOfDay;
            if (total > 0 && total <= 90 * 60) {
                ni.onBreak = true;
                ni.breakRemainMin = (left + 59) / 60;
                ni.breakFrac = static_cast<double>(left) / static_cast<double>(total);
            }
        }
    }
    return ni;
}

std::wstring CurrentValue(const NowInfo& ni, std::wstring* teacher) {
    teacher->clear();
    if (!ni.hasCurrent) return ni.onBreak ? std::wstring(L"课间") : std::wstring(L"不在上课时间");
    const tt::Period& p = tt::At(ni.periodIdx);
    const int d = ni.wday;
    if (p.kind == 1) {                       /* 休息 / 午间 / 晚间：显示层覆盖 */
        if (p.label.find(L"午") != std::wstring::npos)
            return ni.minuteOfDay < p.start + 35 ? L"午休" : L"午自修";
        if (p.label.find(L"晚") != std::wstring::npos)
            return ni.minuteOfDay < p.start + 25 ? L"晚饭" : L"晚自修";
        return p.label + std::wstring(L" · 休息");
    }
    if (p.kind == 2) return p.label;         /* 整行活动只显示短标签（晚读） */
    /* 托管 / 四：节次名本身才是学生认的那一节，优先显示“托管” */
    if (p.label.find(L"托管") != std::wstring::npos) {
        const size_t slash = p.label.find(L'/');
        return slash == std::wstring::npos ? p.label : p.label.substr(0, slash);
    }
    if (p.subject[d].empty()) return std::wstring(L"自习");
    *teacher = p.teacher[d];
    return p.subject[d];
}

std::wstring NextValue(const NowInfo& ni) {
    if (!ni.hasNext) return std::wstring(L"—");
    const tt::Period& p = tt::At(ni.nextIdx);
    const int d = ni.nextDayOffset == 0 ? ni.wday : ni.nextDay;
    std::wstring subject;
    if (p.kind == 1) {
        if (p.label.find(L"午") != std::wstring::npos) subject = L"午休";
        else if (p.label.find(L"晚") != std::wstring::npos) subject = L"晚饭";
        else subject = p.label + std::wstring(L" · 休息");
    } else if (p.kind == 2) {
        subject = p.label;
    } else {
        if (p.label.find(L"托管") != std::wstring::npos) {
            const size_t slash = p.label.find(L'/');
            subject = slash == std::wstring::npos ? p.label : p.label.substr(0, slash);
        } else {
            subject = p.subject[d].empty() ? std::wstring(L"自习") : p.subject[d];
        }
    }

    std::wstring when = ui::Format(L"%02d:%02d", p.start / 60, p.start % 60);
    if (ni.nextDayOffset == 0) return subject + L" · " + when;
    return std::wstring(kWeekNames[(ni.nextDay + 1) % 7]) + L" " + when + L" " + subject;
}

/* 当前这节（或这个课间）还剩多少（0…1），画环形进度用 */
double RemainFraction(const NowInfo& ni) {
    if (!ni.hasCurrent) return ni.onBreak ? ni.breakFrac : 0.0;
    if (ni.curEnd <= ni.curStart) return 0.0;
    const int total = (ni.curEnd - ni.curStart) * 60;
    const int left = total - (ni.secondOfDay - ni.curStart * 60);
    if (left <= 0) return 0.0;
    if (left >= total) return 1.0;
    return static_cast<double>(left) / static_cast<double>(total);
}

/* --------------------------------------------------------------- 排版 */
struct Layout {
    RECT close;       /* 设置页右上角：返回概述 */
    RECT mini;        /* 概述页右上角：收成侧栏 */
    RECT qbar;        /* 饭点那条排队带 */
    RECT qtext;       /* 概述页那行「北京时间 + 排队」的右半边 */
    RECT btn[4];      /* 随机抽选 / 作业 / 笔 / 设置 */
    RECT autoRow;
    RECT autoBox;
    RECT formLabel;   /* 设置：显示形态 */
    RECT form[4];     /*   卡片 / 侧栏 / 顶栏 / 小球 */
    RECT penLabel;    /* 设置：画笔功能 */
    RECT pen[3];      /*   关闭 / 屏幕笔 / 五指捏合 */
    RECT prioLabel;   /* 设置：显示优先级 */
    RECT prio[3];
    RECT hint1;       /* 两行说明 */
    RECT hint2;
    RECT tools;       /* 设置：课表编辑 */
    RECT tools2;      /* 设置：开放系统 */
    RECT back;
    RECT quit;
    RECT foot1;
    RECT foot2;
};

struct MiniLayout {
    RECT ring;
    RECT pill;       /* 排队药丸（16px 高） */
    RECT btn[4];     /* 抽 / 业 / 笔 / 设 */
    RECT expand;
};

struct BallLayout {
    RECT ring;       /* 整颗球就是那一圈进度 */
};

Layout ComputeLayout(int mode) {
    Layout L = {};
    const int pad = ui::Dp(14);
    const int w = ui::Dp(kW);

    L.close = RECT{ w - pad - ui::Dp(20), ui::Dp(8), w - pad, ui::Dp(28) };
    L.mini = L.close;

    if (mode == 0) {
        const bool meal = CardMeal();
        L.qbar = RECT{ pad, ui::Dp(116), w - pad, ui::Dp(156) };
        L.qtext = RECT{ pad + ui::Dp(150), ui::Dp(92), w - pad, ui::Dp(108) };
        const int by = ui::Dp(meal ? 168 : 122);
        const int bh = ui::Dp(30);
        int x = pad;
        const int bw[4] = { ui::Dp(88), ui::Dp(60), ui::Dp(44), ui::Dp(56) };
        for (int i = 0; i < 4; ++i) {
            L.btn[i] = RECT{ x, by, x + bw[i], by + bh };
            x += bw[i] + ui::Dp(8);
        }
    } else {
        /* 设置页的行高都按 14 的倍数走：标签 14 + 控件 28 + 间距 6 */
        int y = ui::Dp(32);
        L.autoRow = RECT{ pad, y, w - pad, y + ui::Dp(28) };
        L.autoBox = RECT{ pad, y + ui::Dp(6), pad + ui::Dp(16), y + ui::Dp(22) };
        y += ui::Dp(32);

        const int gap = ui::Dp(6);
        const int inner = w - pad * 2;

        /* 显示形态：四选一 */
        L.formLabel = RECT{ pad, y, w - pad, y + ui::Dp(14) };
        y += ui::Dp(16);
        const int cell = (inner - gap * 3) / 4;
        for (int i = 0; i < 4; ++i) {
            const int x = pad + i * (cell + gap);
            L.form[i] = RECT{ x, y, x + cell, y + ui::Dp(28) };
        }
        y += ui::Dp(34);

        /* 画笔功能：三选一（第三格宽一点：SeewoPen·五指捏合） */
        L.penLabel = RECT{ pad, y, w - pad, y + ui::Dp(14) };
        y += ui::Dp(16);
        const int pw[3] = { ui::Dp(48), ui::Dp(76), ui::Dp(136) };
        {
            int x = pad;
            for (int i = 0; i < 3; ++i) {
                L.pen[i] = RECT{ x, y, x + pw[i], y + ui::Dp(28) };
                x += pw[i] + gap;
            }
        }
        y += ui::Dp(34);

        /* 显示优先级：三选一 */
        L.prioLabel = RECT{ pad, y, w - pad, y + ui::Dp(14) };
        y += ui::Dp(16);
        const int pcell = (inner - gap * 2) / 3;
        for (int i = 0; i < 3; ++i) {
            const int x = pad + i * (pcell + gap);
            L.prio[i] = RECT{ x, y, x + pcell, y + ui::Dp(28) };
        }
        y += ui::Dp(34);

        L.hint1 = RECT{ pad, y, w - pad, y + ui::Dp(14) };
        L.hint2 = RECT{ pad, y + ui::Dp(14), w - pad, y + ui::Dp(28) };
        y += ui::Dp(32);

        L.tools = RECT{ pad, y, pad + (inner - gap) / 2, y + ui::Dp(30) };
        L.tools2 = RECT{ L.tools.right + gap, y, w - pad, y + ui::Dp(30) };
        y += ui::Dp(36);

        L.back = RECT{ pad, y, pad + ui::Dp(88), y + ui::Dp(30) };
        L.quit = RECT{ w - pad - ui::Dp(112), y, w - pad, y + ui::Dp(30) };
        y += ui::Dp(36);

        L.foot1 = RECT{ pad, y, w - pad, y + ui::Dp(14) };
        L.foot2 = RECT{ pad, y + ui::Dp(14), w - pad, y + ui::Dp(28) };
    }
    return L;
}

MiniLayout ComputeRailLayout() {
    MiniLayout M = {};
    const int w = ui::Dp(kRailW);
    const int pad = ui::Dp(7);
    const int inner = w - pad * 2;                 /* 44 */

    const int ring = ui::Dp(44);
    M.ring = RECT{ pad, ui::Dp(9), pad + ring, ui::Dp(9) + ring };

    M.pill = RECT{ pad, ui::Dp(100), pad + inner, ui::Dp(116) };
    const int bh = ui::Dp(30);
    int y = ui::Dp(122);
    for (int i = 0; i < 4; ++i) {
        M.btn[i] = RECT{ pad, y, pad + inner, y + bh };
        y += bh + ui::Dp(6);
    }
    M.expand = RECT{ pad, y + ui::Dp(2), pad + inner, y + ui::Dp(2) + ui::Dp(16) };
    return M;
}

/* 小球：整颗都是进度环，留 4px 给描边 */
BallLayout ComputeBallLayout() {
    BallLayout B = {};
    const int d = ui::Dp(kBallD);
    B.ring = RECT{ ui::Dp(4), ui::Dp(4), d - ui::Dp(4), d - ui::Dp(4) };
    return B;
}

bool InRect(const RECT& r, POINT p) { return PtInRect(&r, p) != FALSE; }

/* 拖边缘改大小的把手：卡片是右下角，侧栏 / 顶栏是右边缘 */
bool InGrip(POINT pt) {
    const int w = WindowWidth(), h = WindowHeight();
    const int edge = ui::Dp(10);   /* 侧栏 / 顶栏：右边缘 10px */
    const int corner = ui::Dp(16); /* 卡片：右下角 16×16 */
    switch (g_state.form) {
        case F_TOP:
            return pt.x >= w - edge && pt.y >= 0 && pt.y < ui::Dp(kTopH);
        case F_RAIL:
            return pt.x >= w - edge;
        case F_CARD:
            return g_state.mode == 0 && pt.x >= w - corner && pt.y >= h - corner;
        default:
            return false;
    }
}

int HitTest(int mode, POINT pt) {
    if (g_state.form == F_BALL) return HIT_EXPAND; /* 整颗球就是「展开成顶栏」 */
    if (g_state.form == F_TOP) return HitTestTop(pt);
    if (g_state.form == F_RAIL) {
        const MiniLayout M = ComputeRailLayout();
        if (InRect(M.btn[0], pt)) return HIT_RANDOM;
        if (InRect(M.btn[1], pt)) return HIT_HOMEWORK;
        if (InRect(M.btn[2], pt)) return HIT_PEN;
        if (InRect(M.btn[3], pt)) return HIT_SETTINGS;
        if (InRect(M.pill, pt)) return HIT_QUEUE;
        if (InRect(M.expand, pt)) return HIT_EXPAND;
        if (InGrip(pt)) return HIT_GRIP;
        return HIT_NONE;
    }
    const Layout L = ComputeLayout(mode);
    if (mode == 0) {
        if (InRect(L.btn[0], pt)) return HIT_RANDOM;
        if (InRect(L.btn[1], pt)) return HIT_HOMEWORK;
        if (InRect(L.btn[2], pt)) return HIT_PEN;
        if (InRect(L.btn[3], pt)) return HIT_SETTINGS;
        if (InRect(L.qtext, pt)) return HIT_QUEUE;
        if (CardMeal() && InRect(L.qbar, pt)) return HIT_QUEUE;
        if (InRect(L.mini, pt)) return HIT_MINI;
        if (InGrip(pt)) return HIT_GRIP;
    } else {
        if (InRect(L.close, pt)) return HIT_CLOSE;
        if (InRect(L.autoRow, pt)) return HIT_AUTOSTART;
        for (int i = 0; i < 4; ++i)
            if (InRect(L.form[i], pt)) return HIT_FORM0 + i;
        for (int i = 0; i < 3; ++i)
            if (InRect(L.pen[i], pt)) return HIT_PEN0 + i;
        for (int i = 0; i < 3; ++i)
            if (InRect(L.prio[i], pt)) return HIT_PRIO0 + i;
        if (InRect(L.tools, pt)) return HIT_TT;
        if (InRect(L.tools2, pt)) return HIT_SYSTEM;
        if (InRect(L.back, pt)) return HIT_BACK;
        if (InRect(L.quit, pt)) return HIT_QUIT;
    }
    return HIT_NONE;
}

/* --------------------------------------------------------------- 画 */
void DrawCross(HDC dc, const RECT& r, COLORREF color) {
    HPEN pen = CreatePen(PS_SOLID, ui::Dp(1) < 1 ? 1 : ui::Dp(1), color);
    HGDIOBJ old = SelectObject(dc, pen);
    const int inset = ui::Dp(5);
    MoveToEx(dc, r.left + inset, r.top + inset, nullptr);
    LineTo(dc, r.right - inset, r.bottom - inset);
    MoveToEx(dc, r.right - inset, r.top + inset, nullptr);
    LineTo(dc, r.left + inset, r.bottom - inset);
    SelectObject(dc, old);
    DeleteObject(pen);
}

/* 收起 / 展开用的箭头：dir = -1 指向左，+1 指向右 */
void DrawChevron(HDC dc, const RECT& r, int dir, COLORREF color) {
    HPEN pen = CreatePen(PS_SOLID, ui::Dp(2) < 1 ? 1 : ui::Dp(2), color);
    HGDIOBJ old = SelectObject(dc, pen);
    const int cx = (r.left + r.right) / 2;
    const int cy = (r.top + r.bottom) / 2;
    const int h = ui::Dp(4);
    const int w = ui::Dp(3);
    const int tipX = cx + dir * w / 2;
    const int tailX = cx - dir * w / 2;
    MoveToEx(dc, tailX, cy - h, nullptr);
    LineTo(dc, tipX, cy);
    LineTo(dc, tailX, cy + h);
    SelectObject(dc, old);
    DeleteObject(pen);
}

void DrawButton(HDC dc, const RECT& r, const std::wstring& text, bool hovered, bool pressed,
                bool primary) {
    const int radius = ui::Dp(8);
    COLORREF bg = primary ? ui::kAccent : ui::kWhite;
    COLORREF fg = primary ? ui::kWhite : ui::kInk;
    if (!primary && hovered) bg = ui::kAccentSoft;
    if (pressed) bg = primary ? ui::kAccent : ui::kPaper2;
    ui::FillRound(dc, r, radius, bg);
    ui::StrokeRound(dc, r, radius, primary ? ui::kAccent : (hovered ? ui::kAccent : ui::kLine), 1);
    ui::TextBox(dc, text, r, ui::F13, fg, DT_CENTER | DT_SINGLELINE | DT_VCENTER | DT_NOPREFIX,
                true);
}

/* 迷你条上的方按钮：一个线性图标居中 */
void DrawTile(HDC dc, const RECT& r, ui::IconKind kind, bool hovered, bool pressed,
              bool active) {
    const int radius = ui::Dp(8);
    COLORREF bg = ui::kWhite;
    COLORREF fg = ui::kInk;
    if (active) {
        bg = ui::kAccent;
        fg = ui::kWhite;
    } else if (hovered) {
        bg = ui::kAccentSoft;
    }
    if (pressed) bg = active ? ui::kAccent : ui::kPaper2;
    ui::FillRound(dc, r, radius, bg);
    ui::StrokeRound(dc, r, radius, active || hovered ? ui::kAccent : ui::kLine, 1);
    RECT ir = r;
    const int s = ui::Dp(16);
    ir.left = (r.left + r.right) / 2 - s / 2;
    ir.top = (r.top + r.bottom) / 2 - s / 2;
    ir.right = ir.left + s;
    ir.bottom = ir.top + s;
    ui::Icon(dc, ir, kind, fg);
}

/* 分段选择器的一格（设置里的形态 / 画笔 / 优先级） */
void DrawSeg(HDC dc, const RECT& r, const std::wstring& text, bool on, bool hovered) {
    const int radius = ui::Dp(7);
    ui::FillRound(dc, r, radius, on ? ui::kAccent : (hovered ? ui::kAccentSoft : ui::kWhite));
    ui::StrokeRound(dc, r, radius, on || hovered ? ui::kAccent : ui::kLine, 1);
    ui::TextBox(dc, text, r, ui::F11, on ? ui::kWhite : ui::kInk,
                DT_CENTER | DT_SINGLELINE | DT_VCENTER | DT_NOPREFIX | DT_END_ELLIPSIS, on);
}

void DrawCheckbox(HDC dc, const RECT& box, bool on, bool hovered) {
    const int radius = ui::Dp(4);
    ui::FillRound(dc, box, radius, on ? ui::kAccent : ui::kWhite);
    ui::StrokeRound(dc, box, radius, on ? ui::kAccent : (hovered ? ui::kAccent : ui::kLine), 1);
    if (!on) return;
    HPEN pen = CreatePen(PS_SOLID, ui::Dp(2), ui::kWhite);
    HGDIOBJ old = SelectObject(dc, pen);
    const int x = box.left, y = box.top, s = box.right - box.left;
    MoveToEx(dc, x + s * 24 / 100, y + s * 52 / 100, nullptr);
    LineTo(dc, x + s * 43 / 100, y + s * 72 / 100);
    LineTo(dc, x + s * 76 / 100, y + s * 30 / 100);
    SelectObject(dc, old);
    DeleteObject(pen);
}

/* 环形进度：frac = 还剩多少；中间那个数字就是剩多少分钟 */
void DrawRing(HDC dc, const RECT& box, double frac, const std::wstring& label, bool on,
              ui::FontId font = ui::F12, int stroke = 3) {
    const int weight = ui::Dp(stroke);
    const int cx = (box.left + box.right) / 2;
    const int cy = (box.top + box.bottom) / 2;
    int rad = ((box.right - box.left) < (box.bottom - box.top) ? (box.right - box.left)
                                                              : (box.bottom - box.top)) / 2;
    rad -= weight;
    if (rad < 4) return;

    HGDIOBJ oldBrush = SelectObject(dc, GetStockObject(NULL_BRUSH));
    HPEN track = CreatePen(PS_SOLID, weight, ui::kLine);
    HGDIOBJ oldPen = SelectObject(dc, track);
    Ellipse(dc, cx - rad, cy - rad, cx + rad, cy + rad);
    SelectObject(dc, oldPen);
    DeleteObject(track);

    if (on && frac > 0.004) {
        if (frac > 0.999) frac = 0.999;
        const double kPi = 3.14159265358979;
        auto pt = [&](double deg) {
            const double a = deg * kPi / 180.0;
            POINT p;
            p.x = cx + static_cast<int>(rad * std::cos(a));
            p.y = cy + static_cast<int>(rad * std::sin(a));
            return p;
        };
        const POINT p0 = pt(-90.0);                   /* 从 12 点开始，顺时针走 */
        const POINT p1 = pt(-90.0 + 360.0 * frac);
        HPEN arc = CreatePen(PS_SOLID, weight, ui::kAccent);
        oldPen = SelectObject(dc, arc);
        SetArcDirection(dc, AD_CLOCKWISE);
        Arc(dc, cx - rad, cy - rad, cx + rad, cy + rad, p0.x, p0.y, p1.x, p1.y);
        SelectObject(dc, oldPen);
        DeleteObject(arc);
    }
    SelectObject(dc, oldBrush);

    ui::TextBox(dc, label, RECT{ box.left, box.top, box.right, box.bottom }, font,
                on ? ui::kInk : ui::kInkFaint, DT_CENTER | DT_SINGLELINE | DT_VCENTER | DT_NOPREFIX,
                true);
}

/* 量一下放不放得下；放不下就一级级缩字号，最后交给省略号 */
ui::FontId FitFont(HDC dc, const std::wstring& text, int avail, bool bold, int* outWidth) {
    const ui::FontId ladder[4] = { ui::F20, ui::F18, ui::F16, ui::F14 };
    for (int i = 0; i < 4; ++i) {
        const int w = ui::TextWidth(dc, text, ladder[i], bold);
        if (w <= avail) {
            if (outWidth) *outWidth = w;
            return ladder[i];
        }
    }
    if (outWidth) *outWidth = ui::TextWidth(dc, text, ui::F14, bold);
    return ui::F14;
}

/* 现在算不算饭点（顺带把「已叫号」也算进去，免得错过） */
bool CardMeal() {
    const NowInfo ni = ComputeNow();
    int which = 0, from = 0, to = 0;
    if (ni.wday < 0) return false;
    if (queue::InMeal(ni.minuteOfDay, &which, &from, &to)) return true;
    return queue::Get().state == queue::ST_CALLED;
}

/* 排队一行字（顶栏 / 侧栏 / 概述卡共用） */
std::wstring QueueText(bool* called) {
    const queue::Info q = queue::Get();
    if (called) *called = (q.state == queue::ST_CALLED);
    switch (q.state) {
        case queue::ST_CALLED: return L"已叫号";
        case queue::ST_ENTERED: return L"已进入";
        case queue::ST_WAITING:
            return q.order > 0 ? ui::Format(L"排队中 · 当前第%d名", q.order)
                               : std::wstring(L"排队中");
        case queue::ST_IDLE: return L"未排队";
        default: return q.fresh ? std::wstring(L"—") : std::wstring(L"离线");
    }
}

/* 顶栏的 80px 药丸放不下长句，用紧凑写法 */
std::wstring QueueTextTop() {
    const queue::Info q = queue::Get();
    switch (q.state) {
        case queue::ST_CALLED: return L"已叫号";
        case queue::ST_ENTERED: return L"已进入";
        case queue::ST_WAITING: return q.order > 0 ? ui::Format(L"排队 第%d名", q.order)
                                                   : std::wstring(L"排队中");
        case queue::ST_IDLE: return L"未排队";
        default: return q.fresh ? std::wstring(L"—") : std::wstring(L"离线");
    }
}

/* 饭点带上的「午饭 / 晚饭 + 批次」 */
std::wstring MealLine() {
    const NowInfo ni = ComputeNow();
    int which = 0;
    if (!queue::InMeal(ni.minuteOfDay, &which, nullptr, nullptr)) which = ni.minuteOfDay < 900 ? 0 : 1;
    return which == 0 ? (L"午饭 · 第2批 " + queue::BatchText2(0))
                      : (L"晚饭 · 第1批 " + queue::BatchText(1));
}

struct TopLayout {
    RECT icon, ring, name, next, pill, clock, collapse, askRow, snap, move, grip;
    RECT btn[4];
};

TopLayout ComputeTopLayout(int w) {
    TopLayout T = {};
    const int pad = ui::Dp(10);
    const int barH = ui::Dp(kTopH);
    const int cy = barH / 2;

    int x = w - pad;
    T.grip = RECT{ w - ui::Dp(8), 0, w, barH };   /* 右边缘：拖它改宽度 */
    T.collapse = RECT{ x - ui::Dp(22), cy - ui::Dp(9), x - ui::Dp(2), cy + ui::Dp(9) };
    x -= ui::Dp(22) + ui::Dp(6);
    for (int i = 3; i >= 0; --i) {
        T.btn[i] = RECT{ x - ui::Dp(26), cy - ui::Dp(13), x, cy + ui::Dp(13) };
        x -= ui::Dp(26) + ui::Dp(4);
    }
    x -= ui::Dp(6);
    T.clock = RECT{ x - ui::Dp(42), 0, x, barH };
    x -= ui::Dp(42) + ui::Dp(10);

    const int pillW = ui::Dp(80);
    T.pill = RECT{ x - pillW, cy - ui::Dp(9), x, cy + ui::Dp(9) };
    x -= pillW + ui::Dp(10);

    /* 左侧：图标 → 圆形进度（和侧栏同一种环）→ 科目 → 下节课 */
    T.icon = RECT{ pad, cy - ui::Dp(8), pad + ui::Dp(16), cy + ui::Dp(8) };
    int nx = pad + ui::Dp(16) + ui::Dp(7);
    const int ringD = ui::Dp(30);
    T.ring = RECT{ nx, cy - ringD / 2, nx + ringD, cy + ringD / 2 };
    nx += ringD + ui::Dp(7);
    T.name = RECT{ nx, 0, nx + ui::Dp(96), barH };
    nx += ui::Dp(96) + ui::Dp(9);
    T.next = RECT{ nx, 0, x - ui::Dp(2), barH };

    if (g_state.ask) {
        const int top = barH;
        T.askRow = RECT{ pad, top, w - pad, top + ui::Dp(kAskH) };
        const int by = top + ui::Dp(4);
        T.move = RECT{ w - pad - ui::Dp(84), by, w - pad, by + ui::Dp(22) };
        T.snap = RECT{ T.move.left - ui::Dp(8) - ui::Dp(78), by, T.move.left - ui::Dp(8),
                       by + ui::Dp(22) };
    }
    return T;
}

int HitTestTop(POINT pt) {
    const TopLayout T = ComputeTopLayout(TopW());
    if (InRect(T.btn[0], pt)) return HIT_RANDOM;
    if (InRect(T.btn[1], pt)) return HIT_HOMEWORK;
    if (InRect(T.btn[2], pt)) return HIT_PEN;
    if (InRect(T.btn[3], pt)) return HIT_SETTINGS;
    if (InRect(T.pill, pt)) return HIT_QUEUE;
    if (InRect(T.collapse, pt)) return HIT_BALL;
    if (InRect(T.grip, pt)) return HIT_GRIP;
    if (g_state.ask) {
        if (InRect(T.snap, pt)) return HIT_SNAP;
        if (InRect(T.move, pt)) return HIT_MOVE;
    }
    return HIT_NONE;
}

/* 12:20 午自修、17:25 晚自修：各响一次（按「日期 + 时段」记，重启不重复） */
void MaybeRing(int minute_of_day) {
    const SYSTEMTIME st = NowTime();
    for (int i = 0; i < 2; ++i) {
        if (minute_of_day != tt::Bell(i)) continue;
        const std::wstring key = ui::Format(L"Rung%04d%02d%02d_%d", st.wYear, st.wMonth, st.wDay, i);
        std::wstring v;
        if (!ui::RegistryReadStr(kAppKey, key.c_str(), &v)) {
            ui::RegistryWriteStr(kAppKey, key.c_str(), L"1");
            bell::Ring();
        }
    }
}

void DrawTop(HDC dc, int w, int h) {
    const TopLayout T = ComputeTopLayout(w);
    const State st = g_state;
    const int barH = ui::Dp(kTopH);
    ui::Card(dc, w, h, ui::Dp(kRadius));

    const NowInfo ni = ComputeNow();
    std::wstring teacher;
    const std::wstring cur = CurrentValue(ni, &teacher);
    const std::wstring next = NextValue(ni);
    const SYSTEMTIME now = NowTime();

    /* 图标：一张小卡片的样子 */
    ui::StrokeRound(dc, T.icon, ui::Dp(4), ui::kAccent, 1);
    {
        HPEN pen = CreatePen(PS_SOLID, 1, ui::kAccent);
        HGDIOBJ old = SelectObject(dc, pen);
        MoveToEx(dc, T.icon.left + ui::Dp(3), T.icon.bottom - ui::Dp(5), nullptr);
        LineTo(dc, T.icon.right - ui::Dp(3), T.icon.bottom - ui::Dp(5));
        SelectObject(dc, old);
        DeleteObject(pen);
    }

    /* 圆形进度：和侧栏同一种环 —— 上课时是「还剩多少分钟」，
       课间（两节课之间）是「距上课还有几分钟」，没课就显示当前的分 */
    {
        std::wstring ringText;
        if (ni.hasCurrent) {
            ringText = ui::Format(L"%d", ni.remainMin);
        } else if (ni.onBreak) {
            ringText = ui::Format(L"%d", ni.breakRemainMin);
        } else {
            ringText = ui::Format(L"%d", now.wMinute);
        }
        DrawRing(dc, T.ring, RemainFraction(ni), ringText, ni.hasCurrent || ni.onBreak,
                 ui::F10, 3);
    }

    /* 科目（放不下就缩字号 / 省略号）；课间显示「课间」+ 距上课几分钟 */
    const int nameW = T.next.left - T.name.left - ui::Dp(4);
    int curW = 0;
    const ui::FontId cf = FitFont(dc, cur, nameW, true, &curW);
    ui::TextBox(dc, cur, T.name, cf, ni.onBreak ? ui::kAccent : ui::kInk,
                DT_LEFT | DT_SINGLELINE | DT_VCENTER | DT_NOPREFIX | DT_END_ELLIPSIS, true);

    /* 下节课 */
    if (T.next.right - T.next.left > ui::Dp(60)) {
        ui::TextBox(dc, next, T.next, ui::F11, ui::kInkSoft,
                    DT_LEFT | DT_SINGLELINE | DT_VCENTER | DT_NOPREFIX | DT_END_ELLIPSIS);
    }

    /* 排队药丸 */
    {
        const queue::Info q = queue::Get();
        const std::wstring qt = QueueTextTop();
        COLORREF bg = ui::kPaper2, bd = ui::kLine, fg = ui::kInkSoft;
        if (q.state == queue::ST_CALLED) { bg = RGB(0xEF, 0xF3, 0xE7); bd = RGB(0xCB, 0xDC, 0xB4); fg = RGB(0x4A, 0x62, 0x34); }
        else if (q.state == queue::ST_WAITING) { bg = RGB(0xFB, 0xEE, 0xE6); bd = RGB(0xF0, 0xD6, 0xC6); fg = RGB(0xA8, 0x50, 0x1F); }
        if (st.hover == HIT_QUEUE) bd = ui::kAccent;
        ui::FillRound(dc, T.pill, ui::Dp(9), bg);
        ui::StrokeRound(dc, T.pill, ui::Dp(9), bd, 1);
        ui::TextBox(dc, qt, T.pill, ui::F11, fg, DT_CENTER | DT_SINGLELINE | DT_VCENTER | DT_NOPREFIX, true);
    }

    /* 钟点 */
    ui::TextBox(dc, ui::Format(L"%02d:%02d", now.wHour, now.wMinute), T.clock, ui::F11, ui::kInkSoft,
                DT_RIGHT | DT_SINGLELINE | DT_VCENTER | DT_NOPREFIX);

    /* 四个按钮 */
    const ui::IconKind kinds[4] = { ui::IC_DICE, ui::IC_LIST, ui::IC_PEN, ui::IC_COG };
    const int hovHit[4] = { HIT_RANDOM, HIT_HOMEWORK, HIT_PEN, HIT_SETTINGS };
    for (int i = 0; i < 4; ++i) {
        const bool hov = (st.hover == hovHit[i]);
        const bool on = (i == 2 && annotation::IsActive());
        ui::FillRound(dc, T.btn[i], ui::Dp(7), on ? ui::kAccent : (hov ? ui::kAccentSoft : ui::kWhite));
        ui::StrokeRound(dc, T.btn[i], ui::Dp(7), on || hov ? ui::kAccent : ui::kLine, 1);
        RECT ir = T.btn[i];
        const int sz = ui::Dp(15);
        ir.left = (T.btn[i].left + T.btn[i].right) / 2 - sz / 2;
        ir.top = (T.btn[i].top + T.btn[i].bottom) / 2 - sz / 2;
        ir.right = ir.left + sz;
        ir.bottom = ir.top + sz;
        ui::Icon(dc, ir, kinds[i], on ? ui::kWhite : ui::kInk);
    }

    /* 收起（—）：收成左上角那颗只显示进度的小球 */
    if (st.hover == HIT_BALL) {
        ui::FillRound(dc, RECT{ T.collapse.left - ui::Dp(2), T.collapse.top - ui::Dp(2),
                                T.collapse.right + ui::Dp(2), T.collapse.bottom + ui::Dp(2) },
                      ui::Dp(6), ui::kAccentSoft);
    }
    ui::TextBox(dc, L"—", T.collapse, ui::F13, st.hover == HIT_BALL ? ui::kAccent : ui::kInkFaint,
                DT_CENTER | DT_SINGLELINE | DT_VCENTER | DT_NOPREFIX);

    /* 第一次运行：问一次位置 */
    if (!g_state.ask) return;
    HPEN pen = CreatePen(PS_SOLID, 1, ui::kLine);
    HGDIOBJ old = SelectObject(dc, pen);
    MoveToEx(dc, ui::Dp(10), barH, nullptr);
    LineTo(dc, w - ui::Dp(10), barH);
    SelectObject(dc, old);
    DeleteObject(pen);

    ui::TextBox(dc, L"把悬浮窗放在这里？以后就不问了",
                RECT{ ui::Dp(10), barH, T.snap.left - ui::Dp(8), barH + ui::Dp(kAskH) }, ui::F11,
                ui::kInkSoft, DT_LEFT | DT_SINGLELINE | DT_VCENTER | DT_NOPREFIX);
    ui::FillRound(dc, T.snap, ui::Dp(6), ui::kAccent);
    ui::TextBox(dc, L"记住", T.snap, ui::F11, ui::kWhite,
                DT_CENTER | DT_SINGLELINE | DT_VCENTER | DT_NOPREFIX, true);
    ui::FillRound(dc, T.move, ui::Dp(6), ui::kWhite);
    ui::StrokeRound(dc, T.move, ui::Dp(6), ui::kLine, 1);
    ui::TextBox(dc, L"换个角", T.move, ui::F11, ui::kInk,
                DT_CENTER | DT_SINGLELINE | DT_VCENTER | DT_NOPREFIX);
}

/* 侧栏：58 × 288 的竖条 */
void PaintRail(HDC dc, int w, int h) {
    const State s = g_state;
    const MiniLayout M = ComputeRailLayout();
    const int pad = ui::Dp(7);

    ui::Card(dc, w, h, ui::Dp(kRadius));

    const NowInfo ni = ComputeNow();
    std::wstring teacher;
    const std::wstring cur = CurrentValue(ni, &teacher);

    /* 环形：剩多少分钟；课间是距上课的倒计时；都没课就显示当前时间（分） */
    const SYSTEMTIME st = NowTime();
    std::wstring ringText;
    if (ni.hasCurrent) {
        ringText = ui::Format(L"%d", ni.remainMin);
    } else if (ni.onBreak) {
        ringText = ui::Format(L"%d", ni.breakRemainMin);
    } else {
        ringText = ui::Format(L"%d", st.wMinute);
    }
    DrawRing(dc, M.ring, RemainFraction(ni), ringText, ni.hasCurrent || ni.onBreak);

    /* 科目（两个字上下排不下，就截断）+ 时间 */
    std::wstring subject = ni.hasCurrent ? cur : (ni.onBreak ? std::wstring(L"课间") : std::wstring(L"没课"));
    ui::TextBox(dc, subject, RECT{ pad, ui::Dp(58), w - pad, ui::Dp(74) }, ui::F11,
                (ni.hasCurrent || ni.onBreak) ? ui::kInk : ui::kInkFaint,
                DT_CENTER | DT_SINGLELINE | DT_VCENTER | DT_NOPREFIX | DT_END_ELLIPSIS, true);
    ui::TextBox(dc, ui::Format(L"%02d:%02d", st.wHour, st.wMinute),
                RECT{ pad, ui::Dp(74), w - pad, ui::Dp(90) }, ui::F10, ui::kInkSoft,
                DT_CENTER | DT_SINGLELINE | DT_VCENTER | DT_NOPREFIX);

    /* 分隔线 */
    {
        HPEN pen = CreatePen(PS_SOLID, 1, ui::kLine);
        HGDIOBJ old = SelectObject(dc, pen);
        MoveToEx(dc, pad, ui::Dp(96), nullptr);
        LineTo(dc, w - pad, ui::Dp(96));
        SelectObject(dc, old);
        DeleteObject(pen);
    }

    /* 排队药丸：58px 宽也放得下（第3位 / 已叫号 / 未排队 / 离线） */
    {
        bool called = false;
        const std::wstring qt = QueueText(&called);
        const queue::Info q = queue::Get();
        COLORREF bg = ui::kPaper2, bd = ui::kLine, fg = ui::kInkSoft;
        if (q.state == queue::ST_CALLED) { bg = RGB(0xEF, 0xF3, 0xE7); bd = RGB(0xCB, 0xDC, 0xB4); fg = RGB(0x4A, 0x62, 0x34); }
        else if (q.state == queue::ST_WAITING) { bg = RGB(0xFB, 0xEE, 0xE6); bd = RGB(0xF0, 0xD6, 0xC6); fg = RGB(0xA8, 0x50, 0x1F); }
        if (s.hover == HIT_QUEUE) bd = ui::kAccent;
        ui::FillRound(dc, M.pill, ui::Dp(4), bg);
        ui::StrokeRound(dc, M.pill, ui::Dp(4), bd, 1);
        std::wstring shortQ = qt;
        if (q.state == queue::ST_WAITING)
            shortQ = q.order > 0 ? ui::Format(L"第%d名", q.order) : std::wstring(L"排队中");
        else if (q.state == queue::ST_CALLED) shortQ = L"已叫号";
        else if (q.state == queue::ST_ENTERED) shortQ = L"已进入";
        ui::TextBox(dc, shortQ, M.pill, ui::F10, fg,
                    DT_CENTER | DT_SINGLELINE | DT_VCENTER | DT_NOPREFIX | DT_END_ELLIPSIS, true);
    }

    const bool penOn = annotation::IsActive();
    DrawTile(dc, M.btn[0], ui::IC_DICE, s.hover == HIT_RANDOM, s.pressed == HIT_RANDOM, false);
    DrawTile(dc, M.btn[1], ui::IC_LIST, s.hover == HIT_HOMEWORK, s.pressed == HIT_HOMEWORK, false);
    DrawTile(dc, M.btn[2], ui::IC_PEN, s.hover == HIT_PEN, s.pressed == HIT_PEN, penOn);
    DrawTile(dc, M.btn[3], ui::IC_COG, s.hover == HIT_SETTINGS, s.pressed == HIT_SETTINGS, false);

    /* 展开箭头（点一下回到大卡片） */
    const bool hov = s.hover == HIT_EXPAND;
    if (hov) {
        ui::FillRound(dc, M.expand, ui::Dp(6), ui::kAccentSoft);
    }
    DrawChevron(dc, M.expand, -1, hov ? ui::kAccent : ui::kInkFaint);
}

/* 小球：正面一颗圆，只有一圈进度 + 中间的分钟数（左上角，不挡东西） */
void PaintBall(HDC dc, int w, int h) {
    HBRUSH br = CreateSolidBrush(ui::kPaper);
    HPEN pen = CreatePen(PS_SOLID, 1, ui::kLine);
    HGDIOBJ ob = SelectObject(dc, br);
    HGDIOBJ op = SelectObject(dc, pen);
    Ellipse(dc, 0, 0, w, h);
    SelectObject(dc, ob);
    SelectObject(dc, op);
    DeleteObject(br);
    DeleteObject(pen);

    const NowInfo ni = ComputeNow();
    std::wstring label;
    if (ni.hasCurrent) {
        label = ui::Format(L"%d", ni.remainMin);
    } else if (ni.onBreak) {
        label = ui::Format(L"%d", ni.breakRemainMin);
    } else {
        label = ui::Format(L"%d", NowTime().wMinute);
    }
    const BallLayout B = ComputeBallLayout();
    DrawRing(dc, B.ring, RemainFraction(ni), label, ni.hasCurrent || ni.onBreak, ui::F16, 4);
}

void PaintCard(HDC dc, int w, int h) {
    if (g_state.form == F_BALL) {
        PaintBall(dc, w, h);
        return;
    }
    if (g_state.form == F_TOP) {
        DrawTop(dc, w, h);
        return;
    }
    if (g_state.form == F_RAIL) {
        PaintRail(dc, w, h);
        return;
    }

    const State s = g_state;
    const Layout L = ComputeLayout(s.mode);
    const int pad = ui::Dp(14);

    ui::Card(dc, w, h, ui::Dp(kRadius));

    /* 标题 */
    const std::wstring title = (s.mode == 0) ? L"概述 Overview" : L"设置 Settings";
    ui::TextBox(dc, title, RECT{ pad, ui::Dp(9), w - pad - ui::Dp(24), ui::Dp(28) }, ui::F12,
                ui::kInkSoft, DT_LEFT | DT_SINGLELINE | DT_VCENTER | DT_NOPREFIX, true);
    if (s.mode == 0) {
        /* 概述页没有「关闭」：只有「收起成侧边栏」 */
        if (s.hover == HIT_MINI) {
            ui::FillRound(dc, RECT{ L.mini.left - ui::Dp(2), L.mini.top - ui::Dp(2),
                                    L.mini.right + ui::Dp(2), L.mini.bottom + ui::Dp(2) },
                          ui::Dp(6), ui::kAccentSoft);
        }
        DrawChevron(dc, L.mini, 1, s.hover == HIT_MINI ? ui::kAccent : ui::kInkFaint);
    } else {
        DrawCross(dc, L.close, s.hover == HIT_CLOSE ? ui::kInk : ui::kInkFaint);
    }

    if (s.mode == 0) {
        const NowInfo ni = ComputeNow();
        std::wstring teacher;
        const std::wstring cur = CurrentValue(ni, &teacher);
        const std::wstring next = NextValue(ni);

        /* 当前科目 */
        ui::TextBox(dc, L"当前科目", RECT{ pad, ui::Dp(36), pad + ui::Dp(60), ui::Dp(52) },
                    ui::F11, ui::kInkSoft, DT_LEFT | DT_SINGLELINE | DT_VCENTER | DT_NOPREFIX);
        const int valueLeft = pad + ui::Dp(58);
        const int valueRight = w - pad - ui::Dp(96);
        int curW = 0;
        const ui::FontId curFont = FitFont(dc, cur, valueRight - valueLeft, true, &curW);
        ui::TextBox(dc, cur, RECT{ valueLeft, ui::Dp(24), valueRight, ui::Dp(56) },
                    curFont, ui::kInk,
                    DT_LEFT | DT_SINGLELINE | DT_VCENTER | DT_NOPREFIX | DT_END_ELLIPSIS, true);
        if (!teacher.empty()) {
            /* 老师名跟在科目后面：用实际字宽定位；放不下就不画 */
            const int tx = valueLeft + curW + ui::Dp(7);
            if (tx < w - pad - ui::Dp(100)) {
                ui::TextBox(dc, teacher, RECT{ tx, ui::Dp(30), w - pad - ui::Dp(96), ui::Dp(50) },
                            ui::F11, ui::kInkFaint,
                            DT_LEFT | DT_SINGLELINE | DT_VCENTER | DT_NOPREFIX);
            }
        }
        if (ni.hasCurrent || ni.onBreak) {
            const std::wstring left = ni.hasCurrent
                                          ? ui::Format(L"剩余 %d min", ni.remainMin)
                                          : ui::Format(L"距上课 %d min", ni.breakRemainMin);
            ui::TextBox(dc, left, RECT{ w - pad - ui::Dp(96), ui::Dp(38), w - pad, ui::Dp(54) },
                        ui::F12, ui::kAccent,
                        DT_RIGHT | DT_SINGLELINE | DT_VCENTER | DT_NOPREFIX, true);
        }

        /* 下节课 */
        ui::TextBox(dc, L"下节课", RECT{ pad, ui::Dp(68), pad + ui::Dp(60), ui::Dp(84) }, ui::F11,
                    ui::kInkSoft, DT_LEFT | DT_SINGLELINE | DT_VCENTER | DT_NOPREFIX);
        ui::TextBox(dc, next, RECT{ valueLeft, ui::Dp(66), w - pad, ui::Dp(86) }, ui::F13,
                    ui::kInk, DT_LEFT | DT_SINGLELINE | DT_VCENTER | DT_END_ELLIPSIS | DT_NOPREFIX);

        /* 北京时间 + 排队一行（右边本来就空着） */
        const SYSTEMTIME st = NowTime();
        const std::wstring now = ui::Format(L"北京时间 %02d:%02d:%02d", st.wHour, st.wMinute,
                                            st.wSecond);
        ui::TextBox(dc, now, RECT{ pad, ui::Dp(92), pad + ui::Dp(150), ui::Dp(108) }, ui::F13,
                    ui::kInkSoft, DT_LEFT | DT_SINGLELINE | DT_VCENTER | DT_NOPREFIX);
        {
            bool called = false;
            const std::wstring qt = QueueText(&called);
            if (s.hover == HIT_QUEUE)
                ui::FillRound(dc, L.qtext, ui::Dp(6), ui::kAccentSoft);
            ui::TextBox(dc, qt, L.qtext,
                        ui::F11, called ? RGB(0x4A, 0x62, 0x34) : ui::kInkFaint,
                        DT_RIGHT | DT_SINGLELINE | DT_VCENTER | DT_NOPREFIX | DT_END_ELLIPSIS,
                        s.hover == HIT_QUEUE);
        }

        /* 饭点：多一条排队带 */
        if (CardMeal()) {
            const RECT q = L.qbar;
            ui::FillRound(dc, q, ui::Dp(8), s.hover == HIT_QUEUE ? ui::kAccentSoft : RGB(0xFB, 0xF7, 0xF0));
            ui::StrokeRound(dc, q, ui::Dp(8), s.hover == HIT_QUEUE ? ui::kAccent : ui::kLine, 1);
            ui::TextBox(dc, MealLine(), RECT{ q.left + ui::Dp(9), q.top, q.left + ui::Dp(120), q.bottom },
                        ui::F10, ui::kInkSoft, DT_LEFT | DT_SINGLELINE | DT_VCENTER | DT_NOPREFIX);
            bool called = false;
            const std::wstring qt = QueueText(&called);
            ui::TextBox(dc, qt, RECT{ q.left + ui::Dp(120), q.top, q.right - ui::Dp(9), q.bottom },
                        ui::F11, called ? RGB(0x4A, 0x62, 0x34) : ui::kInkSoft,
                        DT_RIGHT | DT_SINGLELINE | DT_VCENTER | DT_NOPREFIX, true);
        }

        /* 按钮 */
        DrawButton(dc, L.btn[0], L"随机抽选", s.hover == HIT_RANDOM, s.pressed == HIT_RANDOM, true);
        DrawButton(dc, L.btn[1], L"作业", s.hover == HIT_HOMEWORK, s.pressed == HIT_HOMEWORK,
                   false);
        DrawButton(dc, L.btn[2], L"笔", s.hover == HIT_PEN, s.pressed == HIT_PEN,
                   annotation::IsActive());
        DrawButton(dc, L.btn[3], L"设置", s.hover == HIT_SETTINGS, s.pressed == HIT_SETTINGS,
                   false);
        return;
    }

    /* ---------------- 设置页 ---------------- */
    bool autoOn = false;
    {
        std::wstring v;
        autoOn = ui::RegistryReadStr(kRunKey, kRunName, &v) && !v.empty();
    }

    DrawCheckbox(dc, L.autoBox, autoOn, s.hover == HIT_AUTOSTART);
    ui::TextBox(dc, L"开机自启",
                RECT{ L.autoBox.right + ui::Dp(9), L.autoRow.top,
                      w - pad - ui::Dp(70), L.autoRow.bottom },
                ui::F14, ui::kInk, DT_LEFT | DT_SINGLELINE | DT_VCENTER | DT_NOPREFIX);
    ui::TextBox(dc, autoOn ? L"已开启" : L"未开启",
                RECT{ w - pad - ui::Dp(64), L.autoRow.top, w - pad, L.autoRow.bottom }, ui::F11,
                ui::kInkFaint, DT_RIGHT | DT_SINGLELINE | DT_VCENTER | DT_NOPREFIX);

    /* 显示形态：四个模式 */
    ui::TextBox(dc, L"显示形态", L.formLabel, ui::F10, ui::kInkSoft,
                DT_LEFT | DT_SINGLELINE | DT_VCENTER | DT_NOPREFIX);
    const wchar_t* forms[4] = { L"卡片", L"侧栏", L"顶栏", L"小球" };
    for (int i = 0; i < 4; ++i) {
        DrawSeg(dc, L.form[i], forms[i], g_state.form == i, s.hover == HIT_FORM0 + i);
    }

    /* 画笔功能：关闭 / 屏幕笔 / SeewoPen 五指捏合（默认） */
    ui::TextBox(dc, L"画笔功能", L.penLabel, ui::F10, ui::kInkSoft,
                DT_LEFT | DT_SINGLELINE | DT_VCENTER | DT_NOPREFIX);
    /* 第三格是默认值，名字里就写清楚：SeewoPen · 五指捏合（默认） */
    const wchar_t* pens[3] = { L"关闭", L"屏幕笔", L"五指捏合 · 默认" };
    for (int i = 0; i < 3; ++i) {
        DrawSeg(dc, L.pen[i], pens[i], g_state.pen == i, s.hover == HIT_PEN0 + i);
    }

    /* 显示优先级 */
    ui::TextBox(dc, L"显示优先级", L.prioLabel, ui::F10, ui::kInkSoft,
                DT_LEFT | DT_SINGLELINE | DT_VCENTER | DT_NOPREFIX);
    const wchar_t* names[3] = { L"置顶", L"次于全屏", L"普通窗口" };
    for (int i = 0; i < 3; ++i) {
        DrawSeg(dc, L.prio[i], names[i], g_state.prio == i, s.hover == HIT_PRIO0 + i);
    }

    ui::TextBox(dc, L"次于全屏：打游戏 / 看全屏视频时自动让位", L.hint1, ui::F10, ui::kInkFaint,
                DT_LEFT | DT_SINGLELINE | DT_VCENTER | DT_NOPREFIX | DT_END_ELLIPSIS);
    ui::TextBox(dc, L"拖边缘改大小；点排队药丸打开开放系统", L.hint2, ui::F10,
                ui::kInkFaint, DT_LEFT | DT_SINGLELINE | DT_VCENTER | DT_NOPREFIX | DT_END_ELLIPSIS);

    DrawButton(dc, L.tools, L"课表编辑", s.hover == HIT_TT, s.pressed == HIT_TT, false);
    DrawButton(dc, L.tools2, L"开放系统", s.hover == HIT_SYSTEM, s.pressed == HIT_SYSTEM, true);

    DrawButton(dc, L.back, L"返回概述", s.hover == HIT_BACK, s.pressed == HIT_BACK, false);
    DrawButton(dc, L.quit, L"最小化到托盘", s.hover == HIT_QUIT, s.pressed == HIT_QUIT, false);

    ui::TextBox(dc, L"要退出：托盘图标右键 → 退出", L.foot1, ui::F10, ui::kInkFaint,
                DT_LEFT | DT_SINGLELINE | DT_VCENTER | DT_NOPREFIX);
    ui::TextBox(dc, L"v2.1.0 · JinSuper", L.foot2, ui::F10, ui::kInkFaint,
                DT_RIGHT | DT_SINGLELINE | DT_VCENTER | DT_NOPREFIX);
}

int TopW() {
    if (g_shot) return ui::Dp(640);
    RECT work = { 0, 0, 0, 0 };
    SystemParametersInfoW(SPI_GETWORKAREA, 0, &work, 0);
    int w = (work.right - work.left) * g_state.topPct / 100;
    if (w < ui::Dp(560)) w = ui::Dp(560);
    if (w > ui::Dp(1000)) w = ui::Dp(1000);
    return w;
}
int WindowHeight() {
    switch (g_state.form) {
        case F_RAIL: return ui::Dp(kRailH);
        case F_TOP: return ui::Dp(kTopH) + (g_state.ask ? ui::Dp(kAskH) : 0);
        case F_BALL: return ui::Dp(kBallD);
        default:
            return ui::Dp(g_state.mode == 0 ? (CardMeal() ? kHOverviewMeal : kHOverview)
                                           : kHSettings);
    }
}
int WindowWidth() {
    switch (g_state.form) {
        case F_RAIL: return ui::Dp(kRailW);
        case F_TOP: return TopW();
        case F_BALL: return ui::Dp(kBallD);
        default: return ui::Dp(kW);
    }
}

/* ------------------------------------------------------------- 行为 */
void ApplyPriority(HWND hwnd) {
    bool top = false;
    if (g_state.prio == 0) top = true;
    else if (g_state.prio == 1) top = !ui::ForegroundIsFullscreen(hwnd);
    SetWindowPos(hwnd, top ? HWND_TOPMOST : HWND_NOTOPMOST, 0, 0, 0, 0,
                 SWP_NOMOVE | SWP_NOSIZE | SWP_NOACTIVATE);
}

/* 当前缩放百分比（落注册表用） */
int SizePercent() { return static_cast<int>(ui::UiScale() * 100.0 + 0.5); }

/* 改大小时哪边不动：侧栏贴右边（它在屏幕右侧），顶栏和卡片贴左边
   —— 顶栏放右角也贴左边：拖的是右边缘，宽度就该跟着手指走 */
bool AnchorRight() { return g_state.form == F_RAIL; }

/* 窗口形状：小球是正圆，其余是 12px 圆角 */
int RadiusFor(int w, int h) {
    if (g_state.form == F_BALL) {
        const int d = w < h ? w : h;
        return d / 2; /* SetRoundRegion 里乘 2 ⇒ 就是整颗圆 */
    }
    return ui::Dp(kRadius);
}

void ResizeForMode(HWND hwnd, bool keepRightEdge) {
    RECT r;
    GetWindowRect(hwnd, &r);
    const int w = WindowWidth();
    const int h = WindowHeight();
    const int x = keepRightEdge ? r.right - w : r.left;
    SetWindowPos(hwnd, nullptr, x, r.top, w, h, SWP_NOZORDER | SWP_NOACTIVATE);
    ui::SetRoundRegion(hwnd, w, h, RadiusFor(w, h));
    ClampToWork(hwnd);
}

void ToggleAutoStart() {
    std::wstring v;
    const bool on = ui::RegistryReadStr(kRunKey, kRunName, &v) && !v.empty();
    if (on) {
        ui::RegistryDeleteValue(kRunKey, kRunName);
    } else {
        const std::wstring cmd = L"\"" + ui::ExePath() + L"\"";
        ui::RegistryWriteStr(kRunKey, kRunName, cmd);
    }
}

/* 换形态：记注册表、重新摆位（侧栏贴右上、小球贴左上、顶栏贴角） */
void SetForm(HWND hwnd, Form f) {
    g_state.form = f;
    g_state.mode = 0;
    g_state.ask = false;

    /* 第一次用到顶栏、而且从来没确认过位置：问一次（记住就不再问） */
    DWORD asked = 0;
    if (f == F_TOP && !ui::RegistryReadDword(kAppKey, L"Ask", &asked)) g_state.ask = true;

    ui::RegistryWrite(kAppKey, L"Lay", static_cast<DWORD>(f));
    if (f == F_CARD) {
        ResizeForMode(hwnd, true);
    } else {
        PlaceWindow(hwnd);
    }
    InvalidateRect(hwnd, nullptr, FALSE);
}

void DoHit(HWND hwnd, int hit) {
    switch (hit) {
        case HIT_QUEUE: OpenSystem(); break;
        case HIT_TT:
            /* 编辑器打开期间把悬浮窗的置顶摘掉：否则输入法候选框会被压下面 */
            SetWindowPos(hwnd, HWND_NOTOPMOST, 0, 0, 0, 0,
                         SWP_NOMOVE | SWP_NOSIZE | SWP_NOACTIVATE);
            editor::Open(hwnd);
            break;
        case HIT_SYSTEM: OpenSystem(); break;
        case HIT_RANDOM: OpenPage(PAGE_RANDOM); break;
        case HIT_HOMEWORK: OpenPage(PAGE_HOMEWORK); break;
        case HIT_PEN:
            if (g_state.pen == pen::SCREEN) {
                annotation::Toggle(hwnd);
            } else if (g_state.pen == pen::SEEWO) {
                /* 默认：五指捏合（注入五点触摸）。注入不了（没触摸屏 / 被策略挡）
                   就退回屏幕笔，免得按钮按了没反应。 */
                if (!pen::FiveFingerPinch()) annotation::Toggle(hwnd);
            }
            InvalidateRect(hwnd, nullptr, FALSE);
            break;
        case HIT_SETTINGS:
            if (g_state.form != F_CARD) {
                g_settingsFrom = g_state.form;
                g_settingsTemp = true;
                g_state.form = F_CARD;
                g_state.ask = false;
            }
            g_state.mode = 1;
            g_state.ask = false;
            ResizeForMode(hwnd, false);
            InvalidateRect(hwnd, nullptr, FALSE);
            break;
        case HIT_MINI: /* 概述 → 收成侧栏 */
            SetForm(hwnd, F_RAIL);
            break;
        case HIT_EXPAND: /* 小球 → 顶栏；侧栏 → 概述卡 */
            SetForm(hwnd, g_state.form == F_BALL ? F_TOP : F_CARD);
            break;
        case HIT_BALL: /* 顶栏「—」→ 左上角的小球 */
            SetForm(hwnd, F_BALL);
            break;
        case HIT_FORM0:
        case HIT_FORM1:
        case HIT_FORM2:
        case HIT_FORM3:
            g_settingsTemp = false;
            SetForm(hwnd, static_cast<Form>(hit - HIT_FORM0));
            break;
        case HIT_PEN0:
        case HIT_PEN1:
        case HIT_PEN2:
            g_state.pen = hit - HIT_PEN0;
            pen::Save(static_cast<pen::Mode>(g_state.pen));
            InvalidateRect(hwnd, nullptr, FALSE);
            break;
        case HIT_SNAP:
            g_state.ask = false;
            ui::RegistryWrite(kAppKey, L"Ask", 1);
            PlaceWindow(hwnd);
            InvalidateRect(hwnd, nullptr, FALSE);
            break;
        case HIT_MOVE:
            g_state.corner = (g_state.corner + 1) % 2;
            ui::RegistryWrite(kAppKey, L"Corner", static_cast<DWORD>(g_state.corner));
            PlaceWindow(hwnd);
            InvalidateRect(hwnd, nullptr, FALSE);
            break;
        case HIT_CLOSE: /* 设置页的 × 只回概述：概述和设置都不许关（用户要求） */
            g_state.mode = 0;
            if (g_settingsTemp) {
                g_settingsTemp = false;
                SetForm(hwnd, g_settingsFrom);
            } else {
                ResizeForMode(hwnd, false);
                InvalidateRect(hwnd, nullptr, FALSE);
            }
            break;
        case HIT_AUTOSTART: ToggleAutoStart(); InvalidateRect(hwnd, nullptr, FALSE); break;
        case HIT_PRIO0:
        case HIT_PRIO1:
        case HIT_PRIO2:
            g_state.prio = hit - HIT_PRIO0;
            ui::RegistryWrite(kAppKey, L"Prio", static_cast<DWORD>(g_state.prio));
            ApplyPriority(hwnd);
            InvalidateRect(hwnd, nullptr, FALSE);
            break;
        case HIT_BACK:
            g_state.mode = 0;
            if (g_settingsTemp) {
                g_settingsTemp = false;
                SetForm(hwnd, g_settingsFrom);
            } else {
                ResizeForMode(hwnd, false);
                InvalidateRect(hwnd, nullptr, FALSE);
            }
            break;
        case HIT_QUIT: /* 设置里只能最小化到托盘，真退出在托盘右键 */
            ShowWindow(hwnd, SW_HIDE);
            break;
        default: break;
    }
}

void TrayAdd(HWND hwnd) {
    g_nid.cbSize = sizeof(g_nid);
    g_nid.hWnd = hwnd;
    g_nid.uID = 1;
    g_nid.uFlags = NIF_ICON | NIF_MESSAGE | NIF_TIP;
    g_nid.uCallbackMessage = WM_TRAYICON;
    g_nid.hIcon = static_cast<HICON>(
        LoadImageW(GetModuleHandleW(nullptr), MAKEINTRESOURCEW(1), IMAGE_ICON,
                   GetSystemMetrics(SM_CXSMICON), GetSystemMetrics(SM_CYSMICON), 0));
    if (!g_nid.hIcon) g_nid.hIcon = LoadIconW(nullptr, IDI_APPLICATION);
    wcscpy_s(g_nid.szTip, L"JinSuper 智慧悬浮窗");
    Shell_NotifyIconW(NIM_ADD, &g_nid);
}

void TrayRemove() { Shell_NotifyIconW(NIM_DELETE, &g_nid); }

/* 托盘右键：四种形态（勾当前）+ 退出（设置页的「退出」只隐藏，真退出在这里） */
void TrayMenu(HWND hwnd) {
    HMENU m = CreatePopupMenu();
    const UINT cur = static_cast<UINT>(g_state.form);
    AppendMenuW(m, MF_STRING | (cur == F_CARD ? MF_CHECKED : 0), 1, L"概述卡");
    AppendMenuW(m, MF_STRING | (cur == F_RAIL ? MF_CHECKED : 0), 2, L"侧栏");
    AppendMenuW(m, MF_STRING | (cur == F_TOP ? MF_CHECKED : 0), 3, L"顶栏");
    AppendMenuW(m, MF_STRING | (cur == F_BALL ? MF_CHECKED : 0), 4, L"小球（只显示进度）");
    AppendMenuW(m, MF_SEPARATOR, 0, nullptr);
    AppendMenuW(m, MF_STRING, 9, L"退出");
    POINT pt = { 0, 0 };
    GetCursorPos(&pt);
    SetForegroundWindow(hwnd);
    TrackPopupMenu(m, TPM_RIGHTBUTTON | TPM_BOTTOMALIGN, pt.x, pt.y, 0, hwnd, nullptr);
    PostMessageW(hwnd, WM_NULL, 0, 0);
    DestroyMenu(m);
}

/* 整块窗口必须留在当前显示器的工作区里（用户要求：不许拖出桌面） */
void ClampToWork(HWND hwnd) {
    RECT wr;
    if (!GetWindowRect(hwnd, &wr)) return;
    HMONITOR mon = MonitorFromWindow(hwnd, MONITOR_DEFAULTTONEAREST);
    MONITORINFO mi = { sizeof(MONITORINFO) };
    if (!mon || !GetMonitorInfoW(mon, &mi)) return;
    const RECT work = mi.rcWork;
    const int w = wr.right - wr.left, h = wr.bottom - wr.top;
    int x = wr.left, y = wr.top;
    if (x + w > work.right) x = work.right - w;
    if (y + h > work.bottom) y = work.bottom - h;
    if (x < work.left) x = work.left;
    if (y < work.top) y = work.top;
    if (x != wr.left || y != wr.top) {
        SetWindowPos(hwnd, nullptr, x, y, 0, 0, SWP_NOSIZE | SWP_NOZORDER | SWP_NOACTIVATE);
    }
}

void PlaceWindow(HWND hwnd) {
    RECT work = { 0, 0, 0, 0 };
    SystemParametersInfoW(SPI_GETWORKAREA, 0, &work, 0);
    const int w = WindowWidth(), h = WindowHeight();
    int x = 0, y = 0;
    if (g_state.form == F_TOP) {
        x = (g_state.corner == 1) ? work.right - w - ui::Dp(12) : work.left + ui::Dp(12);
        y = work.top + ui::Dp(8);
    } else if (g_state.form == F_BALL) {
        /* 用户要求：小球固定在左上角 */
        x = work.left + ui::Dp(12);
        y = work.top + ui::Dp(8);
    } else if (g_state.form == F_RAIL) {
        x = work.right - w - ui::Dp(24);
        y = work.top + ui::Dp(60);
    } else {
        RECT r;
        if (GetWindowRect(hwnd, &r)) { x = r.left; y = r.top; }
        if (x + w > work.right || y + h > work.bottom) {
            x = work.right - w - ui::Dp(24);
            y = work.top + ui::Dp(24);
        }
    }
    SetWindowPos(hwnd, nullptr, x, y, w, h, SWP_NOZORDER | SWP_NOACTIVATE);
    ui::SetRoundRegion(hwnd, w, h, ui::Dp(kRadius));
    ClampToWork(hwnd);
}

void SavePosition(HWND hwnd) {
    ClampToWork(hwnd);
    RECT r;
    if (!GetWindowRect(hwnd, &r)) return;
    ui::RegistryWrite(kAppKey, L"X", static_cast<DWORD>(r.left));
    ui::RegistryWrite(kAppKey, L"Y", static_cast<DWORD>(r.top));
}

LRESULT CALLBACK WndProc(HWND hwnd, UINT msg, WPARAM wp, LPARAM lp) {
    switch (msg) {
        case WM_CREATE:
            SetTimer(hwnd, 1, 500, nullptr);
            return 0;

        case WM_TIMER:
            if (!editor::IsOpen()) ApplyPriority(hwnd);
            MaybeRing((NowTime().wHour * 60 + NowTime().wMinute));
            InvalidateRect(hwnd, nullptr, FALSE);
            return 0;

        case WM_APP + 1: /* 后台线程拉到新排队数据 */
            InvalidateRect(hwnd, nullptr, FALSE);
            return 0;

        case WM_APP + 3: /* 课表 / 时间编辑器保存了 */
            InvalidateRect(hwnd, nullptr, FALSE);
            return 0;

        case WM_MOVING: { /* 拖窗口：整块卡片不许离开桌面 */
            RECT* r = reinterpret_cast<RECT*>(lp);
            HMONITOR mon = MonitorFromRect(r, MONITOR_DEFAULTTONEAREST);
            MONITORINFO mi = { sizeof(MONITORINFO) };
            if (mon && GetMonitorInfoW(mon, &mi)) {
                const RECT work = mi.rcWork;
                const int w = r->right - r->left, h = r->bottom - r->top;
                if (r->right > work.right) { r->right = work.right; r->left = r->right - w; }
                if (r->bottom > work.bottom) { r->bottom = work.bottom; r->top = r->bottom - h; }
                if (r->left < work.left) { r->left = work.left; r->right = r->left + w; }
                if (r->top < work.top) { r->top = work.top; r->bottom = r->top + h; }
            }
            return TRUE;
        }

        case WM_DISPLAYCHANGE:
        case WM_SETTINGCHANGE:
            if (msg != WM_SETTINGCHANGE || wp == SPI_SETWORKAREA) {
                ClampToWork(hwnd);
                InvalidateRect(hwnd, nullptr, FALSE);
            }
            return 0;

        case WM_TRAYICON:
            if (LOWORD(lp) == WM_RBUTTONUP || LOWORD(lp) == WM_LBUTTONUP) TrayMenu(hwnd);
            return 0;

        case WM_COMMAND: {
            const int id = LOWORD(wp);
            if (id == 9) { DestroyWindow(hwnd); return 0; }
            if (id >= 1 && id <= 4) { /* 托盘：概述卡 / 侧栏 / 顶栏 / 小球 */
                ShowWindow(hwnd, SW_SHOWNOACTIVATE);
                SetForm(hwnd, static_cast<Form>(id - 1));
            }
            return 0;
        }

        case WM_ERASEBKGND:
            return 1;

        case WM_PAINT: {
            PAINTSTRUCT ps;
            HDC dc = BeginPaint(hwnd, &ps);
            const int w = WindowWidth();
            const int h = WindowHeight();
            HDC mem = CreateCompatibleDC(dc);
            HBITMAP bmp = CreateCompatibleBitmap(dc, w, h);
            HGDIOBJ old = SelectObject(mem, bmp);
            PaintCard(mem, w, h);
            BitBlt(dc, 0, 0, w, h, mem, 0, 0, SRCCOPY);
            SelectObject(mem, old);
            DeleteObject(bmp);
            DeleteDC(mem);
            EndPaint(hwnd, &ps);
            return 0;
        }

        case WM_MOUSEMOVE: {
            /* 正在拖边缘改大小：按光标移动量改缩放 / 顶栏宽度 */
            if (g_sizing) {
                POINT cur;
                GetCursorPos(&cur);
                const int dx = cur.x - g_sizeStart.x;
                if (g_state.form == F_TOP) {
                    RECT work = { 0, 0, 0, 0 };
                    SystemParametersInfoW(SPI_GETWORKAREA, 0, &work, 0);
                    const int span = work.right - work.left;
                    int pct = g_sizeStartPct + (span > 0 ? dx * 100 / span : 0);
                    if (pct < 30) pct = 30;
                    if (pct > 96) pct = 96;
                    if (pct != g_state.topPct) {
                        g_state.topPct = pct;
                        ResizeForMode(hwnd, AnchorRight());
                        InvalidateRect(hwnd, nullptr, FALSE);
                    }
                } else if (g_sizeStartW > 0) {
                    const double before = ui::UiScale();
                    ui::SetUiScale(g_sizeStartScale * (g_sizeStartW + dx) / g_sizeStartW);
                    if (ui::UiScale() != before) {
                        ResizeForMode(hwnd, AnchorRight());
                        InvalidateRect(hwnd, nullptr, FALSE);
                    }
                }
                return 0;
            }
            POINT pt = { GET_X_LPARAM(lp), GET_Y_LPARAM(lp) };
            const int hit = HitTest(g_state.mode, pt);
            if (hit == HIT_GRIP) {
                SetCursor(LoadCursorW(nullptr,
                                      g_state.form == F_CARD ? IDC_SIZENWSE : IDC_SIZEWE));
            } else if (hit == HIT_QUEUE) {
                SetCursor(LoadCursorW(nullptr, IDC_HAND));
            } else {
                SetCursor(LoadCursorW(nullptr, IDC_ARROW));
            }
            if (hit != g_state.hover) {
                g_state.hover = hit;
                InvalidateRect(hwnd, nullptr, FALSE);
            }
            TRACKMOUSEEVENT tme = { sizeof(TRACKMOUSEEVENT), TME_LEAVE, hwnd, 0 };
            TrackMouseEvent(&tme);
            return 0;
        }

        case WM_CAPTURECHANGED:
            if (g_sizing) { /* 拖到一半被抢走捕获：也把大小记下来 */
                g_sizing = false;
                ui::RegistryWrite(kAppKey, L"Size", static_cast<DWORD>(SizePercent()));
                ui::RegistryWrite(kAppKey, L"TopPct", static_cast<DWORD>(g_state.topPct));
            }
            return 0;

        case WM_MOUSELEAVE:
            if (g_state.hover != HIT_NONE) {
                g_state.hover = HIT_NONE;
                InvalidateRect(hwnd, nullptr, FALSE);
            }
            return 0;

        case WM_LBUTTONDOWN: {
            POINT pt = { GET_X_LPARAM(lp), GET_Y_LPARAM(lp) };
            const int hit = HitTest(g_state.mode, pt);
            if (hit == HIT_GRIP) { /* 把手：开始拖大小（不移动窗口） */
                g_sizing = true;
                GetCursorPos(&g_sizeStart);
                RECT r;
                GetWindowRect(hwnd, &r);
                g_sizeStartW = r.right - r.left;
                g_sizeStartScale = ui::UiScale();
                g_sizeStartPct = g_state.topPct;
                SetCapture(hwnd);
                return 0;
            }
            g_state.pressed = hit;
            if (hit != HIT_NONE) {
                InvalidateRect(hwnd, nullptr, FALSE);
            } else {
                /* 空白处按下 = 拖窗口（悬浮窗的常规操作） */
                ReleaseCapture();
                SendMessageW(hwnd, WM_NCLBUTTONDOWN, HTCAPTION, 0);
            }
            return 0;
        }

        case WM_LBUTTONUP: {
            if (g_sizing) {
                g_sizing = false;
                ReleaseCapture();
                ui::RegistryWrite(kAppKey, L"Size", static_cast<DWORD>(SizePercent()));
                ui::RegistryWrite(kAppKey, L"TopPct", static_cast<DWORD>(g_state.topPct));
                ResizeForMode(hwnd, AnchorRight());
                InvalidateRect(hwnd, nullptr, FALSE);
                return 0;
            }
            POINT pt = { GET_X_LPARAM(lp), GET_Y_LPARAM(lp) };
            const int hit = HitTest(g_state.mode, pt);
            const int pressed = g_state.pressed;
            g_state.pressed = HIT_NONE;
            InvalidateRect(hwnd, nullptr, FALSE);
            if (hit != HIT_NONE && hit == pressed) DoHit(hwnd, hit);
            return 0;
        }

        /* 右键**不再直接退出**：概述页不允许关，退出只在设置里（用户要求）。
           在设置页右键 = 返回概述，顺手一点。 */
        case WM_RBUTTONUP:
            if (g_state.form == F_CARD && g_state.mode == 1) {
                g_state.mode = 0;
                ResizeForMode(hwnd, false);
                InvalidateRect(hwnd, nullptr, FALSE);
            }
            return 0;

        case WM_KEYDOWN:
            if (wp == VK_ESCAPE) {
                if (g_state.form == F_CARD && g_state.mode == 1) {
                    g_state.mode = 0;
                    ResizeForMode(hwnd, false);
                    InvalidateRect(hwnd, nullptr, FALSE);
                }
                /* 概述页 / 迷你条上按 ESC 什么都不做（关不掉，这是设计） */
            }
            return 0;

        case WM_EXITSIZEMOVE:
            ClampToWork(hwnd);
            SavePosition(hwnd);
            return 0;

        case WM_ENDSESSION:
            /* 关机 / 注销要让系统能结束我们（不然会卡在「正在关机」） */
            return 0;

        case WM_DESTROY:
            SavePosition(hwnd);
            TrayRemove();
            KillTimer(hwnd, 1);
            PostQuitMessage(0);
            return 0;

        default:
            break;
    }
    return DefWindowProcW(hwnd, msg, wp, lp);
}

void ShotPaint(HDC dc, int w, int h) { PaintCard(dc, w, h); }

int RunShot(const std::wstring& path, int mode) {
    ui::OverrideDpi(192); /* 假装 192 DPI → 出的图正好 2 倍 */
    g_shot = true;
    g_state.mode = (mode == 1) ? 1 : 0;
    g_state.ask = (mode == 4);
    switch (mode) {
        case 2: g_state.form = F_RAIL; break;
        case 3:
        case 4: g_state.form = F_TOP; break;
        case 5: g_state.form = F_BALL; break;
        default: g_state.form = F_CARD; break;
    }
    const int w = WindowWidth();
    const int h = WindowHeight();
    if (!ui::SaveRectAsBmp(path, w, h, ShotPaint)) return 2;
    return 0;
}

int RunApp(HINSTANCE inst) {
    /* 单实例：已经有了就把那块叫到前面来 */
    HWND existing = FindWindowW(L"JinSuperSmartDock", nullptr);
    if (existing) {
        SetWindowPos(existing, HWND_TOPMOST, 0, 0, 0, 0, SWP_NOMOVE | SWP_NOSIZE | SWP_NOACTIVATE);
        ShowWindow(existing, SW_SHOW);
        return 0;
    }

    DWORD prio = 0;
    if (ui::RegistryReadDword(kAppKey, L"Prio", &prio)) g_state.prio = static_cast<int>(prio);
    else g_state.prio = 1; /* 默认「次于全屏」：全屏课件时自动让位 */
    if (g_state.prio < 0 || g_state.prio > 2) g_state.prio = 1;

    /* 大小：拖边缘改的那个缩放（70–180%），先于任何排版读进来 */
    DWORD size = 100;
    if (ui::RegistryReadDword(kAppKey, L"Size", &size) && size >= 70 && size <= 180)
        ui::SetUiScale(size / 100.0);

    /* Lay：0 = 顶栏（默认）, 1 = 侧栏, 2 = 概述卡, 3 = 小球 */
    DWORD lay = 0;
    const bool first_run = !ui::RegistryReadDword(kAppKey, L"Lay", &lay);
    g_state.form = (!first_run && lay <= 3) ? static_cast<Form>(lay) : F_TOP;

    DWORD pct = 0;
    if (ui::RegistryReadDword(kAppKey, L"TopPct", &pct) && pct >= 30 && pct <= 96)
        g_state.topPct = static_cast<int>(pct);

    /* 画笔功能：默认五指捏合 */
    g_state.pen = static_cast<int>(pen::FromRegistry());

    DWORD ask = 0;
    if (!ui::RegistryReadDword(kAppKey, L"Ask", &ask)) g_state.ask = (g_state.form == F_TOP);
    DWORD corner = 0;
    if (ui::RegistryReadDword(kAppKey, L"Corner", &corner)) g_state.corner = static_cast<int>(corner % 2);

    WNDCLASSEXW wc = { sizeof(WNDCLASSEXW) };
    wc.lpfnWndProc = WndProc;
    wc.hInstance = inst;
    wc.hCursor = LoadCursorW(nullptr, IDC_ARROW);
    wc.hbrBackground = nullptr;
    wc.lpszClassName = L"JinSuperSmartDock";
    wc.hIcon = LoadIconW(inst, MAKEINTRESOURCEW(1));
    wc.hIconSm = wc.hIcon;
    if (!RegisterClassExW(&wc)) return 1;

    const int w = WindowWidth();
    const int h = WindowHeight();

    /* 上次的位置；没有就贴右上角 */
    DWORD sx = 0, sy = 0;
    RECT work = { 0, 0, 0, 0 };
    SystemParametersInfoW(SPI_GETWORKAREA, 0, &work, 0);
    int x = work.right - w - ui::Dp(24);
    int y = work.top + ui::Dp(24);
    if (ui::RegistryReadDword(kAppKey, L"X", &sx) && ui::RegistryReadDword(kAppKey, L"Y", &sy)) {
        x = static_cast<int>(sx);
        y = static_cast<int>(sy);
        /* 掉到屏幕外（换了显示器）就回到默认位置 */
        if (x + w < 0 || y + h < 0 || x > work.right || y > work.bottom) {
            x = work.right - w - ui::Dp(24);
            y = work.top + ui::Dp(24);
        }
    }

    HWND hwnd = CreateWindowExW(
        WS_EX_TOOLWINDOW | WS_EX_TOPMOST, L"JinSuperSmartDock", L"JinSuper 智慧悬浮窗",
        WS_POPUP, x, y, w, h, nullptr, nullptr, inst, nullptr);
    if (!hwnd) return 1;
    g_hwnd = hwnd;
    ui::SetRoundRegion(hwnd, w, h, RadiusFor(w, h));
    if (g_state.form != F_CARD) PlaceWindow(hwnd);
    ShowWindow(hwnd, SW_SHOWNOACTIVATE);
    ClampToWork(hwnd);
    ApplyPriority(hwnd);
    TrayAdd(hwnd);
    queue::Init(hwnd); /* 后台 6 秒一次，只读 */
    proxy::Start();    /* 本地反代：点排队药丸时页面从 127.0.0.1 同源打开 */

    MSG msg;
    while (GetMessageW(&msg, nullptr, 0, 0) > 0) {
        TranslateMessage(&msg);
        DispatchMessageW(&msg);
    }
    return 0;
}

}  // namespace

int WINAPI wWinMain(HINSTANCE inst, HINSTANCE, PWSTR cmd, int) {
    ui::InitDpi();
    tt::Load();   /* 课表：注册表里有自定义就用它，没有就用 data_gen.h 的默认 */

    int argc = 0;
    LPWSTR* argv = CommandLineToArgvW(GetCommandLineW(), &argc);
    if (argv) {
        for (int i = 1; i < argc; ++i) {
            const std::wstring a = argv[i];
            if (a == L"--pen-test" && i + 1 < argc) {
                /* 自检：批注层起得来、画得上去（不需要有屏幕） */
                const bool ok = annotation::SelfTest(argv[i + 1]);
                LocalFree(argv);
                return ok ? 0 : 2;
            }
            if (a == L"--pinch-test" && i + 1 < argc) {
                /* 自检：这台机器能不能注入五点触摸（结果写进那个文本） */
                const int rc = pen::SelfTestPinch(argv[i + 1]);
                LocalFree(argv);
                return rc;
            }
            if (a == L"--demo") {
                /* 演示模式：启动时把希沃相关注册表条目导出到
                   %APPDATA%\jinsuper-desktop\hwk\seewo_application_reg\ */
                seewo::DumpForDemo();
            }
            if (a == L"--shot" && i + 1 < argc) {
                const std::wstring path = argv[i + 1];
                int mode = 0;
                for (int k = 1; k < argc; ++k) {
                    const std::wstring opt = argv[k];
                    if (opt == L"--settings") mode = 1;
                    if (opt == L"--rail" || opt == L"--mini") mode = 2;
                    if (opt == L"--top") mode = 3;
                    if (opt == L"--ask") mode = 4;
                    if (opt == L"--ball") mode = 5;
                    if (opt == L"--size" && k + 1 < argc) {
                        int pct = _wtoi(argv[k + 1]);
                        if (pct >= 70 && pct <= 180) ui::SetUiScale(pct / 100.0);
                    }
                    if (opt == L"--queue") queue::FetchOnce();
                    if (opt == L"--wday" && k + 1 < argc) {
                        g_useFakeTime = true;
                        g_fakeTime.wDayOfWeek = static_cast<WORD>(_wtoi(argv[k + 1]));
                    }
                    if (opt == L"--at" && k + 1 < argc) {
                        const std::wstring t = argv[k + 1];
                        const size_t colon = t.find(L':');
                        if (colon != std::wstring::npos) {
                            g_useFakeTime = true;
                            g_fakeTime.wHour = static_cast<WORD>(_wtoi(t.substr(0, colon).c_str()));
                            g_fakeTime.wMinute =
                                static_cast<WORD>(_wtoi(t.substr(colon + 1).c_str()));
                            g_fakeTime.wSecond = 0;
                        }
                    }
                }
                const int rc = RunShot(path, mode);
                LocalFree(argv);
                return rc;
            }
        }
        LocalFree(argv);
    }
    return RunApp(inst);
}

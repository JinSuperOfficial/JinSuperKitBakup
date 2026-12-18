/* ===========================================================================
   random_pick.cpp —— 随机抽选（Windows，静态链接，无需运行时）
   ---------------------------------------------------------------------------
   发行包里优先打开同目录的「随机抽选.html」（大屏舞台，见 random-stage.*）；
   找不到 html 才退回这个小窗口兜底：中间大字【等待抽选】/ 抽到的名字，下面一颗「抽一个人」。
   名单来自 class/data/roster.json（编译期嵌进 exe，51 人）。
   随机源：BCryptGenRandom（系统 CSPRNG）；拿不到就退回 RtlGenRandom。
   不重复：一次运行里抽过的人不再抽，全部抽完自动重新洗牌。

   调试：random_pick.exe --shot out.bmp
   =========================================================================== */
#include <windows.h>
#include <shellapi.h>

#include <string>
#include <vector>

#include "data_gen.h"
#include "ui.h"

/* BCryptGenRandom（bcrypt.dll）；没链到就退回 advapi32 的 SystemFunction036 */
#include <bcrypt.h>
#pragma comment(lib, "bcrypt.lib")

namespace {

const int kW = 280;
const int kH = 206;
const int kRadius = 12;

enum Hit { HIT_NONE = -1, HIT_DRAW = 0, HIT_RESET = 1, HIT_CLOSE = 2 };

struct State {
    std::wstring shown = L"";
    bool rolling = false;
    int tick = 0;
    int hover = HIT_NONE;
    int pressed = HIT_NONE;
    std::vector<int> used;     /* 已经抽过的下标 */
    std::wstring flash = L"";  /* 洗牌提示 */
};

State g;

/* ------------------------------------------------------------ 随机 */
unsigned int RandomBelow(unsigned int n) {
    if (n <= 1) return 0;
    unsigned int v = 0;
    if (BCryptGenRandom(nullptr, reinterpret_cast<PUCHAR>(&v), sizeof(v),
                        BCRYPT_USE_SYSTEM_PREFERRED_RNG) != 0) {
        /* 极端情况：改用进程熵源 */
        HCRYPTPROV prov = 0;
        if (CryptAcquireContextW(&prov, nullptr, nullptr, PROV_RSA_FULL, CRYPT_VERIFYCONTEXT)) {
            CryptGenRandom(prov, sizeof(v), reinterpret_cast<BYTE*>(&v));
            CryptReleaseContext(prov, 0);
        } else {
            v = GetTickCount();
        }
    }
    /* 拒绝采样，避免取模偏差 */
    const unsigned int max = 0xFFFFFFFFu - (0xFFFFFFFFu % n);
    while (v >= max) {
        if (BCryptGenRandom(nullptr, reinterpret_cast<PUCHAR>(&v), sizeof(v),
                            BCRYPT_USE_SYSTEM_PREFERRED_RNG) != 0)
            v = v / 2;
    }
    return v % n;
}

int Remaining() {
    const int total = data::kNameCount;
    const int used = static_cast<int>(g.used.size());
    const int left = total - used;
    return left < 0 ? 0 : left;
}

void ResetPool() {
    g.used.clear();
    g.shown.clear();
    g.flash = L"已重新洗牌";
}

bool IsUsed(int idx) {
    for (int v : g.used)
        if (v == idx) return true;
    return false;
}

int PickOne() {
    const int total = data::kNameCount;
    if (Remaining() <= 0) ResetPool();
    /* 在没抽过的人里等概率挑一个 */
    int tries = 0;
    int idx = 0;
    do {
        idx = static_cast<int>(RandomBelow(static_cast<unsigned int>(total)));
        ++tries;
    } while (IsUsed(idx) && tries < 4096);
    if (IsUsed(idx)) { /* 兜底：线性找第一个没用过的 */
        for (int i = 0; i < total; ++i)
            if (!IsUsed(i)) { idx = i; break; }
    }
    return idx;
}

/* ------------------------------------------------------------ 排版 */
struct Layout {
    RECT close;
    RECT draw;
    RECT reset;
};

Layout ComputeLayout() {
    Layout L;
    const int pad = ui::Dp(14);
    const int w = ui::Dp(kW);
    L.close = RECT{ w - pad - ui::Dp(20), ui::Dp(8), w - pad, ui::Dp(28) };
    L.draw = RECT{ pad, ui::Dp(140), w - pad, ui::Dp(172) };
    L.reset = RECT{ w - pad - ui::Dp(54), ui::Dp(180), w - pad, ui::Dp(198) };
    return L;
}

bool InRect(const RECT& r, POINT p) { return PtInRect(&r, p) != FALSE; }

int HitTest(POINT pt) {
    const Layout L = ComputeLayout();
    if (InRect(L.close, pt)) return HIT_CLOSE;
    if (InRect(L.draw, pt)) return HIT_DRAW;
    if (InRect(L.reset, pt)) return HIT_RESET;
    return HIT_NONE;
}

/* ------------------------------------------------------------ 画 */
void DrawCross(HDC dc, const RECT& r, COLORREF color) {
    const int wpx = ui::Dp(1) < 1 ? 1 : ui::Dp(1);
    HPEN pen = CreatePen(PS_SOLID, wpx, color);
    HGDIOBJ old = SelectObject(dc, pen);
    const int inset = ui::Dp(5);
    MoveToEx(dc, r.left + inset, r.top + inset, nullptr);
    LineTo(dc, r.right - inset, r.bottom - inset);
    MoveToEx(dc, r.right - inset, r.top + inset, nullptr);
    LineTo(dc, r.left + inset, r.bottom - inset);
    SelectObject(dc, old);
    DeleteObject(pen);
}

void PaintCard(HDC dc, int w, int h) {
    const Layout L = ComputeLayout();
    const int pad = ui::Dp(14);

    ui::Card(dc, w, h, ui::Dp(kRadius));
    ui::TextBox(dc, L"随机抽选", RECT{ pad, ui::Dp(9), w - pad - ui::Dp(24), ui::Dp(28) },
                ui::F12, ui::kInkSoft, DT_LEFT | DT_SINGLELINE | DT_VCENTER | DT_NOPREFIX, true);
    DrawCross(dc, L.close, g.hover == HIT_CLOSE ? ui::kInk : ui::kInkFaint);

    /* 大字：等待抽选 / 名字 */
    const bool hasName = !g.shown.empty();
    ui::TextBox(dc, hasName ? g.shown : L"等待抽选",
                RECT{ pad, ui::Dp(44), w - pad, ui::Dp(104) }, hasName ? ui::F32 : ui::F20,
                hasName ? ui::kInk : ui::kInkFaint,
                DT_CENTER | DT_SINGLELINE | DT_VCENTER | DT_END_ELLIPSIS | DT_NOPREFIX, hasName);

    /* 小字：剩 / 已抽 */
    const std::wstring sub = ui::Format(L"剩 %d 人 · 已抽 %d", Remaining(),
                                       static_cast<int>(g.used.size()));
    ui::TextBox(dc, sub, RECT{ pad, ui::Dp(108), w - pad, ui::Dp(126) }, ui::F11, ui::kInkSoft,
                DT_CENTER | DT_SINGLELINE | DT_VCENTER | DT_NOPREFIX);

    if (!g.flash.empty()) {
        ui::TextBox(dc, g.flash, RECT{ pad, ui::Dp(124), w - pad, ui::Dp(138) }, ui::F10,
                    ui::kClay, DT_CENTER | DT_SINGLELINE | DT_VCENTER | DT_NOPREFIX);
    }

    /* 主按钮 */
    const bool hov = g.hover == HIT_DRAW;
    const bool prs = g.pressed == HIT_DRAW;
    ui::FillRound(dc, L.draw, ui::Dp(8), prs ? ui::kAccent : (hov ? ui::kAccent : ui::kAccent));
    ui::StrokeRound(dc, L.draw, ui::Dp(8), ui::kAccent, 1);
    ui::TextBox(dc, g.rolling ? L"摇…" : L"抽一个人", L.draw, ui::F14, ui::kWhite,
                DT_CENTER | DT_SINGLELINE | DT_VCENTER | DT_NOPREFIX, true);

    /* 重置小按钮 */
    ui::TextBox(dc, L"重新洗牌", L.reset, ui::F11,
                g.hover == HIT_RESET ? ui::kAccent : ui::kInkFaint,
                DT_RIGHT | DT_SINGLELINE | DT_VCENTER | DT_NOPREFIX);
}

int WindowWidth() { return ui::Dp(kW); }
int WindowHeight() { return ui::Dp(kH); }

/* ------------------------------------------------------------ 行为 */
void FinishRoll(HWND hwnd) {
    KillTimer(hwnd, 2);
    g.rolling = false;
    const int idx = PickOne();
    g.used.push_back(idx);
    g.shown = data::kNames[idx];
    g.flash.clear();
    InvalidateRect(hwnd, nullptr, FALSE);
}

void StartRoll(HWND hwnd) {
    if (g.rolling) return;
    g.rolling = true;
    g.tick = 0;
    g.flash.clear();
    SetTimer(hwnd, 2, 55, nullptr);
}

void DoHit(HWND hwnd, int hit) {
    switch (hit) {
        case HIT_DRAW: StartRoll(hwnd); break;
        case HIT_RESET: ResetPool(); InvalidateRect(hwnd, nullptr, FALSE); break;
        case HIT_CLOSE: DestroyWindow(hwnd); break;
        default: break;
    }
}

LRESULT CALLBACK WndProc(HWND hwnd, UINT msg, WPARAM wp, LPARAM lp) {
    switch (msg) {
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

        case WM_TIMER:
            if (wp == 2) {
                ++g.tick;
                if (g.tick >= 11) {   /* 55ms × 11 ≈ 600ms */
                    FinishRoll(hwnd);
                } else {
                    g.shown = data::kNames[RandomBelow(static_cast<unsigned int>(data::kNameCount))];
                    InvalidateRect(hwnd, nullptr, FALSE);
                }
            }
            return 0;

        case WM_MOUSEMOVE: {
            POINT pt = { GET_X_LPARAM(lp), GET_Y_LPARAM(lp) };
            const int hit = HitTest(pt);
            if (hit != g.hover) {
                g.hover = hit;
                InvalidateRect(hwnd, nullptr, FALSE);
            }
            TRACKMOUSEEVENT tme = { sizeof(TRACKMOUSEEVENT), TME_LEAVE, hwnd, 0 };
            TrackMouseEvent(&tme);
            return 0;
        }

        case WM_MOUSELEAVE:
            if (g.hover != HIT_NONE) {
                g.hover = HIT_NONE;
                InvalidateRect(hwnd, nullptr, FALSE);
            }
            return 0;

        case WM_SETCURSOR:
            return TRUE;

        case WM_LBUTTONDOWN: {
            POINT pt = { GET_X_LPARAM(lp), GET_Y_LPARAM(lp) };
            const int hit = HitTest(pt);
            g.pressed = hit;
            if (hit == HIT_NONE) {
                ReleaseCapture();
                SendMessageW(hwnd, WM_NCLBUTTONDOWN, HTCAPTION, 0);
            } else {
                InvalidateRect(hwnd, nullptr, FALSE);
            }
            return 0;
        }

        case WM_LBUTTONUP: {
            POINT pt = { GET_X_LPARAM(lp), GET_Y_LPARAM(lp) };
            const int hit = HitTest(pt);
            const int pressed = g.pressed;
            g.pressed = HIT_NONE;
            InvalidateRect(hwnd, nullptr, FALSE);
            if (hit != HIT_NONE && hit == pressed) DoHit(hwnd, hit);
            return 0;
        }

        case WM_KEYDOWN:
            if (wp == VK_SPACE) StartRoll(hwnd);
            if (wp == VK_ESCAPE) DestroyWindow(hwnd);
            return 0;

        case WM_RBUTTONUP:
            DestroyWindow(hwnd);
            return 0;

        case WM_DESTROY:
            KillTimer(hwnd, 2);
            PostQuitMessage(0);
            return 0;

        default:
            break;
    }
    return DefWindowProcW(hwnd, msg, wp, lp);
}

void ShotPaint(HDC dc, int w, int h) { PaintCard(dc, w, h); }

int RunShot(const std::wstring& path) {
    ui::OverrideDpi(192);
    g.shown = data::kNames[0];
    if (!ui::SaveRectAsBmp(path, ui::Dp(kW), ui::Dp(kH), ShotPaint)) return 2;
    return 0;
}

int RunApp(HINSTANCE inst) {
    /* 大屏版优先：发行包里 exe 和「随机抽选.html」放在一起。
       那一份是 gen-html.mjs 生成的大屏舞台（动态光效 / 全屏 / 1–6 人），
       比这个 280×206 的小窗更适合投影。找不到 html 才退回自带小窗。 */
    const std::wstring here = ui::ExeDir();
    const std::wstring html = here + L"\\随机抽选.html";
    const DWORD attr = GetFileAttributesW(html.c_str());
    if (attr != INVALID_FILE_ATTRIBUTES && !(attr & FILE_ATTRIBUTE_DIRECTORY)) {
        const HINSTANCE h = ShellExecuteW(nullptr, L"open", html.c_str(), nullptr,
                                          here.empty() ? nullptr : here.c_str(), SW_SHOWNORMAL);
        if (reinterpret_cast<INT_PTR>(h) > 32) return 0;
    }

    HWND existing = FindWindowW(L"JinSuperRandomPick", nullptr);
    if (existing) {
        ShowWindow(existing, SW_SHOW);
        SetForegroundWindow(existing);
        return 0;
    }

    WNDCLASSEXW wc = { sizeof(WNDCLASSEXW) };
    wc.lpfnWndProc = WndProc;
    wc.hInstance = inst;
    wc.hCursor = LoadCursorW(nullptr, IDC_ARROW);
    wc.lpszClassName = L"JinSuperRandomPick";
    wc.hIcon = LoadIconW(inst, MAKEINTRESOURCEW(1));
    wc.hIconSm = wc.hIcon;
    if (!RegisterClassExW(&wc)) return 1;

    RECT work = { 0, 0, 0, 0 };
    SystemParametersInfoW(SPI_GETWORKAREA, 0, &work, 0);
    const int w = WindowWidth();
    const int h = WindowHeight();
    const int x = work.right - w - ui::Dp(40);
    const int y = work.bottom - h - ui::Dp(60);

    HWND hwnd = CreateWindowExW(
        WS_EX_TOOLWINDOW | WS_EX_TOPMOST, L"JinSuperRandomPick", L"随机抽选",
        WS_POPUP, x, y, w, h, nullptr, nullptr, inst, nullptr);
    if (!hwnd) return 1;
    ui::SetRoundRegion(hwnd, w, h, ui::Dp(kRadius));
    ShowWindow(hwnd, SW_SHOW);

    MSG msg;
    while (GetMessageW(&msg, nullptr, 0, 0) > 0) {
        TranslateMessage(&msg);
        DispatchMessageW(&msg);
    }
    return 0;
}

}  // namespace

int WINAPI wWinMain(HINSTANCE inst, HINSTANCE, PWSTR, int) {
    ui::InitDpi();

    int argc = 0;
    LPWSTR* argv = CommandLineToArgvW(GetCommandLineW(), &argc);
    if (argv) {
        for (int i = 1; i < argc; ++i) {
            if (std::wstring(argv[i]) == L"--shot" && i + 1 < argc) {
                const int rc = RunShot(argv[i + 1]);
                LocalFree(argv);
                return rc;
            }
        }
        LocalFree(argv);
    }
    return RunApp(inst);
}

/* ===========================================================================
   annotation.cpp —— 全屏批注层（「笔」）的具体实现
   ---------------------------------------------------------------------------
   见 annotation.h 的设计说明。这里只补充两处实现上的取舍：

   · 为什么用色键而不是 UpdateLayeredWindow 的逐像素 alpha：
     逐像素 alpha 要自己管 32 位图里的 alpha 字节，而 GDI 画笔根本不写 alpha，
     每画一笔就得把整屏重新转一遍 —— 写字时会卡。色键的方案里，
     「透明」只是背景色（RGB(1,2,3)），GDI 想怎么画就怎么画，脏矩形重绘即可。
     代价是笔画边缘有一圈极暗的锯齿（1px），在这个深色下看不出来。

   · 为什么橡皮也是画笔画：橡皮 = 用「透明色」当墨水的粗笔，
     擦掉的地方正好回到色键 ⇒ 真透明。不需要额外的擦除逻辑。
   =========================================================================== */
#include "annotation.h"

#include <cmath>

#include "ui.h"

namespace annotation {
namespace {

/* ---- 常量 ---- */
const COLORREF kMagic = RGB(1, 2, 3);            /* 色键：画成这个色的地方是透明的 */
const COLORREF kPenInk = RGB(0xD8, 0x2B, 0x2B);   /* 红笔：白板、课件、网页上都看得清 */
const wchar_t* kClassName = L"JinSuperAnnotation";

enum { BTN_CLEAR = 0, BTN_ERASER = 1, BTN_CLOSE = 2, BTN_COUNT = 3 };
const wchar_t* kBtnText[BTN_COUNT] = { L"清空", L"橡皮", L"关闭" };

/* ---- 状态 ---- */
HWND g_hwnd = nullptr;
HDC g_mem = nullptr;
HBITMAP g_bmp = nullptr;
HGDIOBJ g_oldBmp = nullptr;
int g_w = 0, g_h = 0;          /* 虚拟屏幕尺寸（物理像素） */
int g_ox = 0, g_oy = 0;        /* 虚拟屏幕左上角（多屏时可能是负数） */
bool g_drawing = false;
bool g_eraser = false;
POINT g_last = { 0, 0 };
int g_hover = -1;
int g_press = -1;
HWND g_owner = nullptr;

int PenWidth() { return ui::Dp(3) < 2 ? 2 : ui::Dp(3); }
int EraseWidth() { return ui::Dp(24) < 12 ? 12 : ui::Dp(24); }

RECT BtnRect(int i) {
    const int bw = ui::Dp(58);
    const int bh = ui::Dp(32);
    const int gap = ui::Dp(8);
    const int top = ui::Dp(16);
    const int right = g_w - ui::Dp(16);
    const int left = right - bw;
    const int x = left - (BTN_COUNT - 1 - i) * (bw + gap);
    return RECT{ x, top, x + bw, top + bh };
}

int HitButton(POINT p) {
    for (int i = 0; i < BTN_COUNT; ++i) {
        const RECT r = BtnRect(i);
        if (PtInRect(&r, p)) return i;
    }
    return -1;
}

void FillAll(COLORREF color) {
    if (!g_mem) return;
    RECT r = { 0, 0, g_w, g_h };
    HBRUSH br = CreateSolidBrush(color);
    FillRect(g_mem, &r, br);
    DeleteObject(br);
}

void ResetCanvas() {
    FillAll(kMagic);
}

/* 把一段线画进内存位图；返回被改到的矩形（脏区） */
RECT StrokeTo(POINT a, POINT b) {
    const int w = g_eraser ? EraseWidth() : PenWidth();
    LOGPEN lp = {};
    lp.lopnStyle = PS_GEOMETRIC | PS_SOLID | PS_ENDCAP_ROUND | PS_JOIN_ROUND;
    lp.lopnWidth.x = w;
    lp.lopnWidth.y = w;
    lp.lopnColor = g_eraser ? kMagic : kPenInk;
    HPEN pen = CreatePenIndirect(&lp);
    HGDIOBJ oldPen = SelectObject(g_mem, pen);
    MoveToEx(g_mem, a.x, a.y, nullptr);
    LineTo(g_mem, b.x, b.y);
    SelectObject(g_mem, oldPen);
    DeleteObject(pen);

    /* 单点也要留一个圆点（否则「点一下」什么都不出现） */
    if (a.x == b.x && a.y == b.y) {
        HBRUSH br = CreateSolidBrush(g_eraser ? kMagic : kPenInk);
        HGDIOBJ ob = SelectObject(g_mem, br);
        HGDIOBJ op = SelectObject(g_mem, GetStockObject(NULL_PEN));
        const int rad = w / 2;
        Ellipse(g_mem, a.x - rad, a.y - rad, a.x + rad + 1, a.y + rad + 1);
        SelectObject(g_mem, ob);
        SelectObject(g_mem, op);
        DeleteObject(br);
    }

    const int pad = w / 2 + 2;
    RECT r;
    r.left = (a.x < b.x ? a.x : b.x) - pad;
    r.top = (a.y < b.y ? a.y : b.y) - pad;
    r.right = (a.x > b.x ? a.x : b.x) + pad;
    r.bottom = (a.y > b.y ? a.y : b.y) + pad;
    return r;
}

void DrawToolbar(HDC dc) {
    for (int i = 0; i < BTN_COUNT; ++i) {
        const RECT r = BtnRect(i);
        const bool on = (i == BTN_ERASER && g_eraser);
        const bool hov = (g_hover == i) || (g_press == i);
        COLORREF bg = ui::kPaper;
        COLORREF fg = ui::kInk;
        COLORREF line = ui::kLine;
        if (on) { bg = ui::kAccent; fg = ui::kWhite; line = ui::kAccent; }
        else if (hov) { bg = ui::kAccentSoft; line = ui::kAccent; }
        ui::FillRound(dc, r, ui::Dp(8), bg);
        ui::StrokeRound(dc, r, ui::Dp(8), line, 1);
        ui::TextBox(dc, kBtnText[i], r, ui::F12, fg,
                    DT_CENTER | DT_SINGLELINE | DT_VCENTER | DT_NOPREFIX, on);
    }

    /* 左下角的小提示：白底胶囊，免得压在深色课件的字上看不清 */
    const int pad = ui::Dp(16);
    const int h = ui::Dp(28);
    RECT tip = { pad, g_h - pad - h, pad + ui::Dp(268), g_h - pad };
    ui::FillRound(dc, tip, ui::Dp(8), ui::kPaper);
    ui::StrokeRound(dc, tip, ui::Dp(8), ui::kLine, 1);
    ui::TextBox(dc, L"按住拖动就能写 · 右键 / ESC 退出",
                RECT{ tip.left + ui::Dp(12), tip.top, tip.right - ui::Dp(8), tip.bottom },
                ui::F11, ui::kInkSoft,
                DT_LEFT | DT_SINGLELINE | DT_VCENTER | DT_NOPREFIX | DT_END_ELLIPSIS);
}

void PaintWindow(HWND hwnd) {
    PAINTSTRUCT ps;
    HDC dc = BeginPaint(hwnd, &ps);
    if (!g_mem) {
        EndPaint(hwnd, &ps);
        return;
    }
    /* 整块贴上去（只有脏区会被裁着画），再在最上层画工具栏 */
    BitBlt(dc, 0, 0, g_w, g_h, g_mem, 0, 0, SRCCOPY);
    DrawToolbar(dc);
    EndPaint(hwnd, &ps);
}

void CloseOverlay() {
    if (g_hwnd) DestroyWindow(g_hwnd);
}

void DoButton(int i) {
    switch (i) {
        case BTN_CLEAR:
            ResetCanvas();
            InvalidateRect(g_hwnd, nullptr, FALSE);
            break;
        case BTN_ERASER:
            g_eraser = !g_eraser;
            InvalidateRect(g_hwnd, nullptr, FALSE);
            break;
        case BTN_CLOSE:
            CloseOverlay();
            break;
        default:
            break;
    }
}

LRESULT CALLBACK Proc(HWND hwnd, UINT msg, WPARAM wp, LPARAM lp) {
    switch (msg) {
        case WM_ERASEBKGND:
            return 1;

        case WM_PAINT:
            PaintWindow(hwnd);
            return 0;

        case WM_LBUTTONDOWN: {
            POINT p = { GET_X_LPARAM(lp), GET_Y_LPARAM(lp) };
            const int btn = HitButton(p);
            g_press = btn;
            if (btn >= 0) {
                InvalidateRect(hwnd, nullptr, FALSE);
                return 0;
            }
            g_drawing = true;
            g_last = p;
            SetCapture(hwnd);
            const RECT dirty = StrokeTo(p, p);
            InvalidateRect(hwnd, &dirty, FALSE);
            return 0;
        }

        case WM_MOUSEMOVE: {
            POINT p = { GET_X_LPARAM(lp), GET_Y_LPARAM(lp) };
            if (g_drawing) {
                const RECT dirty = StrokeTo(g_last, p);
                g_last = p;
                InvalidateRect(hwnd, &dirty, FALSE);
                return 0;
            }
            const int hov = HitButton(p);
            if (hov != g_hover) {
                g_hover = hov;
                InvalidateRect(hwnd, nullptr, FALSE);
            }
            TRACKMOUSEEVENT tme = { sizeof(TRACKMOUSEEVENT), TME_LEAVE, hwnd, 0 };
            TrackMouseEvent(&tme);
            return 0;
        }

        case WM_MOUSELEAVE:
            if (g_hover != -1) {
                g_hover = -1;
                InvalidateRect(hwnd, nullptr, FALSE);
            }
            return 0;

        case WM_LBUTTONUP: {
            POINT p = { GET_X_LPARAM(lp), GET_Y_LPARAM(lp) };
            if (g_drawing) {
                g_drawing = false;
                ReleaseCapture();
                return 0;
            }
            const int btn = HitButton(p);
            const int press = g_press;
            g_press = -1;
            if (btn >= 0 && btn == press) DoButton(btn);
            else InvalidateRect(hwnd, nullptr, FALSE);
            return 0;
        }

        case WM_RBUTTONUP:
            CloseOverlay();
            return 0;

        case WM_KEYDOWN:
            if (wp == VK_ESCAPE) {
                CloseOverlay();
                return 0;
            }
            return 0;

        case WM_DESTROY:
            g_hwnd = nullptr;
            if (g_mem) {
                if (g_oldBmp) SelectObject(g_mem, g_oldBmp);
                DeleteDC(g_mem);
                g_mem = nullptr;
            }
            if (g_bmp) {
                DeleteObject(g_bmp);
                g_bmp = nullptr;
            }
            g_oldBmp = nullptr;
            g_drawing = false;
            g_eraser = false;
            g_hover = -1;
            g_press = -1;
            if (g_owner) ReleaseCapture();
            return 0;

        default:
            break;
    }
    return DefWindowProcW(hwnd, msg, wp, lp);
}

bool EnsureClass(HINSTANCE inst) {
    static bool done = false;
    if (done) return true;
    WNDCLASSEXW wc = { sizeof(WNDCLASSEXW) };
    wc.lpfnWndProc = Proc;
    wc.hInstance = inst;
    wc.hCursor = LoadCursorW(nullptr, IDC_CROSS);
    wc.hbrBackground = nullptr;
    wc.lpszClassName = kClassName;
    if (!RegisterClassExW(&wc)) {
        /* 已经注册过（理论上不会，静态变量兜着） */
        return GetLastError() == ERROR_CLASS_ALREADY_EXISTS;
    }
    done = true;
    return true;
}

}  // namespace

bool IsActive() { return g_hwnd != nullptr; }

namespace {

/* 把画布和窗口都建起来；visible = 自检时藏在后台。成功 = 返回 true */
bool Begin(HWND owner, bool visible) {
    HINSTANCE inst = reinterpret_cast<HINSTANCE>(GetModuleHandleW(nullptr));
    if (!EnsureClass(inst)) return false;

    g_ox = GetSystemMetrics(SM_XVIRTUALSCREEN);
    g_oy = GetSystemMetrics(SM_YVIRTUALSCREEN);
    g_w = GetSystemMetrics(SM_CXVIRTUALSCREEN);
    g_h = GetSystemMetrics(SM_CYVIRTUALSCREEN);
    if (g_w <= 0 || g_h <= 0) {
        g_ox = 0;
        g_oy = 0;
        g_w = GetSystemMetrics(SM_CXSCREEN);
        g_h = GetSystemMetrics(SM_CYSCREEN);
    }

    /* 画布：屏幕那么大的内存位图，笔画全画在这上面 */
    HDC screen = GetDC(nullptr);
    if (!screen) return false;
    g_mem = CreateCompatibleDC(screen);
    g_bmp = CreateCompatibleBitmap(screen, g_w, g_h);
    ReleaseDC(nullptr, screen);
    if (!g_mem || !g_bmp) {
        if (g_mem) { DeleteDC(g_mem); g_mem = nullptr; }
        if (g_bmp) { DeleteObject(g_bmp); g_bmp = nullptr; }
        return false;
    }
    g_oldBmp = SelectObject(g_mem, g_bmp);
    ResetCanvas();

    g_owner = owner;
    g_eraser = false;
    g_drawing = false;
    g_hover = -1;
    g_press = -1;

    g_hwnd = CreateWindowExW(WS_EX_TOPMOST | WS_EX_TOOLWINDOW | WS_EX_LAYERED, kClassName,
                             L"JinSuper 批注", WS_POPUP, g_ox, g_oy, g_w, g_h, nullptr, nullptr,
                             inst, nullptr);
    if (!g_hwnd) {
        if (g_oldBmp) SelectObject(g_mem, g_oldBmp);
        DeleteDC(g_mem);
        DeleteObject(g_bmp);
        g_mem = nullptr;
        g_bmp = nullptr;
        g_oldBmp = nullptr;
        return false;
    }

    SetLayeredWindowAttributes(g_hwnd, kMagic, 0, LWA_COLORKEY);
    if (visible) {
        ShowWindow(g_hwnd, SW_SHOW);
        SetForegroundWindow(g_hwnd);
        SetFocus(g_hwnd);
    }
    InvalidateRect(g_hwnd, nullptr, TRUE);
    return true;
}

/* 自检存图用：把画好的那张位图整块贴出来 */
void PaintMem(HDC dc, int w, int h) {
    if (!g_mem) return;
    BitBlt(dc, 0, 0, w, h, g_mem, 0, 0, SRCCOPY);
}

}  // namespace

void Toggle(HWND owner) {
    if (g_hwnd) {
        CloseOverlay();
        return;
    }
    Begin(owner, true);
}

bool SelfTest(const std::wstring& path) {
    if (g_hwnd) CloseOverlay();
    if (!Begin(nullptr, false)) return false;

    /* 只存左上角一块 320×200 的小图（整屏 BMP 太大，没必要），所以笔画也画在这块里 */
    const int cw = ui::Dp(320);
    const int ch = ui::Dp(200);

    /* 一条横线 + 一条斜线 + 一个单点（单点走的是「点一下留个圆点」那条路） */
    StrokeTo(POINT{ ui::Dp(16), ui::Dp(24) }, POINT{ cw - ui::Dp(16), ui::Dp(24) });
    StrokeTo(POINT{ ui::Dp(16), ui::Dp(56) }, POINT{ cw / 2, ch - ui::Dp(16) });
    StrokeTo(POINT{ ui::Dp(200), ui::Dp(140) }, POINT{ ui::Dp(200), ui::Dp(140) });

    /* 再擦掉一段，确认「橡皮 = 用透明色画粗笔」真的把像素清回色键 */
    g_eraser = true;
    StrokeTo(POINT{ ui::Dp(120), ui::Dp(10) }, POINT{ ui::Dp(120), ui::Dp(40) });
    g_eraser = false;

    const bool ok = ui::SaveRectAsBmp(path, cw, ch, PaintMem);

    CloseOverlay();
    return ok;
}

}  // namespace annotation

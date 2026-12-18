/* ===========================================================================
   ui.cpp —— ui.h 的实现（GDI 画圆角卡片 + 一点注册表小工具）
   =========================================================================== */
#include "ui.h"

#include <cstdarg>
#include <cstdio>
#include <vector>
#include <cmath>

namespace ui {

namespace {
int  g_dpi = 96;
double g_uiScale = 1.0;
HFONT g_fonts[F_COUNT][2] = {};

/* 设计稿里的字号（96 DPI 下的像素高），乘 DPI 才是实际字号 */
const int kFontPx[F_COUNT] = { 10, 11, 12, 13, 14, 20, 32, 16, 18 };
}  // namespace

int Dpi() { return g_dpi; }

void InitDpi() {
    /* Win10 1607+ 才有 Per-Monitor V2；拿不到就退回系统 DPI */
    typedef BOOL(WINAPI * SetCtxFn)(HANDLE);
    HMODULE user32 = GetModuleHandleW(L"user32.dll");
    if (user32) {
        auto setCtx = reinterpret_cast<SetCtxFn>(
            reinterpret_cast<void*>(GetProcAddress(user32, "SetProcessDpiAwarenessContext")));
        if (setCtx) setCtx(reinterpret_cast<HANDLE>(-4)); /* PER_MONITOR_AWARE_V2 */
    }
    HDC screen = GetDC(nullptr);
    if (screen) {
        g_dpi = GetDeviceCaps(screen, LOGPIXELSX);
        ReleaseDC(nullptr, screen);
    }
    if (g_dpi <= 0) g_dpi = 96;
}

int Dp(int v) {
    const int px = MulDiv(v, g_dpi, 96);
    if (g_uiScale == 1.0) return px;
    const int out = static_cast<int>(px * g_uiScale + (px >= 0 ? 0.5 : -0.5));
    /* 缩小时别把 1px 的线算成 0 */
    if (out == 0 && px != 0) return px > 0 ? 1 : -1;
    return out;
}

void OverrideDpi(int dpi) { if (dpi > 0) g_dpi = dpi; }

static void ResetFonts() {
    for (int i = 0; i < F_COUNT; ++i)
        for (int b = 0; b < 2; ++b) {
            if (g_fonts[i][b]) DeleteObject(g_fonts[i][b]);
            g_fonts[i][b] = nullptr;
        }
}

void SetUiScale(double s) {
    if (s < 0.7) s = 0.7;
    if (s > 1.8) s = 1.8;
    if (std::fabs(s - g_uiScale) < 0.0005) return;
    g_uiScale = s;
    ResetFonts(); /* 字号也是 Dp 算的，缓存必须重来 */
}

double UiScale() { return g_uiScale; }

HFONT Font(FontId id, bool bold) {
    int i = static_cast<int>(id);
    if (i < 0 || i >= F_COUNT) i = F13;
    int b = bold ? 1 : 0;
    if (g_fonts[i][b]) return g_fonts[i][b];
    LOGFONTW lf = {};
    lf.lfHeight = -Dp(kFontPx[i]);
    lf.lfWeight = bold ? FW_SEMIBOLD : FW_NORMAL;
    lf.lfCharSet = DEFAULT_CHARSET;
    lf.lfQuality = CLEARTYPE_QUALITY;
    /* 中文界面：微软雅黑优先，退回系统 UI 字体 */
    wcscpy_s(lf.lfFaceName, L"Microsoft YaHei UI");
    HFONT f = CreateFontIndirectW(&lf);
    if (!f) {
        wcscpy_s(lf.lfFaceName, L"Microsoft YaHei");
        f = CreateFontIndirectW(&lf);
    }
    g_fonts[i][b] = f;
    return f;
}

void FillRound(HDC dc, const RECT& r, int radius, COLORREF fill) {
    HBRUSH br = CreateSolidBrush(fill);
    HPEN pen = CreatePen(PS_SOLID, 1, fill);
    HGDIOBJ ob = SelectObject(dc, br);
    HGDIOBJ op = SelectObject(dc, pen);
    RoundRect(dc, r.left, r.top, r.right, r.bottom, radius * 2, radius * 2);
    SelectObject(dc, ob);
    SelectObject(dc, op);
    DeleteObject(br);
    DeleteObject(pen);
}

void StrokeRound(HDC dc, const RECT& r, int radius, COLORREF line, int width) {
    HPEN pen = CreatePen(PS_SOLID, width, line);
    HGDIOBJ ob = SelectObject(dc, GetStockObject(NULL_BRUSH));
    HGDIOBJ op = SelectObject(dc, pen);
    RoundRect(dc, r.left, r.top, r.right, r.bottom, radius * 2, radius * 2);
    SelectObject(dc, ob);
    SelectObject(dc, op);
    DeleteObject(pen);
}

void TextBox(HDC dc, const std::wstring& s, RECT r, FontId font, COLORREF color,
             UINT flags, bool bold) {
    if (s.empty()) return;
    HFONT f = Font(font, bold);
    HGDIOBJ old = SelectObject(dc, f);
    SetBkMode(dc, TRANSPARENT);
    SetTextColor(dc, color);
    DrawTextW(dc, s.c_str(), static_cast<int>(s.size()), &r, flags);
    SelectObject(dc, old);
}

void Card(HDC dc, int w, int h, int radius) {
    RECT r = { 0, 0, w, h };
    FillRound(dc, r, radius, kPaper);
    RECT in = { 1, 1, w - 1, h - 1 };
    StrokeRound(dc, in, radius - 1, kLine, 1);
}

int TextWidth(HDC dc, const std::wstring& s, FontId font, bool bold) {
    HGDIOBJ old = SelectObject(dc, Font(font, bold));
    SIZE sz = { 0, 0 };
    GetTextExtentPoint32W(dc, s.c_str(), static_cast<int>(s.size()), &sz);
    SelectObject(dc, old);
    return sz.cx;
}

void Icon(HDC dc, const RECT& r, IconKind kind, COLORREF color) {
    const int w = r.right - r.left, h = r.bottom - r.top;
    const int side = (w < h ? w : h);
    if (side < 6) return;
    const double k = side / 24.0;               /* 24 的 viewBox 缩到实际尺寸 */
    const int cx = (r.left + r.right) / 2, cy = (r.top + r.bottom) / 2;
    const int ox = cx - side / 2, oy = cy - side / 2;
    auto X = [&](double v) { return ox + static_cast<int>(v * k + 0.5); };
    auto Y = [&](double v) { return oy + static_cast<int>(v * k + 0.5); };
    const int pen = static_cast<int>(k * 1.9 + 0.5) < 1 ? 1 : static_cast<int>(k * 1.9 + 0.5);

    HPEN p = CreatePen(PS_SOLID, pen, color);
    HGDIOBJ oldPen = SelectObject(dc, p);
    HGDIOBJ oldBrush = SelectObject(dc, GetStockObject(NULL_BRUSH));
    SetBkMode(dc, TRANSPARENT);

    switch (kind) {
        case IC_DICE: {
            const int rad = static_cast<int>(2.6 * k) < 1 ? 1 : static_cast<int>(2.6 * k);
            RoundRect(dc, X(3.5), Y(3.5), X(20.5), Y(20.5), rad * 2, rad * 2);
            HGDIOBJ b = SelectObject(dc, CreateSolidBrush(color));
            const int d = static_cast<int>(1.5 * k) < 1 ? 1 : static_cast<int>(1.5 * k);
            Ellipse(dc, X(7) - d, Y(7) - d, X(7) + d, Y(7) + d);
            Ellipse(dc, X(12) - d, Y(12) - d, X(12) + d, Y(12) + d);
            Ellipse(dc, X(17) - d, Y(17) - d, X(17) + d, Y(17) + d);
            DeleteObject(SelectObject(dc, b));
            break;
        }
        case IC_LIST: {
            const int t[2][6] = { { 4, 7, 6, 9, 9, 5 }, { 4, 14, 6, 16, 9, 12 } };
            for (int i = 0; i < 2; ++i) {
                MoveToEx(dc, X(t[i][0]), Y(t[i][1]), nullptr);
                LineTo(dc, X(t[i][2]), Y(t[i][3]));
                LineTo(dc, X(t[i][4]), Y(t[i][5]));
            }
            MoveToEx(dc, X(12), Y(7), nullptr);  LineTo(dc, X(20), Y(7));
            MoveToEx(dc, X(12), Y(14), nullptr); LineTo(dc, X(20), Y(14));
            MoveToEx(dc, X(4), Y(20), nullptr);  LineTo(dc, X(20), Y(20));
            break;
        }
        case IC_PEN: {
            POINT q[5] = { { X(4), Y(20) }, { X(5.5), Y(15) }, { X(14.5), Y(6) },
                           { X(18), Y(9.5) }, { X(9), Y(18.5) } };
            Polygon(dc, q, 5);
            MoveToEx(dc, X(14), Y(7.5), nullptr);
            LineTo(dc, X(17), Y(10.5));
            break;
        }
        case IC_COG: { /* 两条推子：比齿轮在小尺寸下更清楚 */
            MoveToEx(dc, X(4), Y(8), nullptr);
            LineTo(dc, X(20), Y(8));
            MoveToEx(dc, X(4), Y(16), nullptr);
            LineTo(dc, X(20), Y(16));
            const int r = static_cast<int>(2.4 * k) < 2 ? 2 : static_cast<int>(2.4 * k);
            HGDIOBJ b2 = SelectObject(dc, CreateSolidBrush(RGB(0xFF, 0xFC, 0xF7)));
            Ellipse(dc, X(9) - r, Y(8) - r, X(9) + r, Y(8) + r);
            Ellipse(dc, X(15) - r, Y(16) - r, X(15) + r, Y(16) + r);
            DeleteObject(SelectObject(dc, b2));
            break;
        }
    }
    SelectObject(dc, oldBrush);
    SelectObject(dc, oldPen);
    DeleteObject(p);
}

void SetRoundRegion(HWND hwnd, int w, int h, int radius) {
    HRGN rgn = CreateRoundRectRgn(0, 0, w + 1, h + 1, radius * 2, radius * 2);
    SetWindowRgn(hwnd, rgn, TRUE); /* 成功后 rgn 归系统管，不用删 */
}

bool SaveRectAsBmp(const std::wstring& path, int w, int h,
                   void (*paint)(HDC, int, int)) {
    if (!paint || w <= 0 || h <= 0) return false;

    HDC screen = GetDC(nullptr);
    HDC mem = CreateCompatibleDC(screen);

    BITMAPINFO bi = {};
    bi.bmiHeader.biSize = sizeof(BITMAPINFOHEADER);
    bi.bmiHeader.biWidth = w;
    bi.bmiHeader.biHeight = -h; /* 负数 = 自上而下，方便按行写 */
    bi.bmiHeader.biPlanes = 1;
    bi.bmiHeader.biBitCount = 32;
    bi.bmiHeader.biCompression = BI_RGB;

    void* bits = nullptr;
    HBITMAP bmp = CreateDIBSection(screen, &bi, DIB_RGB_COLORS, &bits, nullptr, 0);
    if (!bmp || !bits) {
        if (bmp) DeleteObject(bmp);
        DeleteDC(mem);
        ReleaseDC(nullptr, screen);
        return false;
    }
    HGDIOBJ old = SelectObject(mem, bmp);

    /* 先铺白底：圆角外面那圈在窗口上是透明的，截图里给它白 */
    RECT all = { 0, 0, w, h };
    HBRUSH wb = CreateSolidBrush(RGB(0xFF, 0xFF, 0xFF));
    FillRect(mem, &all, wb);
    DeleteObject(wb);

    paint(mem, w, h);
    GdiFlush();

    /* 写成 24 位 BMP（32 位存盘时 alpha=0，有的看图软件会当全透明） */
    const int rowBytes = ((w * 3 + 3) / 4) * 4;
    const DWORD imageSize = static_cast<DWORD>(rowBytes) * static_cast<DWORD>(h);
    BITMAPFILEHEADER fh = {};
    fh.bfType = 0x4D42; /* BM */
    fh.bfOffBits = sizeof(BITMAPFILEHEADER) + sizeof(BITMAPINFOHEADER);
    fh.bfSize = fh.bfOffBits + imageSize;

    BITMAPINFOHEADER ih = bi.bmiHeader;
    ih.biHeight = h; /* 写盘用正高度（自下而上） */
    ih.biBitCount = 24;
    ih.biSizeImage = imageSize;

    FILE* fp = nullptr;
    if (_wfopen_s(&fp, path.c_str(), L"wb") != 0 || !fp) {
        SelectObject(mem, old);
        DeleteObject(bmp);
        DeleteDC(mem);
        ReleaseDC(nullptr, screen);
        return false;
    }
    fwrite(&fh, sizeof(fh), 1, fp);
    fwrite(&ih, sizeof(ih), 1, fp);

    const unsigned char* src = static_cast<const unsigned char*>(bits);
    std::vector<unsigned char> row(static_cast<size_t>(rowBytes), 0);
    for (int y = h - 1; y >= 0; --y) {
        for (int x = 0; x < w; ++x) {
            const unsigned char* p = src + (static_cast<size_t>(y) * w + x) * 4;
            row[x * 3 + 0] = p[0];
            row[x * 3 + 1] = p[1];
            row[x * 3 + 2] = p[2];
        }
        fwrite(row.data(), 1, row.size(), fp);
    }
    fclose(fp);

    SelectObject(mem, old);
    DeleteObject(bmp);
    DeleteDC(mem);
    ReleaseDC(nullptr, screen);
    return true;
}

std::wstring ExePath() {
    wchar_t buf[MAX_PATH * 2] = {};
    DWORD n = GetModuleFileNameW(nullptr, buf, MAX_PATH * 2);
    return std::wstring(buf, n);
}

std::wstring ExeDir() {
    std::wstring p = ExePath();
    size_t pos = p.find_last_of(L"\\/");
    return pos == std::wstring::npos ? std::wstring() : p.substr(0, pos);
}

bool RegistryWrite(const wchar_t* sub, const wchar_t* name, DWORD v) {
    HKEY k = nullptr;
    if (RegCreateKeyExW(HKEY_CURRENT_USER, sub, 0, nullptr, 0, KEY_WRITE, nullptr, &k, nullptr) !=
        ERROR_SUCCESS)
        return false;
    LONG r = RegSetValueExW(k, name, 0, REG_DWORD, reinterpret_cast<const BYTE*>(&v), sizeof(v));
    RegCloseKey(k);
    return r == ERROR_SUCCESS;
}

bool RegistryReadDword(const wchar_t* sub, const wchar_t* name, DWORD* out) {
    HKEY k = nullptr;
    if (RegOpenKeyExW(HKEY_CURRENT_USER, sub, 0, KEY_READ, &k) != ERROR_SUCCESS) return false;
    DWORD type = 0, size = sizeof(DWORD), v = 0;
    LONG r = RegQueryValueExW(k, name, nullptr, &type, reinterpret_cast<BYTE*>(&v), &size);
    RegCloseKey(k);
    if (r != ERROR_SUCCESS || type != REG_DWORD) return false;
    *out = v;
    return true;
}

bool RegistryWriteStr(const wchar_t* sub, const wchar_t* name, const std::wstring& v) {
    HKEY k = nullptr;
    if (RegCreateKeyExW(HKEY_CURRENT_USER, sub, 0, nullptr, 0, KEY_WRITE, nullptr, &k, nullptr) !=
        ERROR_SUCCESS)
        return false;
    LONG r = RegSetValueExW(k, name, 0, REG_SZ,
                            reinterpret_cast<const BYTE*>(v.c_str()),
                            static_cast<DWORD>((v.size() + 1) * sizeof(wchar_t)));
    RegCloseKey(k);
    return r == ERROR_SUCCESS;
}

bool RegistryReadStr(const wchar_t* sub, const wchar_t* name, std::wstring* out) {
    HKEY k = nullptr;
    if (RegOpenKeyExW(HKEY_CURRENT_USER, sub, 0, KEY_READ, &k) != ERROR_SUCCESS) return false;
    DWORD type = 0, size = 0;
    if (RegQueryValueExW(k, name, nullptr, &type, nullptr, &size) != ERROR_SUCCESS ||
        (type != REG_SZ && type != REG_EXPAND_SZ) || size == 0) {
        RegCloseKey(k);
        return false;
    }
    std::wstring buf(size / sizeof(wchar_t) + 1, L'\0');
    LONG r = RegQueryValueExW(k, name, nullptr, &type, reinterpret_cast<BYTE*>(&buf[0]), &size);
    RegCloseKey(k);
    if (r != ERROR_SUCCESS) return false;
    buf.resize(size / sizeof(wchar_t));
    while (!buf.empty() && buf.back() == L'\0') buf.pop_back();
    if (out) *out = buf;
    return true;
}

bool RegistryDeleteValue(const wchar_t* sub, const wchar_t* name) {
    HKEY k = nullptr;
    if (RegOpenKeyExW(HKEY_CURRENT_USER, sub, 0, KEY_SET_VALUE, &k) != ERROR_SUCCESS) return false;
    LONG r = RegDeleteValueW(k, name);
    RegCloseKey(k);
    return r == ERROR_SUCCESS;
}

bool ForegroundIsFullscreen(HWND self) {
    HWND fg = GetForegroundWindow();
    if (!fg || fg == self || IsIconic(fg)) return false;

    wchar_t cls[64] = {};
    GetClassNameW(fg, cls, 64);
    /* 桌面 / 任务栏 / 我们的另一个窗口：都不算 */
    if (wcscmp(cls, L"Shell_TrayWnd") == 0 || wcscmp(cls, L"Progman") == 0 ||
        wcscmp(cls, L"WorkerW") == 0)
        return false;

    RECT r = {};
    if (!GetWindowRect(fg, &r)) return false;
    HMONITOR mon = MonitorFromWindow(fg, MONITOR_DEFAULTTONEAREST);
    MONITORINFO mi = { sizeof(MONITORINFO) };
    if (!GetMonitorInfoW(mon, &mi)) return false;

    const int tol = 2;
    return r.left <= mi.rcMonitor.left + tol && r.top <= mi.rcMonitor.top + tol &&
           r.right >= mi.rcMonitor.right - tol && r.bottom >= mi.rcMonitor.bottom - tol;
}

std::wstring Format(const wchar_t* fmt, ...) {
    wchar_t buf[512] = {};
    va_list ap;
    va_start(ap, fmt);
    _vsnwprintf_s(buf, _countof(buf), _TRUNCATE, fmt, ap);
    va_end(ap);
    return buf;
}

}  // namespace ui

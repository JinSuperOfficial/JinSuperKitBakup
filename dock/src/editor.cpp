#include "editor.h"

#include <windows.h>

#include <string>
#include <vector>

#include "timetable.h"
#include "ui.h"

namespace editor {
namespace {

HWND g_win = nullptr;
HWND g_dock = nullptr;

struct RowEdits {
    HWND label = nullptr;
    HWND start = nullptr;
    HWND end = nullptr;
    HWND sub[5] = {};
};

std::vector<RowEdits> g_rows;
HWND g_bell[2] = {};
HWND g_save = nullptr;
HWND g_reset = nullptr;
HWND g_close = nullptr;

const int kIdSave = 1001;
const int kIdReset = 1002;
const int kIdClose = 1003;

std::wstring Hm(int minute) {
    if (minute < 0) minute = 0;
    return ui::Format(L"%02d:%02d", minute / 60, minute % 60);
}

void TrimInPlace(std::wstring* s) {
    size_t a = 0, b = s->size();
    while (a < b && ((*s)[a] == L' ' || (*s)[a] == L'\t' || (*s)[a] == L'\r')) ++a;
    while (b > a && ((*s)[b - 1] == L' ' || (*s)[b - 1] == L'\t' || (*s)[b - 1] == L'\r')) --b;
    *s = s->substr(a, b - a);
}

bool ParseHm(const std::wstring& raw, int* out) {
    std::wstring s = raw;
    TrimInPlace(&s);
    for (wchar_t& c : s) {
        if (c == L'：') c = L':';
        if (c == L'。') c = L':';
    }
    const size_t c = s.find(L':');
    if (c == std::wstring::npos) return false;
    const std::wstring hs = s.substr(0, c), ms = s.substr(c + 1);
    if (hs.empty() || ms.empty()) return false;
    wchar_t* e1 = nullptr;
    wchar_t* e2 = nullptr;
    const long h = wcstol(hs.c_str(), &e1, 10);
    const long m = wcstol(ms.c_str(), &e2, 10);
    if (!e1 || *e1 != 0 || !e2 || *e2 != 0) return false;
    if (h < 0 || h > 23 || m < 0 || m > 59) return false;
    *out = static_cast<int>(h * 60 + m);
    return true;
}

std::wstring GetText(HWND h) {
    wchar_t buf[512] = {};
    if (h) GetWindowTextW(h, buf, 512);
    return buf;
}

HFONT ChildFont() {
    /* 表大、行多，用 10 号正文，150% 缩放下也放得下 */
    return ui::Font(ui::F10, false);
}

HWND MakeEdit(HWND parent, const RECT& r, const std::wstring& text, DWORD extra = 0) {
    HWND h = CreateWindowExW(0, L"EDIT", text.c_str(),
                             WS_CHILD | WS_VISIBLE | WS_BORDER | ES_AUTOHSCROLL | extra, r.left,
                             r.top, r.right - r.left, r.bottom - r.top, parent, nullptr,
                             reinterpret_cast<HINSTANCE>(GetWindowLongPtrW(parent, GWLP_HINSTANCE)),
                             nullptr);
    if (h) SendMessageW(h, WM_SETFONT, reinterpret_cast<WPARAM>(ChildFont()), TRUE);
    return h;
}

void StaticText(HWND parent, const RECT& r, const std::wstring& text, bool bold) {
    HWND h = CreateWindowExW(0, L"STATIC", text.c_str(), WS_CHILD | WS_VISIBLE, r.left, r.top,
                             r.right - r.left, r.bottom - r.top, parent, nullptr, nullptr,
                             nullptr);
    if (h) SendMessageW(h, WM_SETFONT, reinterpret_cast<WPARAM>(ui::Font(ui::F10, bold)), TRUE);
}

void BuildControls(HWND hwnd) {
    RECT cr;
    GetClientRect(hwnd, &cr);
    const int pad = ui::Dp(10);
    const int gap = ui::Dp(4);
    const int colLabel = ui::Dp(84);
    const int colTime = ui::Dp(50);
    int colSub = (cr.right - pad * 2 - colLabel - colTime * 2 - gap * 7) / 5;
    if (colSub < ui::Dp(64)) colSub = ui::Dp(64);
    const int y0 = ui::Dp(28);
    const int reserved = ui::Dp(6) + ui::Dp(20) + ui::Dp(8) + ui::Dp(24) + ui::Dp(10);
    int step = (cr.bottom - y0 - reserved) / (tt::Count() > 0 ? tt::Count() : 1);
    if (step > ui::Dp(26)) step = ui::Dp(26);
    if (step < ui::Dp(16)) step = ui::Dp(16);
    const int rowH = step - ui::Dp(2);
    int x = pad;

    /* 表头 */
    struct { const wchar_t* t; int w; } heads[] = {
        { L"节次", colLabel }, { L"开始", colTime }, { L"结束", colTime },
        { L"周一", colSub }, { L"周二", colSub }, { L"周三", colSub },
        { L"周四", colSub }, { L"周五", colSub },
    };
    x = pad;
    for (const auto& h : heads) {
        RECT r = { x, ui::Dp(6), x + h.w, ui::Dp(26) };
        StaticText(hwnd, r, h.t, true);
        x += h.w + gap;
    }

    for (int i = 0; i < tt::Count(); ++i) {
        const tt::Period& p = tt::At(i);
        const int y = y0 + i * step;
        RowEdits row;
        RECT r = { pad, y, pad + colLabel, y + rowH };
        row.label = MakeEdit(hwnd, r, p.label);
        x = pad + colLabel + gap;
        r = { x, y, x + colTime, y + rowH };
        row.start = MakeEdit(hwnd, r, Hm(p.start));
        x += colTime + gap;
        r = { x, y, x + colTime, y + rowH };
        row.end = MakeEdit(hwnd, r, Hm(p.end));
        x += colTime + gap;
        for (int d = 0; d < 5; ++d) {
            r = { x, y, x + colSub, y + rowH };
            row.sub[d] = MakeEdit(hwnd, r, p.subject[d]);
            x += colSub + gap;
        }
        g_rows.push_back(row);
    }

    const int by = y0 + tt::Count() * step + ui::Dp(6);
    StaticText(hwnd, RECT{ pad, by, pad + ui::Dp(70), by + rowH }, L"午间响铃", false);
    int bx = pad + ui::Dp(70) + gap;
    g_bell[0] = MakeEdit(hwnd, RECT{ bx, by, bx + ui::Dp(62), by + rowH }, Hm(tt::Bell(0)));
    bx += ui::Dp(62) + ui::Dp(24);
    StaticText(hwnd, RECT{ bx, by, bx + ui::Dp(70), by + rowH }, L"晚间响铃", false);
    bx += ui::Dp(70) + gap;
    g_bell[1] = MakeEdit(hwnd, RECT{ bx, by, bx + ui::Dp(62), by + rowH }, Hm(tt::Bell(1)));

    const int fy = by + ui::Dp(34);
    g_save = CreateWindowExW(0, L"BUTTON", L"保存", WS_CHILD | WS_VISIBLE | BS_DEFPUSHBUTTON,
                             pad, fy, ui::Dp(80), ui::Dp(24), hwnd,
                             reinterpret_cast<HMENU>(static_cast<INT_PTR>(kIdSave)), nullptr,
                             nullptr);
    g_reset = CreateWindowExW(0, L"BUTTON", L"恢复默认", WS_CHILD | WS_VISIBLE, pad + ui::Dp(88),
                              fy, ui::Dp(92), ui::Dp(24), hwnd,
                              reinterpret_cast<HMENU>(static_cast<INT_PTR>(kIdReset)), nullptr,
                              nullptr);
    g_close = CreateWindowExW(0, L"BUTTON", L"关闭", WS_CHILD | WS_VISIBLE,
                              pad + ui::Dp(188), fy, ui::Dp(70), ui::Dp(24), hwnd,
                              reinterpret_cast<HMENU>(static_cast<INT_PTR>(kIdClose)), nullptr,
                              nullptr);
    SendMessageW(g_save, WM_SETFONT, reinterpret_cast<WPARAM>(ChildFont()), TRUE);
    SendMessageW(g_reset, WM_SETFONT, reinterpret_cast<WPARAM>(ChildFont()), TRUE);
    SendMessageW(g_close, WM_SETFONT, reinterpret_cast<WPARAM>(ChildFont()), TRUE);
    SendMessageW(g_bell[0], EM_SETLIMITTEXT, 8, 0);
    SendMessageW(g_bell[1], EM_SETLIMITTEXT, 8, 0);
    (void)cr;
}

void FillFromTable() {
    for (size_t i = 0; i < g_rows.size() && static_cast<int>(i) < tt::Count(); ++i) {
        const tt::Period& p = tt::At(static_cast<int>(i));
        SetWindowTextW(g_rows[i].label, p.label.c_str());
        SetWindowTextW(g_rows[i].start, Hm(p.start).c_str());
        SetWindowTextW(g_rows[i].end, Hm(p.end).c_str());
        for (int d = 0; d < 5; ++d) SetWindowTextW(g_rows[i].sub[d], p.subject[d].c_str());
    }
    if (g_bell[0]) SetWindowTextW(g_bell[0], Hm(tt::Bell(0)).c_str());
    if (g_bell[1]) SetWindowTextW(g_bell[1], Hm(tt::Bell(1)).c_str());
}

bool Save(HWND hwnd) {
    int bell0 = 0, bell1 = 0;
    if (!ParseHm(GetText(g_bell[0]), &bell0) || !ParseHm(GetText(g_bell[1]), &bell1)) {
        MessageBoxW(hwnd, L"响铃时间要写成「时:分」，例如 12:20。", L"课表 / 时间",
                    MB_OK | MB_ICONWARNING);
        return false;
    }

    std::wstring out = ui::Format(L"B\t%d\t%d", bell0, bell1);
    for (size_t i = 0; i < g_rows.size(); ++i) {
        int start = 0, end = 0;
        if (!ParseHm(GetText(g_rows[i].start), &start) ||
            !ParseHm(GetText(g_rows[i].end), &end)) {
            MessageBoxW(hwnd, ui::Format(L"第 %d 节的时间格式不对，要写成「时:分」。",
                                         static_cast<int>(i) + 1).c_str(),
                        L"课表 / 时间", MB_OK | MB_ICONWARNING);
            return false;
        }
        if (end <= start) {
            MessageBoxW(hwnd, ui::Format(L"第 %d 节的结束时间必须晚于开始时间。",
                                         static_cast<int>(i) + 1).c_str(),
                        L"课表 / 时间", MB_OK | MB_ICONWARNING);
            return false;
        }
        out += L"\nP";
        out += ui::Format(L"\t%d\t%d\t%d\t", tt::At(static_cast<int>(i)).kind, start, end);
        out += GetText(g_rows[i].label);
        for (int d = 0; d < 5; ++d) {
            out += L"\t";
            out += GetText(g_rows[i].sub[d]);
        }
        for (int d = 0; d < 5; ++d) {
            out += L"\t";
            out += tt::At(static_cast<int>(i)).teacher[d];
        }
    }
    if (!tt::Apply(out)) {
        MessageBoxW(hwnd, L"保存失败：课表格式不认识。", L"课表 / 时间", MB_OK | MB_ICONERROR);
        return false;
    }
    if (g_dock) PostMessageW(g_dock, WM_APP + 3, 0, 0);
    bool hasTuo = false;
    for (int i = 0; i < tt::Count(); ++i) {
        if (tt::At(i).label.find(L"托管") != std::wstring::npos) hasTuo = true;
    }
    MessageBoxW(hwnd,
                ui::Format(L"课表已保存：%d 节。%s悬浮窗已按新时间重画。", tt::Count(),
                           hasTuo ? L"托管/四 在这一份里。" : L"")
                    .c_str(),
                L"课表 / 时间", MB_OK | MB_ICONINFORMATION);
    return true;
}

LRESULT CALLBACK WndProc(HWND hwnd, UINT msg, WPARAM wp, LPARAM lp) {
    switch (msg) {
        case WM_CREATE:
            BuildControls(hwnd);
            return 0;
        case WM_COMMAND:
            switch (LOWORD(wp)) {
                case kIdSave: Save(hwnd); return 0;
                case kIdReset:
                    tt::ResetDefaults();
                    FillFromTable();
                    if (g_dock) PostMessageW(g_dock, WM_APP + 3, 0, 0);
                    return 0;
                case kIdClose: DestroyWindow(hwnd); return 0;
                default: break;
            }
            return 0;
        case WM_CLOSE:
            DestroyWindow(hwnd);
            return 0;
        case WM_DESTROY:
            g_win = nullptr;
            g_rows.clear();
            for (HWND& h : g_bell) h = nullptr;
            g_save = g_reset = g_close = nullptr;
            return 0;
        default: break;
    }
    return DefWindowProcW(hwnd, msg, wp, lp);
}

}  // namespace

void Open(HWND dock) {
    g_dock = dock;
    if (IsWindow(g_win)) {
        ShowWindow(g_win, SW_SHOW);
        SetForegroundWindow(g_win);
        return;
    }
    if (tt::Count() < 1) return;

    WNDCLASSEXW wc = { sizeof(WNDCLASSEXW) };
    wc.lpfnWndProc = WndProc;
    wc.hInstance = reinterpret_cast<HINSTANCE>(GetWindowLongPtrW(dock, GWLP_HINSTANCE));
    wc.hCursor = LoadCursorW(nullptr, IDC_ARROW);
    wc.hbrBackground = reinterpret_cast<HBRUSH>(COLOR_WINDOW + 1);
    wc.lpszClassName = L"JinSuperTimetableEditor";
    wc.hIcon = LoadIconW(wc.hInstance, MAKEINTRESOURCEW(1));
    wc.hIconSm = wc.hIcon;
    RegisterClassExW(&wc);

    const int pad = ui::Dp(10);
    const int gap = ui::Dp(4);
    int clientW = pad * 2 + ui::Dp(84) + ui::Dp(50) * 2 + ui::Dp(120) * 5 + gap * 7;
    int clientH = ui::Dp(30) + tt::Count() * ui::Dp(22) + ui::Dp(6) + ui::Dp(20) +
                  ui::Dp(8) + ui::Dp(24) + ui::Dp(14);

    RECT work = { 0, 0, 0, 0 };
    SystemParametersInfoW(SPI_GETWORKAREA, 0, &work, 0);
    const int maxW = work.right - work.left - ui::Dp(40);
    const int maxH = work.bottom - work.top - ui::Dp(40);
    if (clientW > maxW) clientW = maxW;
    if (clientH > maxH) clientH = maxH;
    RECT wr = { 0, 0, clientW, clientH };
    AdjustWindowRectEx(&wr, WS_OVERLAPPEDWINDOW, FALSE, WS_EX_DLGMODALFRAME);
    const int w = wr.right - wr.left, h = wr.bottom - wr.top;
    int x = work.left + ui::Dp(8);
    int y = work.top + ui::Dp(8);

    g_win = CreateWindowExW(WS_EX_DLGMODALFRAME, L"JinSuperTimetableEditor",
                            L"课表 / 时间编辑器 · 改完点保存", WS_OVERLAPPEDWINDOW, x, y, w, h,
                            dock, nullptr, wc.hInstance, nullptr);
    if (!g_win) return;
    ShowWindow(g_win, SW_SHOW);
    SetForegroundWindow(g_win);
}

bool IsOpen() { return IsWindow(g_win) != FALSE; }

}  // namespace editor

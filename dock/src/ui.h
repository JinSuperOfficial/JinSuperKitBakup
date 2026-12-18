/* ===========================================================================
   ui.h —— 两个小程序共用的那点 Win32 脚手架
   ---------------------------------------------------------------------------
   只有三件事：DPI 缩放、圆角卡片（GDI 画，不用 GDI+）、把画好的东西存成 BMP。
   主题色和站点一致（纸感 + DeepSeek 蓝），整份 UI 就这两个颜色在说话。

   ★ 全部静态链接（-static -static-libgcc -static-libstdc++），
     exe 不依赖 MinGW 的运行时 DLL —— 这就是需求里的「无需运行时环境」。
   =========================================================================== */
#pragma once

#include <windows.h>
#include <windowsx.h>   /* GET_X_LPARAM / GET_Y_LPARAM */
#include <string>

namespace ui {

/* ---- 主题色（和站点 token 对齐：--paper / --ink / --cta-bg …） ---- */
constexpr COLORREF kPaper      = RGB(0xFF, 0xFC, 0xF7);
constexpr COLORREF kPaper2     = RGB(0xF4, 0xEF, 0xE7);
constexpr COLORREF kInk        = RGB(0x2E, 0x2A, 0x26);
constexpr COLORREF kInkSoft    = RGB(0x6B, 0x63, 0x5A);
constexpr COLORREF kInkFaint   = RGB(0xA9, 0xA2, 0x9A);
constexpr COLORREF kLine       = RGB(0xE7, 0xDF, 0xD3);
constexpr COLORREF kAccent     = RGB(0x39, 0x64, 0xFE);   /* DeepSeek 蓝 */
constexpr COLORREF kAccentSoft = RGB(0xEC, 0xF0, 0xFF);
constexpr COLORREF kOlive      = RGB(0x6E, 0x88, 0x4E);
constexpr COLORREF kClay       = RGB(0xC0, 0x5A, 0x2E);
constexpr COLORREF kWhite      = RGB(0xFF, 0xFF, 0xFF);

/* ---- DPI ---- */
int   Dpi();               /* 进程起来后调一次 InitDpi()，之后 Dp() 按它缩放 */
void  InitDpi();
int   Dp(int v);           /* 设计稿按 96 DPI 写的，这里按实际 DPI 放大 */
void  OverrideDpi(int dpi);/* 只给 --shot 用：假装成 192 DPI 就能出 2 倍图 */

/* 界面缩放（拖悬浮窗右下角 / 右边缘改大小就改它；0.7–1.8）。
   Dp() 会把它乘进去 —— 排版、字号、圆角一起缩，所以只需要这一个数。
   改了之后缓存的 HFONT 会作废重建，别在 WM_PAINT 里调。 */
void   SetUiScale(double s);
double UiScale();

/* ---- 字体（一次性建好，全程序复用；别在 WM_PAINT 里 CreateFont） ---- */
enum FontId { F10 = 0, F11, F12, F13, F14, F20, F32, F16, F18, F_COUNT };
HFONT Font(FontId id, bool bold = false);

/* ---- 画 ---- */
void FillRound(HDC dc, const RECT& r, int radius, COLORREF fill);
void StrokeRound(HDC dc, const RECT& r, int radius, COLORREF line, int width = 1);
void TextBox(HDC dc, const std::wstring& s, RECT r, FontId font, COLORREF color,
             UINT flags = DT_LEFT | DT_SINGLELINE | DT_VCENTER | DT_NOPREFIX, bool bold = false);
void Card(HDC dc, int w, int h, int radius);            /* 底色 + 细边，一次性铺好 */

/* 四枚线性图标（侧栏 / 顶栏用）。坐标按 24×24 的 viewBox 写死，画的时候缩放到 r。 */
enum IconKind { IC_DICE = 0, IC_LIST, IC_PEN, IC_COG };
void Icon(HDC dc, const RECT& r, IconKind kind, COLORREF color);

/* 量一段文字在当前字体下有多宽（做「缩字号再省略」用） */
int  TextWidth(HDC dc, const std::wstring& s, FontId font, bool bold = false);
void SetRoundRegion(HWND hwnd, int w, int h, int radius);

/* ---- 存图（--shot 调试用，也用来在没有屏幕的环境里检查排版） ---- */
bool SaveRectAsBmp(const std::wstring& path, int w, int h,
                   void (*paint)(HDC, int, int));

/* ---- 小工具 ---- */
std::wstring ExePath();
std::wstring ExeDir();
bool  RegistryWrite(const wchar_t* sub, const wchar_t* name, DWORD v);
bool  RegistryReadDword(const wchar_t* sub, const wchar_t* name, DWORD* out);
bool  RegistryWriteStr(const wchar_t* sub, const wchar_t* name, const std::wstring& v);
bool  RegistryReadStr(const wchar_t* sub, const wchar_t* name, std::wstring* out);
bool  RegistryDeleteValue(const wchar_t* sub, const wchar_t* name);

/* 前景窗口是不是「占满一整块屏」的全屏程序（判断用；本程序的窗口不算） */
bool ForegroundIsFullscreen(HWND self);

std::wstring Format(const wchar_t* fmt, ...);

}  // namespace ui

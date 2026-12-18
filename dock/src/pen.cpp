/* ===========================================================================
   pen.cpp —— 「笔」的三种设置（见 pen.h）
   ---------------------------------------------------------------------------
   SeewoPen 的实现就是 InjectTouchInput 注入五根手指：五点在屏幕中间开始
   张开，向内收拢，再抬起 —— 和真手指捏一下在系统眼里没有区别。约 140ms。

   ★ 注入点选「光标所在那块屏的工作区中心」，不选光标位置：用户点按钮时
     光标正在悬浮窗上，往那儿注入等于在点我们自己的按钮。
   ★ 顺序是 DOWN(张开) → 7 帧 UPDATE(收拢) → UP；每帧 16ms。
   ★ 注入要 _WIN32_WINNT >= 0x0602；这里在 include 之前自己定，免得
     MinGW 的默认值把 POINTER_TOUCH_INFO 藏起来。
   =========================================================================== */
#ifndef _WIN32_WINNT
#define _WIN32_WINNT 0x0A00
#endif

#include "pen.h"

#include <cmath>
#include <string>

#include "ui.h"

namespace pen {

namespace {

const wchar_t* kAppKey = L"Software\\JinSuper\\SmartDock";
const wchar_t* kValueName = L"Pen";

const UINT kPoints = 5;

/* 只初始化一次；第二次点笔时不能再调（会报「已初始化」） */
bool EnsureInjectReady() {
    static int state = 0; /* 0 = 还没试过, 1 = 成, -1 = 败 */
    if (state == 1) return true;
    if (state == -1) return false;
    state = InitializeTouchInjection(kPoints, TOUCH_FEEDBACK_NONE) ? 1 : -1;
    return state == 1;
}

POINT PinchCenter() {
    POINT c = { 0, 0 };
    GetCursorPos(&c);
    const HMONITOR mon = MonitorFromPoint(c, MONITOR_DEFAULTTOPRIMARY);
    MONITORINFO mi = { sizeof(MONITORINFO) };
    if (mon && GetMonitorInfoW(mon, &mi)) {
        POINT out;
        out.x = (mi.rcWork.left + mi.rcWork.right) / 2;
        out.y = (mi.rcWork.top + mi.rcWork.bottom) / 2;
        return out;
    }
    return c;
}

/* 第 i 根手指在半径 r 上的位置：五根均匀分布在圆周上，第一根在正上方 */
POINT FingerAt(const POINT& center, int i, int r) {
    const double kPi = 3.14159265358979;
    const double a = (-90.0 + i * 72.0) * kPi / 180.0;
    POINT p;
    p.x = center.x + static_cast<int>(r * std::cos(a));
    p.y = center.y + static_cast<int>(r * std::sin(a));
    return p;
}

void MakeContact(POINTER_TOUCH_INFO* ti, int i, const POINT& center, int r, DWORD flags) {
    const POINT p = FingerAt(center, i, r);
    ti->pointerInfo.pointerType = PT_TOUCH;
    ti->pointerInfo.pointerId = static_cast<UINT>(1000 + i); /* 同一根手指跨帧要同一个 id */
    ti->pointerInfo.ptPixelLocation = p;
    ti->pointerInfo.pointerFlags = flags;
    ti->touchFlags = TOUCH_FLAG_NONE;
    ti->touchMask = TOUCH_MASK_CONTACTAREA | TOUCH_MASK_PRESSURE;
    ti->rcContact = RECT{ p.x - 2, p.y - 2, p.x + 2, p.y + 2 };
    ti->pressure = 32000;
}

}  // namespace

Mode FromRegistry() {
    DWORD v = 0;
    if (!ui::RegistryReadDword(kAppKey, kValueName, &v)) return SEEWO; /* 默认五指捏合 */
    if (v > SEEWO) return SEEWO;
    return static_cast<Mode>(v);
}

void Save(Mode mode) {
    ui::RegistryWrite(kAppKey, kValueName, static_cast<DWORD>(mode));
}

bool FiveFingerPinch() {
    if (!EnsureInjectReady()) return false;

    const POINT center = PinchCenter();
    const int r0 = 132; /* 张开时的手指半径（物理像素） */
    const int r1 = 34;  /* 收拢后 */
    const int frames = 7;

    POINTER_TOUCH_INFO ti[kPoints] = {};
    for (UINT i = 0; i < kPoints; ++i) {
        MakeContact(&ti[i], static_cast<int>(i), center, r0,
                    POINTER_FLAG_DOWN | POINTER_FLAG_INRANGE | POINTER_FLAG_INCONTACT);
    }
    if (!InjectTouchInput(kPoints, ti)) return false; /* 调用方会退回屏幕笔 */

    for (int f = 1; f <= frames; ++f) {
        const int r = r0 + (r1 - r0) * f / frames;
        for (UINT i = 0; i < kPoints; ++i) {
            MakeContact(&ti[i], static_cast<int>(i), center, r,
                        POINTER_FLAG_UPDATE | POINTER_FLAG_INRANGE | POINTER_FLAG_INCONTACT);
        }
        InjectTouchInput(kPoints, ti);
        Sleep(16);
    }

    for (UINT i = 0; i < kPoints; ++i) {
        MakeContact(&ti[i], static_cast<int>(i), center, r1,
                    POINTER_FLAG_UP | POINTER_FLAG_INRANGE | POINTER_FLAG_INCONTACT);
    }
    InjectTouchInput(kPoints, ti);
    return true;
}

int SelfTestPinch(const std::wstring& path) {
    std::wstring log;
    int code = 0;

    /* 只探测「能不能注入触摸」，**不真的捏**：自检可能在老师正在用的窗口上跑，
       捏一下会缩放 / 点到他正在用的软件。真手势只在按「笔」时注入。 */
    const BOOL initOk = EnsureInjectReady();
    const DWORD err = initOk ? ERROR_SUCCESS : GetLastError();
    log += std::wstring(L"InitializeTouchInjection: ")
           + (initOk ? std::wstring(L"OK（这台机器能注入五点触摸）")
                     : ui::Format(L"FAILED err=%lu", err)) + L"\r\n";
    log += L"没有真的捏合（怕影响你正在用的窗口）；按「笔」时才会注入五指捏合。\r\n";
    if (!initOk) code = static_cast<int>(err ? err : 1);

    HANDLE f = CreateFileW(path.c_str(), GENERIC_WRITE, 0, nullptr, CREATE_ALWAYS,
                           FILE_ATTRIBUTE_NORMAL, nullptr);
    if (f == INVALID_HANDLE_VALUE) return code ? code : 3;
    const int bytes = static_cast<int>(log.size() * sizeof(wchar_t));
    DWORD wrote = 0;
    WriteFile(f, log.data(), static_cast<DWORD>(bytes), &wrote, nullptr);
    CloseHandle(f);
    return code;
}

}  // namespace pen

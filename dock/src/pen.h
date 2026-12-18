/* ===========================================================================
   pen.h —— 「笔」这一件的三种设置
   ---------------------------------------------------------------------------
   设置里的「画笔功能」有三个值（默认第三个）：

     关闭          0  按钮灰掉，点它不做事
     屏幕笔        1  dock 自己画的全屏批注层（annotation.cpp）
     SeewoPen      2  向系统注入一次**真的五点触摸**（五指捏合）：
                      希沃一体机上这个手势就是唤笔的手势，注入之后由系统
                      当成用户自己捏了一下，不依赖希沃给不给命令行入口

   ★ 为什么是「注入五指捏合」而不是直接调希沃的笔：
     希沃的批注是 EasiNote 内部模式，没有对外命令行入口（见 README）；
     但一体机的触摸驱动认「五指捏合」这个系统手势。注入触摸（Windows 8+
     的 InjectTouchInput）就是把手指「替用户捏一下」。
   ★ 注入失败（没触摸屏 / 被策略挡了）时调用方会退回屏幕笔，
     所以按钮在任何机器上都不会是死的。
   =========================================================================== */
#pragma once

#include <windows.h>

#include <string>

namespace pen {

enum Mode {
    OFF = 0,
    SCREEN = 1,
    SEEWO = 2, /* 默认：五指捏合 */
};

/* 注册表里的设置（HKCU\Software\JinSuper\SmartDock\Pen），没写过就是 SEEWO */
Mode FromRegistry();
void Save(Mode mode);

/* 五指捏合：成功注入返回 true（约 150ms，会 Sleep，别在 WM_PAINT 里调） */
bool FiveFingerPinch();

/* 自检（--pinch-test out.txt）：真的注入一次，把结果写成文本。
   返回 0 = 注入成功；非 0 = 失败（同一份错误码也写进那个文本）。 */
int SelfTestPinch(const std::wstring& path);

}  // namespace pen

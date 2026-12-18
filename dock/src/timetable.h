/* ===========================================================================
   timetable.h —— 运行期课表（内置课表 / 时间编辑器的那一份）
   ---------------------------------------------------------------------------
   默认值还是 dock/gen-data.mjs 生成的 data_gen.h；用户在「课表 / 时间」
   编辑器里改过之后，写进 HKCU\Software\JinSuper\SmartDock 的 Timetable
   （REG_SZ，一行一节），下次启动优先读它。改错了删掉这个值就回默认。
   =========================================================================== */
#pragma once

#include <string>

namespace tt {

struct Period {
    std::wstring label;        /* 早自修 / 一 … / 晚自习三 */
    int          kind = 0;     /* 0 上课 / 1 休息 / 2 整行活动 */
    int          start = 0;    /* 距 0 点的分钟数 */
    int          end = 0;
    std::wstring subject[5];   /* 周一 … 周五 */
    std::wstring teacher[5];
};

void Load();                   /* 启动时调一次：先注册表，没有就默认 */
int  Count();
const Period& At(int i);

std::wstring Serialize();      /* 当前内存里的课表 → 存盘文本 */
bool Apply(const std::wstring& text);  /* 解析 + 落注册表 + 换内存 */
void ResetDefaults();          /* 回默认（并清掉注册表里的自定义） */
bool IsCustom();

int  Bell(int i);              /* 0 = 中午响铃，1 = 晚间响铃（分钟） */
void SetBells(int b0, int b1);

}  // namespace tt

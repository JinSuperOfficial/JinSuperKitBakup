/* ===========================================================================
   queue.h —— 叮铃开饭系统的只读客户端（811 那一条排队状态）

   只做三件事：
     · GET /api/classes  → 找「八11班」那一条，拿 status / queueOrder / isTop
     · GET /api/batch-schedule/lunch|dinner → 两批时间（算饭点窗口）
     · 把结果攒成一个 Info 给界面用

   ★ 只读、不登录、不写服务端；6 秒一次，失败就标离线（界面自己降级）。
   ★ 后台线程干活，界面线程只取快照 —— 勾子（WM_TIMER）里绝不阻塞。
   =========================================================================== */
#pragma once

#include <windows.h>
#include <string>

namespace queue {

enum State {
    ST_OFFLINE = 0,  /* 连不上 / 还没结果 */
    ST_IDLE,         /* 未排队（白色） */
    ST_WAITING,      /* 排队中（橙色，带队号） */
    ST_CALLED,       /* 已叫号（绿色，可以去食堂） */
    ST_ENTERED,      /* 已进入食堂（红色） */
};

struct Info {
    int  state = ST_OFFLINE;
    int  order = 0;      /* queueOrder；0 = 没有 */
    bool is_top = false; /* 队首 */
    bool fresh = false;  /* 最近一次拉取成功 */
    int  age_sec = -1;   /* 距上次成功多少秒 */
};

/* 起后台线程（只调一次）；刷新完会 PostMessage(hwnd, WM_APP+1) */
void Init(HWND hwnd);
Info Get();

/* 现在是不是饭点窗口（which: 0 午饭 / 1 晚饭；from/to 是距 0 点的分钟） */
bool InMeal(int minute_of_day, int* which, int* from, int* to);
/* 「第2批 11:47」这种给界面用的文字 */
std::wstring BatchText(int which);   /* 第 1 批 */
std::wstring BatchText2(int which);  /* 第 2 批 */

/* --shot 自检用：同步拉一次（会阻塞，只在命令行里调） */
bool FetchOnce();

}  // namespace queue

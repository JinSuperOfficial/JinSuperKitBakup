/* ===========================================================================
   seewo.h —— 演示模式：把「希沃 / 视睿」相关软件的注册表条目导出成一个文件夹
   ---------------------------------------------------------------------------
   用户要求（原话）：启动时如果启动演示模式，自动下载位于计算机注册表相关
   软件的条目到 <AppData>\jinsuper-desktop\hwk\seewo_application_reg\

   干什么：
     · 扫 HKCU / HKLM 下名字或安装信息带 seewo / easinote / 希沃 / 视睿 的
       注册表键（含 Classes、App Paths、Services、卸载表）；
     · 每个命中的键写成一个可读的 .txt（值名 + 类型 + 内容，二进制给十六进制）；
     · 再写一份 index.txt：这次找到哪些、时间、目录。
   为什么要它：希沃的笔没有命令行入口（见 dock/README），要接它的手势 / 组件
   就得先知道这台机器上装了哪些希沃组件、注册在哪儿。这是「采集信息」，
   **不读也不写用户数据**，只读注册表。

   ★ 输出目录和桌面版的数据目录一致（%APPDATA%\jinsuper-desktop\hwk），
     30394 那台机器上就正好是用户说的
     C:\Users\30394\AppData\Roaming\jinsuper-desktop\hwk\seewo_application_reg\。
   ★ 只读：RegOpenKeyExW(KEY_READ)，不写注册表任何一处。
   =========================================================================== */
#pragma once

#include <string>

namespace seewo {

/* 演示模式启动时调一次。返回导出的文件数（0 = 没扫到希沃相关的键，也会留一份
   index.txt 说明）；出错返回 -1。 */
int DumpForDemo();

}  // namespace seewo

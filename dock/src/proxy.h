/* proxy.h —— SmartDock 内置的本地反代：127.0.0.1 同源，/api 转给学校服务器 */
#pragma once

namespace proxy {
bool Start();   /* 起不来（端口全占）返回 false */
int  Port();    /* 已经在跑就返回端口 */
}  // namespace proxy

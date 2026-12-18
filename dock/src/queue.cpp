#include "queue.h"

#include <winhttp.h>

#include <atomic>
#include <mutex>
#include <string>
#include <thread>

namespace queue {
namespace {

/* 学校那台测试服务（和站点上的下载页说明保持一致） */
const wchar_t* kHost = L"10.132.14.62";
const int      kPort = 2026;
/* 「八11班」的 UTF-8：E5 85 AB = 八 / 31 31 = 11 / E7 8F AD = 班 */
const char*    kClassUtf8 = "\xE5\x85\xAB" "11" "\xE7\x8F\xAD";

std::mutex g_mu;
Info       g_info;
HWND       g_hwnd = nullptr;
bool       g_started = false;

int  g_lunch1 = 700, g_lunch2 = 707;    /* 11:40 / 11:47 */
int  g_dinner1 = 1020, g_dinner2 = 1027;/* 17:00 / 17:07 */
bool g_batch_ok = false;

int ParseHm(const std::string& s) {
    const size_t c = s.find(':');
    if (c == std::string::npos) return -1;
    return atoi(s.substr(0, c).c_str()) * 60 + atoi(s.substr(c + 1).c_str());
}

std::string HttpGet(const wchar_t* path, DWORD* status) {
    std::string body;
    HINTERNET s = WinHttpOpen(L"JinSuperSmartDock/2.0",
                              WINHTTP_ACCESS_TYPE_NO_PROXY, WINHTTP_NO_PROXY_NAME,
                              WINHTTP_NO_PROXY_BYPASS, 0);
    if (!s) return body;
    WinHttpSetTimeouts(s, 2500, 2500, 2500, 3000);
    HINTERNET c = WinHttpConnect(s, kHost, static_cast<INTERNET_PORT>(kPort), 0);
    if (!c) { WinHttpCloseHandle(s); return body; }
    HINTERNET r = WinHttpOpenRequest(c, L"GET", path, nullptr, WINHTTP_NO_REFERER,
                                     WINHTTP_DEFAULT_ACCEPT_TYPES, 0);
    if (r) {
        if (WinHttpSendRequest(r, WINHTTP_NO_ADDITIONAL_HEADERS, 0, WINHTTP_NO_REQUEST_DATA, 0,
                               0, 0)) {
            if (WinHttpReceiveResponse(r, nullptr)) {
                DWORD code = 0, n = sizeof(code);
                WinHttpQueryHeaders(r, WINHTTP_QUERY_STATUS_CODE | WINHTTP_QUERY_FLAG_NUMBER,
                                    WINHTTP_HEADER_NAME_BY_INDEX, &code, &n,
                                    WINHTTP_NO_HEADER_INDEX);
                if (status) *status = code;
                for (;;) {
                    DWORD got = 0;
                    char buf[8192];
                    if (!WinHttpReadData(r, buf, sizeof(buf), &got) || got == 0) break;
                    body.append(buf, got);
                    if (body.size() > 512 * 1024) break;
                }
            }
        }
        WinHttpCloseHandle(r);
    }
    WinHttpCloseHandle(c);
    WinHttpCloseHandle(s);
    return body;
}

/* 从整个数组里抠出「八11班」那个对象（对象里没有嵌套花括号，够用） */
bool ClassSlice(const std::string& body, std::string* out) {
    const size_t at = body.find(kClassUtf8);
    if (at == std::string::npos) return false;
    const size_t open = body.rfind('{', at);
    if (open == std::string::npos) return false;
    size_t close = body.find('}', at);
    if (close == std::string::npos) return false;
    *out = body.substr(open, close - open + 1);
    return true;
}

std::string Field(const std::string& obj, const char* key) {
    const std::string k = std::string("\"") + key + "\":";
    const size_t at = obj.find(k);
    if (at == std::string::npos) return std::string();
    size_t i = at + k.size();
    while (i < obj.size() && (obj[i] == ' ' || obj[i] == '\t')) ++i;
    if (i >= obj.size()) return std::string();
    if (obj[i] == '"') {
        const size_t end = obj.find('"', i + 1);
        return end == std::string::npos ? std::string() : obj.substr(i + 1, end - i - 1);
    }
    const size_t end = obj.find_first_of(",}", i);
    return obj.substr(i, end == std::string::npos ? std::string::npos : end - i);
}

void FetchClasses() {
    DWORD code = 0;
    const std::string body = HttpGet(L"/api/classes", &code);
    std::string obj;
    Info info;
    if (code == 200 && ClassSlice(body, &obj)) {
        const std::string st = Field(obj, "status");
        info.fresh = true;
        info.age_sec = 0;
        info.order = atoi(Field(obj, "queueOrder").c_str());
        info.is_top = Field(obj, "isTop") == "true";
        if (st == "green") info.state = ST_CALLED;
        else if (st == "red") info.state = ST_ENTERED;
        else if (st == "orange") info.state = ST_WAITING;
        else if (st == "white") info.state = ST_IDLE;
        else info.state = ST_OFFLINE;
        if (info.state == ST_IDLE || info.state == ST_ENTERED) info.order = 0;
    }
    std::lock_guard<std::mutex> lk(g_mu);
    if (info.fresh) { info.age_sec = 0; g_info = info; }
    else if (g_info.fresh) { ++g_info.age_sec; }  /* 保留上一次，标个「几秒前」 */
    else { g_info.state = ST_OFFLINE; }
}

void FetchBatches() {
    DWORD c1 = 0, c2 = 0;
    const std::string l = HttpGet(L"/api/batch-schedule/lunch", &c1);
    const std::string d = HttpGet(L"/api/batch-schedule/dinner", &c2);
    int l1 = ParseHm(Field(l, "batch1Time")), l2 = ParseHm(Field(l, "batch2Time"));
    int d1 = ParseHm(Field(d, "batch1Time")), d2 = ParseHm(Field(d, "batch2Time"));
    if (c1 == 200 && l1 > 0 && l2 > 0) { g_lunch1 = l1; g_lunch2 = l2; g_batch_ok = true; }
    if (c2 == 200 && d1 > 0 && d2 > 0) { g_dinner1 = d1; g_dinner2 = d2; g_batch_ok = true; }
}

}  // namespace

void Init(HWND hwnd) {
    if (g_started) return;
    g_started = true;
    g_hwnd = hwnd;
    std::thread([] {
        int tick = 0;
        for (;;) {
            if (tick % 300 == 0) FetchBatches(); /* 6 秒一轮，300 轮 ≈ 半小时对一次批次 */
            FetchClasses();
            if (g_hwnd) PostMessageW(g_hwnd, WM_APP + 1, 0, 0);
            ++tick;
            Sleep(6000); /* 用户要求：5~6 秒一次，保证药丸状态够新 */
        }
    }).detach();
}

Info Get() {
    std::lock_guard<std::mutex> lk(g_mu);
    return g_info;
}

bool InMeal(int m, int* which, int* from, int* to) {
    /* 饭点窗口 = 第 1 批 − 30 分钟 ~ 第 2 批 + 45 分钟（批次每月换，所以现算） */
    const int l_f = g_lunch1 - 30, l_t = g_lunch2 + 45;
    const int d_f = g_dinner1 - 30, d_t = g_dinner2 + 45;
    if (m >= l_f && m <= l_t) { if (which) *which = 0; if (from) *from = l_f; if (to) *to = l_t; return true; }
    if (m >= d_f && m <= d_t) { if (which) *which = 1; if (from) *from = d_f; if (to) *to = d_t; return true; }
    return false;
}

std::wstring BatchText(int which) {
    const int a = which == 0 ? g_lunch1 : g_dinner1;
    wchar_t buf[32];
    swprintf(buf, 32, L"%02d:%02d", a / 60, a % 60);
    return buf;
}

std::wstring BatchText2(int which) {
    const int a = which == 0 ? g_lunch2 : g_dinner2;
    wchar_t buf[32];
    swprintf(buf, 32, L"%02d:%02d", a / 60, a % 60);
    return buf;
}

bool FetchOnce() {
    FetchBatches();
    FetchClasses();
    return Get().fresh;
}

}  // namespace queue

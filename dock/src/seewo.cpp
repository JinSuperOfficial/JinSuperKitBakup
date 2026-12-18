/* ===========================================================================
   seewo.cpp —— 演示模式的注册表导出（说明见 seewo.h）
   ---------------------------------------------------------------------------
   输出：%APPDATA%\jinsuper-desktop\hwk\seewo_application_reg\
           index.txt                    这次扫到什么
           HKLM_SOFTWARE_Seewo.txt      命中键的完整内容（可读文本）
           Uninstall_HKLM_xxx.txt
           ...
   每个 .txt 都是 UTF-8（带 BOM），记事本 / VS Code 直接看。

   扫描范围（都只读）：
     · HKLM\SOFTWARE、HKCU\Software 下一层名字带关键字的键（Seewo、EasiNote…）
     · 上面两处的 Classes（COM 注册，例如 seewo.pen）
     · App Paths（SeewoPen.exe / EasiNote.exe 的安装路径）
     · 三份卸载表（DisplayName / Publisher / InstallLocation 带关键字的条目）
     · Services（触摸驱动 / 希沃服务）
   =========================================================================== */
#include "seewo.h"

#include <windows.h>

#include <cstring>
#include <string>
#include <vector>

#include "ui.h"

namespace seewo {

namespace {

const wchar_t* kDumpDir = L"jinsuper-desktop\\hwk\\seewo_application_reg";

/* 关键字一律小写比较；"cvte" 是视睿的英文名（希沃的母公司） */
const wchar_t* kKeywords[] = { L"seewo", L"easinote", L"希沃", L"cvte", L"视睿" };
const int kKeywordCount = static_cast<int>(sizeof(kKeywords) / sizeof(kKeywords[0]));

const size_t kMaxSubKeys = 4000;   /* 安全阀：别因为某个怪键把整台机器翻一遍 */
const size_t kMaxValueBytes = 4096;/* 单个二进制值最多导 4KB，剩下的标出来 */

struct Found {
    HKEY hive;
    std::wstring hiveName;
    std::wstring sub;   /* 相对 hive 的完整路径，例如 SOFTWARE\Seewo */
    std::wstring note;  /* index.txt 里的说明（卸载表的软件名等） */
};

std::wstring Lower(const std::wstring& s) {
    std::wstring out = s;
    for (size_t i = 0; i < out.size(); ++i) {
        const wchar_t c = out[i];
        if (c >= L'A' && c <= L'Z') out[i] = static_cast<wchar_t>(c - L'A' + L'a');
    }
    return out;
}

bool HasKeyword(const std::wstring& s) {
    if (s.empty()) return false;
    const std::wstring low = Lower(s);
    for (int i = 0; i < kKeywordCount; ++i) {
        if (low.find(kKeywords[i]) != std::wstring::npos) return true;
    }
    return false;
}

bool EnsureDir(const std::wstring& path) {
    if (path.empty()) return false;
    if (CreateDirectoryW(path.c_str(), nullptr)) return true;
    if (GetLastError() == ERROR_ALREADY_EXISTS) return true;
    const size_t pos = path.find_last_of(L"\\/");
    if (pos == std::wstring::npos || pos == 0) return false;
    if (!EnsureDir(path.substr(0, pos))) return false;
    return CreateDirectoryW(path.c_str(), nullptr) != 0 ||
           GetLastError() == ERROR_ALREADY_EXISTS;
}

std::wstring FileNameOf(const std::wstring& hiveName, const std::wstring& sub) {
    std::wstring name = hiveName;
    name += L"_";
    name += sub;
    for (size_t i = 0; i < name.size(); ++i) {
        const wchar_t c = name[i];
        const bool ok = (c >= L'0' && c <= L'9') || (c >= L'A' && c <= L'Z') ||
                        (c >= L'a' && c <= L'z') || c == L'_' || c == L'-';
        if (!ok) name[i] = L'_';
    }
    if (name.size() > 120) name.resize(120);
    name += L".txt";
    return name;
}

/* 宽的 → UTF-8 字节，每个字节先塞进一个 wchar（最后写盘时再按低字节还原） */
std::wstring Utf8(const std::wstring& s) {
    if (s.empty()) return std::wstring();
    const int n = WideCharToMultiByte(CP_UTF8, 0, s.c_str(), static_cast<int>(s.size()),
                                      nullptr, 0, nullptr, nullptr);
    if (n <= 0) return std::wstring();
    std::string buf(static_cast<size_t>(n), '\0');
    WideCharToMultiByte(CP_UTF8, 0, s.c_str(), static_cast<int>(s.size()), &buf[0], n, nullptr,
                        nullptr);
    std::wstring out;
    out.reserve(buf.size());
    for (size_t i = 0; i < buf.size(); ++i)
        out.push_back(static_cast<wchar_t>(static_cast<unsigned char>(buf[i])));
    return out;
}

/* 把 UTF-8（存成一字节一 wchar 的那种）写成带 BOM 的文件 */
bool WriteUtf8File(const std::wstring& path, const std::wstring& utf8Bytes) {
    std::string bytes;
    bytes.push_back(static_cast<char>(0xEF));
    bytes.push_back(static_cast<char>(0xBB));
    bytes.push_back(static_cast<char>(0xBF));
    for (wchar_t c : utf8Bytes) bytes.push_back(static_cast<char>(c & 0xFF));
    HANDLE f = CreateFileW(path.c_str(), GENERIC_WRITE, 0, nullptr, CREATE_ALWAYS,
                           FILE_ATTRIBUTE_NORMAL, nullptr);
    if (f == INVALID_HANDLE_VALUE) return false;
    DWORD wrote = 0;
    const bool ok = WriteFile(f, bytes.data(), static_cast<DWORD>(bytes.size()), &wrote,
                              nullptr) &&
                    wrote == bytes.size();
    CloseHandle(f);
    return ok;
}

std::wstring RegString(HKEY key, const wchar_t* name) {
    DWORD type = 0, bytes = 0;
    if (RegQueryValueExW(key, name, nullptr, &type, nullptr, &bytes) != ERROR_SUCCESS) return std::wstring();
    if (type != REG_SZ && type != REG_EXPAND_SZ) return std::wstring();
    std::vector<BYTE> buf(bytes + sizeof(wchar_t), 0);
    if (RegQueryValueExW(key, name, nullptr, &type, buf.data(), &bytes) != ERROR_SUCCESS)
        return std::wstring();
    return std::wstring(reinterpret_cast<const wchar_t*>(buf.data()));
}

std::wstring ValueText(DWORD type, const BYTE* data, DWORD bytes) {
    if (type == REG_SZ || type == REG_EXPAND_SZ) {
        std::wstring s(reinterpret_cast<const wchar_t*>(data), bytes / sizeof(wchar_t));
        while (!s.empty() && s.back() == L'\0') s.pop_back();
        return L"\"" + s + L"\"";
    }
    if (type == REG_DWORD && bytes >= 4) {
        DWORD v = 0;
        memcpy(&v, data, 4);
        return ui::Format(L"%lu（0x%08lX）", v, v);
    }
    if (type == REG_QWORD && bytes >= 8) {
        ULONGLONG v = 0;
        memcpy(&v, data, 8);
        const DWORD hi = static_cast<DWORD>(v >> 32);
        const DWORD lo = static_cast<DWORD>(v & 0xFFFFFFFFu);
        return ui::Format(L"0x%08lX%08lX", hi, lo);
    }
    if (type == REG_MULTI_SZ) {
        std::wstring all(reinterpret_cast<const wchar_t*>(data), bytes / sizeof(wchar_t));
        while (!all.empty() && all.back() == L'\0') all.pop_back();
        std::wstring out;
        for (size_t i = 0; i < all.size(); ++i) {
            if (all[i] == L'\0') out += L" ｜ ";
            else out += all[i];
        }
        return L"\"" + out + L"\"";
    }
    if (type == REG_BINARY) {
        const size_t n = bytes < kMaxValueBytes ? bytes : kMaxValueBytes;
        std::wstring out;
        for (size_t i = 0; i < n; ++i) out += ui::Format(L"%02X ", data[i]);
        if (bytes > n)
            out += L"…（另有 " + ui::Format(L"%lu", static_cast<DWORD>(bytes - n)) + L" 字节未导出）";
        return out;
    }
    return L"（类型 " + ui::Format(L"%lu", type) + L"，" + ui::Format(L"%lu", bytes) + L" 字节）";
}

const wchar_t* TypeName(DWORD type) {
    switch (type) {
        case REG_SZ: return L"REG_SZ";
        case REG_EXPAND_SZ: return L"REG_EXPAND_SZ";
        case REG_BINARY: return L"REG_BINARY";
        case REG_DWORD: return L"REG_DWORD";
        case REG_QWORD: return L"REG_QWORD";
        case REG_MULTI_SZ: return L"REG_MULTI_SZ";
        case REG_NONE: return L"REG_NONE";
        default: return L"REG_?";
    }
}

void DumpKey(HKEY hive, const std::wstring& fullSub, const std::wstring& display,
             std::wstring* out, int depth, size_t* budget);

void DumpChildren(HKEY hive, const std::wstring& fullSub, const std::wstring& display,
                  std::wstring* out, int depth, size_t* budget) {
    HKEY key = nullptr;
    if (RegOpenKeyExW(hive, fullSub.c_str(), 0, KEY_READ, &key) != ERROR_SUCCESS) return;

    std::vector<std::wstring> names;
    for (DWORD i = 0;; ++i) {
        wchar_t name[512] = {};
        DWORD len = 512;
        const LSTATUS st = RegEnumKeyExW(key, i, name, &len, nullptr, nullptr, nullptr, nullptr);
        if (st == ERROR_NO_MORE_ITEMS) break;
        if (st != ERROR_SUCCESS) break;
        names.push_back(name);
        if (++(*budget) > kMaxSubKeys) {
            *out += L"（子键太多，后面的没有导出）\r\n";
            break;
        }
    }
    RegCloseKey(key);

    if (!names.empty()) {
        *out += L"  子键：";
        for (size_t i = 0; i < names.size(); ++i) {
            *out += (i ? L" ／ " : L"") + names[i];
        }
        *out += L"\r\n";
    }
    if (depth >= 8) {
        *out += L"（层数太深，没有继续往下导）\r\n";
        return;
    }
    for (size_t i = 0; i < names.size(); ++i) {
        DumpKey(hive, fullSub + L"\\" + names[i], display + L"\\" + names[i], out, depth + 1,
                budget);
    }
}

void DumpKey(HKEY hive, const std::wstring& fullSub, const std::wstring& display,
             std::wstring* out, int depth, size_t* budget) {
    HKEY key = nullptr;
    if (RegOpenKeyExW(hive, fullSub.c_str(), 0, KEY_READ, &key) != ERROR_SUCCESS) return;

    const std::wstring label = display;
    *out += L"\r\n[" + label + L"]\r\n";

    for (DWORD i = 0;; ++i) {
        /* 先只枚举名字（数据用 RegQueryValueEx 按名取 —— 两次枚举时
           nameLen 必须重设，不然第二个值起就静悄悄丢了） */
        wchar_t name[1024] = {};
        DWORD nameLen = 1024;
        DWORD type = 0;
        const LSTATUS st =
            RegEnumValueW(key, i, name, &nameLen, nullptr, &type, nullptr, nullptr);
        if (st == ERROR_NO_MORE_ITEMS) break;
        if (st != ERROR_SUCCESS) break;

        DWORD bytes = 0;
        if (RegQueryValueExW(key, name, nullptr, &type, nullptr, &bytes) != ERROR_SUCCESS) continue;
        std::vector<BYTE> buf(bytes + 8, 0);
        DWORD got = bytes;
        if (RegQueryValueExW(key, name, nullptr, &type, buf.data(), &got) != ERROR_SUCCESS) continue;

        const std::wstring v = ValueText(type, buf.data(), got);
        *out += L"  \"" + std::wstring(name) + L"\"  " + TypeName(type) + L" = " + v + L"\r\n";
    }
    RegCloseKey(key);

    DumpChildren(hive, fullSub, display, out, depth, budget);
}

void AddFound(std::vector<Found>* list, HKEY hive, const wchar_t* hiveName,
              const std::wstring& sub, const std::wstring& note) {
    for (size_t i = 0; i < list->size(); ++i) {
        if ((*list)[i].hive == hive && (*list)[i].sub == sub) return;
    }
    Found f;
    f.hive = hive;
    f.hiveName = hiveName;
    f.sub = sub;
    f.note = note;
    list->push_back(f);
}

/* 枚举 root 下所有子键，名字带关键字的收进来 */
void ScanNamed(HKEY hive, const wchar_t* hiveName, const std::wstring& root,
               std::vector<Found>* list) {
    HKEY key = nullptr;
    if (RegOpenKeyExW(hive, root.c_str(), 0, KEY_READ, &key) != ERROR_SUCCESS) return;
    for (DWORD i = 0;; ++i) {
        wchar_t name[512] = {};
        DWORD len = 512;
        const LSTATUS st = RegEnumKeyExW(key, i, name, &len, nullptr, nullptr, nullptr, nullptr);
        if (st == ERROR_NO_MORE_ITEMS) break;
        if (st != ERROR_SUCCESS) break;
        if (HasKeyword(name)) AddFound(list, hive, hiveName, root + L"\\" + name, L"");
    }
    RegCloseKey(key);
}

/* 卸载表：只看 DisplayName / Publisher / InstallLocation / InstallString */
void ScanUninstall(HKEY hive, const wchar_t* hiveName, const std::wstring& root,
                   std::vector<Found>* list) {
    HKEY key = nullptr;
    if (RegOpenKeyExW(hive, root.c_str(), 0, KEY_READ, &key) != ERROR_SUCCESS) return;
    for (DWORD i = 0;; ++i) {
        wchar_t name[512] = {};
        DWORD len = 512;
        const LSTATUS st = RegEnumKeyExW(key, i, name, &len, nullptr, nullptr, nullptr, nullptr);
        if (st == ERROR_NO_MORE_ITEMS) break;
        if (st != ERROR_SUCCESS) break;

        HKEY sub = nullptr;
        if (RegOpenKeyExW(key, name, 0, KEY_READ, &sub) != ERROR_SUCCESS) continue;
        const std::wstring display = RegString(sub, L"DisplayName");
        const std::wstring publisher = RegString(sub, L"Publisher");
        const std::wstring location = RegString(sub, L"InstallLocation");
        const std::wstring cmd = RegString(sub, L"UninstallString");
        RegCloseKey(sub);

        if (HasKeyword(display) || HasKeyword(publisher) || HasKeyword(location) ||
            HasKeyword(cmd) || HasKeyword(name)) {
            std::wstring note = display;
            if (note.empty()) note = publisher;
            if (note.empty()) note = location;
            AddFound(list, hive, hiveName, root + L"\\" + name, note);
        }
    }
    RegCloseKey(key);
}

bool GetEnv(const wchar_t* name, std::wstring* out) {
    wchar_t buf[MAX_PATH * 2] = {};
    const DWORD n = GetEnvironmentVariableW(name, buf, MAX_PATH * 2);
    if (n == 0 || n >= MAX_PATH * 2) return false;
    *out = buf;
    return true;
}

std::wstring NowText() {
    SYSTEMTIME st;
    GetLocalTime(&st);
    return ui::Format(L"%04d-%02d-%02d %02d:%02d:%02d", st.wYear, st.wMonth, st.wDay, st.wHour,
                      st.wMinute, st.wSecond);
}

/* 名字里有关键字的服务（触摸驱动 / 希沃服务） */
void ScanServices(std::vector<Found>* list) {
    HKEY key = nullptr;
    if (RegOpenKeyExW(HKEY_LOCAL_MACHINE, L"SYSTEM\\CurrentControlSet\\Services", 0, KEY_READ,
                      &key) != ERROR_SUCCESS)
        return;
    for (DWORD i = 0;; ++i) {
        wchar_t name[512] = {};
        DWORD len = 512;
        const LSTATUS st = RegEnumKeyExW(key, i, name, &len, nullptr, nullptr, nullptr, nullptr);
        if (st == ERROR_NO_MORE_ITEMS) break;
        if (st != ERROR_SUCCESS) break;
        if (!HasKeyword(name)) continue;

        /* 服务的 ImagePath 里也可能藏着希沃的目录，顺手看一眼 */
        HKEY sub = nullptr;
        std::wstring image;
        if (RegOpenKeyExW(key, name, 0, KEY_READ, &sub) == ERROR_SUCCESS) {
            image = RegString(sub, L"ImagePath");
            RegCloseKey(sub);
        }
        AddFound(list, HKEY_LOCAL_MACHINE, L"HKEY_LOCAL_MACHINE",
                 std::wstring(L"SYSTEM\\CurrentControlSet\\Services\\") + name,
                 image.empty() ? L"服务" : image);
    }
    RegCloseKey(key);
}

}  // namespace

int DumpForDemo() {
    std::wstring appData;
    if (!GetEnv(L"APPDATA", &appData)) return -1;
    const std::wstring dir = appData + L"\\" + kDumpDir;
    if (!EnsureDir(dir)) return -1;

    std::vector<Found> found;

    /* ① 软件自己的键 */
    ScanNamed(HKEY_CURRENT_USER, L"HKEY_CURRENT_USER", L"Software", &found);
    ScanNamed(HKEY_LOCAL_MACHINE, L"HKEY_LOCAL_MACHINE", L"SOFTWARE", &found);
    ScanNamed(HKEY_LOCAL_MACHINE, L"HKEY_LOCAL_MACHINE", L"SOFTWARE\\WOW6432Node", &found);

    /* ② COM / 文件关联（seewo.pen 这类） */
    ScanNamed(HKEY_CURRENT_USER, L"HKEY_CURRENT_USER", L"Software\\Classes", &found);
    ScanNamed(HKEY_LOCAL_MACHINE, L"HKEY_LOCAL_MACHINE", L"SOFTWARE\\Classes", &found);

    /* ③ App Paths：SeewoPen.exe / EasiNote.exe 装在哪 */
    ScanNamed(HKEY_LOCAL_MACHINE, L"HKEY_LOCAL_MACHINE",
              L"SOFTWARE\\Microsoft\\Windows\\CurrentVersion\\App Paths", &found);
    ScanNamed(HKEY_LOCAL_MACHINE, L"HKEY_LOCAL_MACHINE",
              L"SOFTWARE\\WOW6432Node\\Microsoft\\Windows\\CurrentVersion\\App Paths", &found);
    ScanNamed(HKEY_CURRENT_USER, L"HKEY_CURRENT_USER",
              L"Software\\Microsoft\\Windows\\CurrentVersion\\App Paths", &found);

    /* ④ 卸载表：装没装、装哪儿、版本 */
    ScanUninstall(HKEY_LOCAL_MACHINE, L"HKEY_LOCAL_MACHINE",
                  L"SOFTWARE\\Microsoft\\Windows\\CurrentVersion\\Uninstall", &found);
    ScanUninstall(HKEY_LOCAL_MACHINE, L"HKEY_LOCAL_MACHINE",
                  L"SOFTWARE\\WOW6432Node\\Microsoft\\Windows\\CurrentVersion\\Uninstall", &found);
    ScanUninstall(HKEY_CURRENT_USER, L"HKEY_CURRENT_USER",
                  L"Software\\Microsoft\\Windows\\CurrentVersion\\Uninstall", &found);

    /* ⑤ 服务（触摸驱动 / 希沃自己的服务） */
    ScanServices(&found);

    std::wstring index;
    index += L"JinSuper 智慧悬浮窗 · 演示模式导出\r\n";
    index += L"时间：" + NowText() + L"\r\n";
    index += L"目录：" + dir + L"\r\n";
    index += L"说明：只读注册表，不改任何一处；这些是「希沃 / 视睿（seewo）」相关软件的条目，\r\n";
    index += L"      拿来确认一体机上装了哪些组件、注册在哪儿。\r\n";
    index += L"\r\n";

    if (found.empty()) {
        index += L"没有扫到希沃 / 视睿（seewo）相关的注册表条目。\r\n";
        index += L"可能这台机器没装希沃的软件，也可能是装在别的用户账户下（当前只读本机 + 当前用户）。\r\n";
        WriteUtf8File(dir + L"\\index.txt", Utf8(index));
        return 0;
    }

    index += ui::Format(L"找到 %lu 处：\r\n", static_cast<DWORD>(found.size()));
    int files = 0;
    for (size_t i = 0; i < found.size(); ++i) {
        const Found& f = found[i];
        std::wstring body;
        body += L"# 由 smart_dock.exe --demo 导出（只读注册表）\r\n";
        body += L"# 时间：" + NowText() + L"\r\n";
        body += L"# 键：" + f.hiveName + L"\\" + f.sub + L"\r\n";
        if (!f.note.empty()) body += L"# 说明：" + f.note + L"\r\n";

        size_t budget = 0;
        const std::wstring rootDisplay = f.hiveName + L"\\" + f.sub;
        DumpKey(f.hive, f.sub, rootDisplay, &body, 0, &budget);

        const std::wstring file = FileNameOf(f.hiveName, f.sub);
        if (!WriteUtf8File(dir + L"\\" + file, Utf8(body))) continue;
        ++files;
        index += L"  · " + rootDisplay;
        if (!f.note.empty()) index += L"（" + f.note + L"）";
        index += L" → " + file + L"\r\n";
    }

    index += ui::Format(L"\r\n共导出 %d 个文件。\r\n", files);
    WriteUtf8File(dir + L"\\index.txt", Utf8(index));
    return files;
}

}  // namespace seewo

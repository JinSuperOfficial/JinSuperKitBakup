#include "proxy.h"

#include <winsock2.h>
#include <ws2tcpip.h>
#include <windows.h>
#include <winhttp.h>

#include <atomic>
#include <cstdio>
#include <string>
#include <thread>

namespace proxy {
namespace {

std::atomic<int> g_port{ 0 };
std::atomic<bool> g_started{ false };
SOCKET g_listen = INVALID_SOCKET;

const wchar_t* kHost = L"10.132.14.62";
const int kSrvPort = 2026;
const int kPorts[] = { 20481, 20482, 20483, 20484 };

std::string ResourceHtml() {
    /* 先看 exe 旁边有没有可编辑的 open-system.html：有就用它（改完刷新就生效） */
    {
        wchar_t exe[MAX_PATH * 2] = {};
        if (GetModuleFileNameW(nullptr, exe, MAX_PATH * 2) > 0) {
            std::wstring path = exe;
            const size_t slash = path.find_last_of(L"\\/");
            if (slash != std::wstring::npos) path = path.substr(0, slash + 1) + L"open-system.html";
            HANDLE f = CreateFileW(path.c_str(), GENERIC_READ, FILE_SHARE_READ | FILE_SHARE_WRITE,
                                   nullptr, OPEN_EXISTING, FILE_ATTRIBUTE_NORMAL, nullptr);
            if (f != INVALID_HANDLE_VALUE) {
                LARGE_INTEGER size = {};
                if (GetFileSizeEx(f, &size) && size.QuadPart > 0 && size.QuadPart < 8 * 1024 * 1024) {
                    std::string out(static_cast<size_t>(size.QuadPart), '\0');
                    DWORD got = 0;
                    if (ReadFile(f, &out[0], static_cast<DWORD>(out.size()), &got, nullptr)) {
                        out.resize(got);
                        CloseHandle(f);
                        if (!out.empty()) return out;
                    }
                }
                CloseHandle(f);
            }
        }
    }
    static std::string html;
    if (!html.empty()) return html;
    HRSRC res = FindResourceW(nullptr, MAKEINTRESOURCEW(101), RT_RCDATA);
    if (!res) return html;
    const DWORD size = SizeofResource(nullptr, res);
    HGLOBAL glob = LoadResource(nullptr, res);
    const void* data = glob ? LockResource(glob) : nullptr;
    if (data && size) html.assign(static_cast<const char*>(data), size);
    return html;
}

std::wstring Wide(const std::string& s) {
    if (s.empty()) return std::wstring();
    const int n = MultiByteToWideChar(CP_UTF8, 0, s.c_str(), static_cast<int>(s.size()), nullptr, 0);
    std::wstring out(static_cast<size_t>(n), L'\0');
    MultiByteToWideChar(CP_UTF8, 0, s.c_str(), static_cast<int>(s.size()), &out[0], n);
    return out;
}

void SendAll(SOCKET s, const std::string& data) {
    size_t off = 0;
    while (off < data.size()) {
        const int n = send(s, data.data() + off, static_cast<int>(data.size() - off), 0);
        if (n <= 0) break;
        off += static_cast<size_t>(n);
    }
}

void Respond(SOCKET s, int code, const std::string& type, const std::string& body) {
    char head[512];
    const char* reason = code == 200 ? "OK" : (code == 404 ? "Not Found" : "Bad Gateway");
    const int n = snprintf(head, sizeof(head),
                           "HTTP/1.1 %d %s\r\nContent-Type: %s\r\nContent-Length: %u\r\n"
                           "Access-Control-Allow-Origin: *\r\nConnection: close\r\n\r\n",
                           code, reason, type.c_str(), static_cast<unsigned>(body.size()));
    SendAll(s, std::string(head, n > 0 ? static_cast<size_t>(n) : 0));
    SendAll(s, body);
}

std::string Proxy(const std::string& method, const std::string& path, const std::string& body,
                  const std::string& ctype, int* outCode, std::string* outType) {
    std::string out;
    *outCode = 502;
    *outType = "application/json; charset=utf-8";
    HINTERNET ses = WinHttpOpen(L"JinSuperSmartDockProxy/2.1", WINHTTP_ACCESS_TYPE_NO_PROXY,
                                WINHTTP_NO_PROXY_NAME, WINHTTP_NO_PROXY_BYPASS, 0);
    if (!ses) return "{\"error\":\"proxy open\"}";
    WinHttpSetTimeouts(ses, 2500, 2500, 2500, 3000);
    HINTERNET con = WinHttpConnect(ses, kHost, static_cast<INTERNET_PORT>(kSrvPort), 0);
    if (!con) { WinHttpCloseHandle(ses); return "{\"error\":\"proxy connect\"}"; }

    const std::wstring wmethod = Wide(method), wpath = Wide(path);
    HINTERNET req = WinHttpOpenRequest(con, wmethod.c_str(), wpath.c_str(), nullptr,
                                       WINHTTP_NO_REFERER, WINHTTP_DEFAULT_ACCEPT_TYPES, 0);
    if (req) {
        std::wstring headers;
        if (!ctype.empty()) headers = L"Content-Type: " + Wide(ctype) + L"\r\n";
        const BOOL sent = WinHttpSendRequest(
            req, headers.empty() ? WINHTTP_NO_ADDITIONAL_HEADERS : headers.c_str(),
            headers.empty() ? 0 : static_cast<DWORD>(-1L),
            body.empty() ? WINHTTP_NO_REQUEST_DATA : const_cast<char*>(body.data()),
            static_cast<DWORD>(body.size()), static_cast<DWORD>(body.size()), 0);
        if (sent && WinHttpReceiveResponse(req, nullptr)) {
            DWORD code = 0, n = sizeof(code);
            WinHttpQueryHeaders(req, WINHTTP_QUERY_STATUS_CODE | WINHTTP_QUERY_FLAG_NUMBER,
                                WINHTTP_HEADER_NAME_BY_INDEX, &code, &n, WINHTTP_NO_HEADER_INDEX);
            *outCode = static_cast<int>(code);
            wchar_t type[128] = {};
            DWORD tlen = sizeof(type);
            if (WinHttpQueryHeaders(req, WINHTTP_QUERY_CONTENT_TYPE, WINHTTP_HEADER_NAME_BY_INDEX,
                                    type, &tlen, WINHTTP_NO_HEADER_INDEX)) {
                char mb[256] = {};
                WideCharToMultiByte(CP_UTF8, 0, type, -1, mb, sizeof(mb), nullptr, nullptr);
                if (mb[0]) *outType = mb;
            }
            for (;;) {
                DWORD got = 0;
                char buf[8192];
                if (!WinHttpReadData(req, buf, sizeof(buf), &got) || got == 0) break;
                out.append(buf, got);
                if (out.size() > 4 * 1024 * 1024) break;
            }
        }
        WinHttpCloseHandle(req);
    }
    WinHttpCloseHandle(con);
    WinHttpCloseHandle(ses);
    return out;
}

void HandleClient(SOCKET s) {
    std::string req;
    char buf[4096];
    size_t headEnd = std::string::npos;
    for (;;) {
        const int n = recv(s, buf, sizeof(buf), 0);
        if (n <= 0) break;
        req.append(buf, static_cast<size_t>(n));
        headEnd = req.find("\r\n\r\n");
        if (headEnd != std::string::npos || req.size() > 1024 * 1024) break;
    }
    if (headEnd == std::string::npos) { closesocket(s); return; }

    const std::string head = req.substr(0, headEnd);
    const size_t eol = head.find("\r\n");
    const std::string first = head.substr(0, eol == std::string::npos ? head.size() : eol);
    std::string method, path;
    {
        size_t a = first.find(' ');
        size_t b = first.find(' ', a + 1);
        if (a == std::string::npos || b == std::string::npos) { closesocket(s); return; }
        method = first.substr(0, a);
        path = first.substr(a + 1, b - a - 1);
    }

    size_t contentLen = 0;
    std::string ctype;
    {
        std::string lower = head;
        for (char& c : lower) c = static_cast<char>(tolower(static_cast<unsigned char>(c)));
        const size_t cl = lower.find("content-length:");
        if (cl != std::string::npos) contentLen = static_cast<size_t>(atoi(head.c_str() + cl + 15));
        const size_t ct = lower.find("content-type:");
        if (ct != std::string::npos) {
            const size_t e = head.find("\r\n", ct);
            ctype = head.substr(ct + 13, e == std::string::npos ? std::string::npos : e - ct - 13);
            while (!ctype.empty() && (ctype[0] == ' ')) ctype.erase(0, 1);
        }
    }
    std::string body = req.substr(headEnd + 4);
    while (body.size() < contentLen) {
        const int n = recv(s, buf, sizeof(buf), 0);
        if (n <= 0) break;
        body.append(buf, static_cast<size_t>(n));
    }
    if (body.size() > contentLen) body.resize(contentLen);

    if (path.rfind("/api/", 0) == 0) {
        int code = 502;
        std::string type;
        const std::string out = Proxy(method, path, body, ctype, &code, &type);
        Respond(s, code, type, out);
    } else if (path == "/" || path == "/index.html") {
        Respond(s, 200, "text/html; charset=utf-8", ResourceHtml());
    } else {
        Respond(s, 204, "text/plain", "");
    }
    closesocket(s);
}

void AcceptLoop() {
    for (;;) {
        SOCKET c = accept(g_listen, nullptr, nullptr);
        if (c == INVALID_SOCKET) break;
        std::thread([c] { HandleClient(c); }).detach();
    }
}

}  // namespace

bool Start() {
    if (g_port > 0) return true;
    if (g_started.exchange(true)) {
        for (int i = 0; i < 50 && g_port == 0; ++i) Sleep(20);
        return g_port > 0;
    }
    WSADATA wsa = {};
    if (WSAStartup(MAKEWORD(2, 2), &wsa) != 0) return false;
    for (int p : kPorts) {
        SOCKET s = socket(AF_INET, SOCK_STREAM, IPPROTO_TCP);
        if (s == INVALID_SOCKET) continue;
        sockaddr_in addr = {};
        addr.sin_family = AF_INET;
        addr.sin_port = htons(static_cast<u_short>(p));
        addr.sin_addr.s_addr = inet_addr("127.0.0.1");
        if (bind(s, reinterpret_cast<sockaddr*>(&addr), sizeof(addr)) == 0 &&
            listen(s, 16) == 0) {
            g_listen = s;
            g_port = p;
            std::thread(AcceptLoop).detach();
            return true;
        }
        closesocket(s);
    }
    return false;
}

int Port() { return g_port; }

}  // namespace proxy

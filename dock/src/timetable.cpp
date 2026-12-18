#include "timetable.h"

#include <windows.h>

#include <vector>

#include "data_gen.h"
#include "ui.h"

namespace tt {
namespace {

const wchar_t* kKey = L"Software\\JinSuper\\SmartDock";
const wchar_t* kValue = L"Timetable";

std::vector<Period> g_periods;
int  g_bell[2] = { 740, 1045 };
bool g_custom = false;

std::wstring Trim(const std::wstring& s) {
    size_t a = 0, b = s.size();
    /* 只去行尾的 CR —— 行里的空字段是“末尾连续 tab”，不能被吃掉，
       否则“托管/四”“晚间”这种 5 个老师都为空的节会少一列，整行被丢掉。 */
    while (a < b && s[a] == L'\r') ++a;
    while (b > a && s[b - 1] == L'\r') --b;
    return s.substr(a, b - a);
}

void Split(const std::wstring& line, std::vector<std::wstring>* out) {
    out->clear();
    size_t p = 0;
    for (;;) {
        const size_t q = line.find(L'\t', p);
        if (q == std::wstring::npos) {
            out->push_back(line.substr(p));
            break;
        }
        out->push_back(line.substr(p, q - p));
        p = q + 1;
    }
}

void BuildDefaults() {
    g_periods.clear();
    for (int i = 0; i < data::kPeriodCount; ++i) {
        const data::Period& p = data::kPeriods[i];
        Period q;
        q.label = p.label ? p.label : L"";
        q.kind = p.kind;
        q.start = p.start;
        q.end = p.end;
        for (int d = 0; d < 5; ++d) {
            q.subject[d] = p.subject[d] ? p.subject[d] : L"";
            q.teacher[d] = p.teacher[d] ? p.teacher[d] : L"";
        }
        g_periods.push_back(q);
    }
    g_bell[0] = 740;
    g_bell[1] = 1045;
}

/* 文本格式（\n 分行，\t 分列）：
     B  740  1045
     P  kind start end label sub0..sub4 teach0..teach4
*/
bool Parse(const std::wstring& text, std::vector<Period>* out, int* b0, int* b1) {
    std::vector<std::wstring> lines;
    size_t p = 0;
    while (p <= text.size()) {
        const size_t q = text.find(L'\n', p);
        lines.push_back(Trim(text.substr(p, q == std::wstring::npos ? std::wstring::npos
                                                                   : q - p)));
        if (q == std::wstring::npos) break;
        p = q + 1;
    }

    std::vector<Period> list;
    int bell0 = 740, bell1 = 1045;
    bool gotB = false, gotP = false;
    std::vector<std::wstring> f;
    for (const std::wstring& line : lines) {
        if (line.empty()) continue;
        Split(line, &f);
        if (!f.empty() && f[0] == L"B" && f.size() >= 3) {
            bell0 = _wtoi(f[1].c_str());
            bell1 = _wtoi(f[2].c_str());
            if (bell0 < 0 || bell0 > 1439) bell0 = 740;
            if (bell1 < 0 || bell1 > 1439) bell1 = 1045;
            gotB = true;
            continue;
        }
        if (!f.empty() && f[0] == L"P" && f.size() >= 15) {
            Period q;
            q.kind = _wtoi(f[1].c_str());
            q.start = _wtoi(f[2].c_str());
            q.end = _wtoi(f[3].c_str());
            q.label = f[4];
            if (q.kind < 0 || q.kind > 2) q.kind = 0;
            if (q.start < 0) q.start = 0;
            if (q.start > 1439) q.start = 1439;
            if (q.end <= q.start) q.end = q.start + 45;
            if (q.end > 1440) q.end = 1440;
            for (int d = 0; d < 5; ++d) q.subject[d] = f[5 + d];
            for (int d = 0; d < 5; ++d) q.teacher[d] = f[10 + d];
            list.push_back(q);
            gotP = true;
            continue;
        }
    }
    if (!gotP || list.size() < 2) return false;
    *out = list;
    *b0 = bell0;
    *b1 = bell1;
    (void)gotB;
    return true;
}

}  // namespace

void Load() {
    std::wstring text;
    std::vector<Period> list;
    int b0 = 740, b1 = 1045;
    if (ui::RegistryReadStr(kKey, kValue, &text) && Parse(text, &list, &b0, &b1)) {
        g_periods = list;
        g_bell[0] = b0;
        g_bell[1] = b1;
        g_custom = true;
        return;
    }
    BuildDefaults();
    g_custom = false;
}

int Count() { return static_cast<int>(g_periods.size()); }

const Period& At(int i) { return g_periods[static_cast<size_t>(i)]; }

std::wstring Serialize() {
    std::wstring out = ui::Format(L"B\t%d\t%d", g_bell[0], g_bell[1]);
    for (const Period& p : g_periods) {
        out += L"\nP";
        out += ui::Format(L"\t%d\t%d\t%d\t", p.kind, p.start, p.end);
        out += p.label;
        for (int d = 0; d < 5; ++d) { out += L"\t"; out += p.subject[d]; }
        for (int d = 0; d < 5; ++d) { out += L"\t"; out += p.teacher[d]; }
    }
    return out;
}

bool Apply(const std::wstring& text) {
    std::vector<Period> list;
    int b0 = 740, b1 = 1045;
    if (!Parse(text, &list, &b0, &b1)) return false;
    g_periods = list;
    g_bell[0] = b0;
    g_bell[1] = b1;
    g_custom = true;
    ui::RegistryWriteStr(kKey, kValue, text);
    return true;
}

void ResetDefaults() {
    BuildDefaults();
    g_custom = false;
    ui::RegistryDeleteValue(kKey, kValue);
}

bool IsCustom() { return g_custom; }

int Bell(int i) { return g_bell[i == 0 ? 0 : 1]; }

void SetBells(int b0, int b1) {
    g_bell[0] = b0;
    g_bell[1] = b1;
    ui::RegistryWriteStr(kKey, kValue, Serialize());
}

}  // namespace tt

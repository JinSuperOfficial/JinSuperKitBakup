/* 生成物：由 dock/gen-data.mjs 从 classtable.html 的 NORMAL.rows 与 roster.json 生成，别手改 */
#pragma once

namespace data {

struct Period {
    const wchar_t* label;      /* 早自修 / 一 / 二 ... / 晚自习三 */
    int            kind;       /* 0 = 上课, 1 = 休息, 2 = 整行活动 */
    int            start;      /* 距 0 点的分钟数 */
    int            end;
    const wchar_t* subject[5]; /* 周一 ... 周五 */
    const wchar_t* teacher[5];
};

static const Period kPeriods[] = {
    { L"\u65E9\u81EA\u4FEE", 0, 450, 475,
      { L"\u6570\u5B66", L"\u793E\u4F1A", L"\u8BED\u6587", L"\u79D1\u5B66", L"\u82F1\u8BED" },
      { L"\u5F20\u65B0\u65B0", L"\u6797\u6668\u9732", L"\u6C60\u6625\u9633", L"\u91D1\u73CD\u5BBD", L"\u65BD\u84D3\u857E" } },
    { L"\u4E00", 0, 480, 525,
      { L"\u6570\u5B66", L"\u793E\u4F1A", L"\u8BED\u6587", L"\u79D1\u5B66", L"\u82F1\u8BED" },
      { L"\u5F20\u65B0\u65B0", L"\u6797\u6668\u9732", L"\u6C60\u6625\u9633", L"\u91D1\u73CD\u5BBD", L"\u65BD\u84D3\u857E" } },
    { L"\u4E8C", 0, 550, 595,
      { L"\u79D1\u5B66", L"\u8BED\u6587", L"\u6570\u5B66", L"\u79D1\u5B66", L"\u8BED\u6587" },
      { L"\u91D1\u73CD\u5BBD", L"\u6C60\u6625\u9633", L"\u5F20\u65B0\u65B0", L"\u91D1\u73CD\u5BBD", L"\u6C60\u6625\u9633" } },
    { L"\u4E09", 0, 605, 650,
      { L"\u82F1\u8BED", L"\u82F1\u8BED", L"\u793E\u4F1A", L"\u6570\u5B66", L"\u793E\u4F1A" },
      { L"\u65BD\u84D3\u857E", L"\u65BD\u84D3\u857E", L"\u6797\u6668\u9732", L"\u5F20\u65B0\u65B0", L"\u6797\u6668\u9732" } },
    { L"\u56DB", 0, 670, 705,
      { L"\u7F8E\u672F", L"\u79D1\u5B66", L"\u4F53\u80B2", L"\u4FE1\u606F\u6280\u672F", L"\u97F3\u4E50" },
      { L"\u9648\u5411\u4E1C", L"\u91D1\u73CD\u5BBD", L"\u9648\u96F7\u8FC5", L"\u5468\u51E1", L"\u59DC\u7D20\u68C9" } },
    { L"\u5348\u95F4", 1, 705, 760,
      { L"", L"", L"", L"", L"" },
      { L"", L"", L"", L"", L"" } },
    { L"\u5348\u81EA\u4FEE", 0, 760, 800,
      { L"\u793E\u4F1A", L"\u82F1\u8BED", L"\u79D1\u5B66", L"\u8BED\u6587", L"\u6570\u5B66" },
      { L"\u6797\u6668\u9732", L"\u65BD\u84D3\u857E", L"\u91D1\u73CD\u5BBD", L"\u6C60\u6625\u9633", L"\u5F20\u65B0\u65B0" } },
    { L"\u4E94/\u4E00", 0, 810, 855,
      { L"\u793E\u4F1A", L"\u4F53\u80B2", L"\u79D1\u5B66", L"\u8BED\u6587", L"\u6570\u5B66" },
      { L"\u6797\u6668\u9732", L"\u9648\u96F7\u8FC5", L"\u91D1\u73CD\u5BBD", L"\u6C60\u6625\u9633", L"\u5F20\u65B0\u65B0" } },
    { L"\u516D/\u4E8C", 0, 865, 915,
      { L"\u8BED\u6587", L"\u6570\u5B66", L"\u82F1\u8BED", L"\u793E\u4F1A", L"\u79D1\u5B66" },
      { L"\u6C60\u6625\u9633", L"\u5F20\u65B0\u65B0", L"\u65BD\u84D3\u857E", L"\u6797\u6668\u9732", L"\u91D1\u73CD\u5BBD" } },
    { L"\u4E03/\u4E09", 0, 925, 970,
      { L"\u4F53\u80B2", L"\u73ED\u4F1A", L"\u793E\u56E2", L"\u82F1\u8BED", L"\u79D1\u5B66" },
      { L"\u9648\u96F7\u8FC5", L"\u5F20\u65B0\u65B0", L"", L"\u65BD\u84D3\u857E", L"\u91D1\u73CD\u5BBD" } },
    { L"\u6258\u7BA1/\u56DB", 0, 980, 1020,
      { L"\u8BED\u6587", L"\u6570\u5B66", L"\u82F1\u8BED", L"\u793E\u4F1A", L"" },
      { L"\u6C60\u6625\u9633", L"\u5F20\u65B0\u65B0", L"\u65BD\u84D3\u857E", L"\u6797\u6668\u9732", L"" } },
    { L"\u665A\u95F4", 1, 1020, 1065,
      { L"", L"", L"", L"", L"" },
      { L"", L"", L"", L"", L"" } },
    { L"\u665A\u8BFB", 2, 1065, 1080,
      { L"\u82F1\u8BED\u665A\u95F4\u6717\u8BFB\u6D3B\u52A8", L"\u82F1\u8BED\u665A\u95F4\u6717\u8BFB\u6D3B\u52A8", L"\u82F1\u8BED\u665A\u95F4\u6717\u8BFB\u6D3B\u52A8", L"\u82F1\u8BED\u665A\u95F4\u6717\u8BFB\u6D3B\u52A8", L"\u82F1\u8BED\u665A\u95F4\u6717\u8BFB\u6D3B\u52A8" },
      { L"\u738B\u6709\u94EE", L"\u738B\u6709\u94EE", L"\u738B\u6709\u94EE", L"\u738B\u6709\u94EE", L"\u738B\u6709\u94EE" } },
    { L"\u665A\u81EA\u4E60\u4E00", 0, 1080, 1125,
      { L"\u82F1\u8BED", L"\u793E\u4F1A", L"\u8BED\u6587", L"\u79D1\u5B66", L"\u6570\u5B66" },
      { L"\u65BD\u84D3\u857E", L"\u6797\u6668\u9732", L"\u6C60\u6625\u9633", L"\u91D1\u73CD\u5BBD", L"\u5F20\u65B0\u65B0" } },
    { L"\u665A\u81EA\u4E60\u4E8C", 0, 1135, 1180,
      { L"\u82F1\u8BED", L"\u793E\u4F1A", L"\u8BED\u6587", L"\u79D1\u5B66", L"\u6570\u5B66" },
      { L"\u65BD\u84D3\u857E", L"\u6797\u6668\u9732", L"\u6C60\u6625\u9633", L"\u91D1\u73CD\u5BBD", L"\u5F20\u65B0\u65B0" } },
    { L"\u665A\u81EA\u4E60\u4E09", 0, 1190, 1235,
      { L"\u82F1\u8BED", L"\u793E\u4F1A", L"\u8BED\u6587", L"\u79D1\u5B66", L"\u6570\u5B66" },
      { L"\u65BD\u84D3\u857E", L"\u6797\u6668\u9732", L"\u6C60\u6625\u9633", L"\u91D1\u73CD\u5BBD", L"\u5F20\u65B0\u65B0" } },
};
static const int kPeriodCount = 16;

static const wchar_t* const kNames[] = {
    L"\u8521\u4EE5\u7267", L"\u66F9\u9AD8\u7855", L"\u66FE\u5927\u6829", L"\u66FE\u6155\u598D", L"\u66FE\u4E9A\u6960", L"\u9648\u6D69\u94ED",
    L"\u9648\u542F\u68EE", L"\u9648\u82E5\u598D", L"\u9648\u601D\u96EF", L"\u9648\u6893\u797A", L"\u9648\u6893\u6021", L"\u8463\u6B23\u579B",
    L"\u675C\u8BD7\u742A", L"\u90ED\u6021\u8FB0", L"\u4F55\u676D\u81FB", L"\u9EC4\u5B8F\u535A", L"\u9EC4\u656C\u777F", L"\u9EC4\u4E0A",
    L"\u848B\u5B97\u9038", L"\u91D1\u65ED", L"\u741A\u5B87\u54F2", L"\u67EF\u548C\u76DB", L"\u67EF\u82CF\u676D", L"\u67EF\u6B23\u8FB0",
    L"\u674E\u5E86\u548C", L"\u674E\u73A5\u6B23", L"\u6797\u8FB0\u94C4", L"\u502A\u8212\u4E88", L"\u6F58\u96C5\u742A", L"\u94B1\u4F73\u4F73",
    L"\u90B1\u5B89\u70C1", L"\u65BD\u514B\u51E1", L"\u5B8B\u9A81\u7545", L"\u82CF\u7C73\u590F", L"\u82CF\u6960", L"\u738B\u94A7\u53EF",
    L"\u738B\u4FCA\u68CB", L"\u738B\u6709\u94EE", L"\u9879\u82F1\u59EC", L"\u8BB8\u73C2", L"\u6768\u6893\u9732", L"\u53F6\u7EF4\u8C6A",
    L"\u5E94\u53F6\u5B50", L"\u5F20\u7EF4\u67AB", L"\u8D75\u4E00\u8BFA", L"\u90D1\u5143\u535A", L"\u5468\u94ED\u8F69", L"\u5468\u80DC\u535A",
    L"\u5468\u65AF\u8BED", L"\u5468\u4F0A\u66C8", L"\u6731\u660A\u8FB0",
};
static const int kNameCount = 51;

static const wchar_t kClassName[] = L"\u516B\u5E74(11)\u73ED";

} // namespace data

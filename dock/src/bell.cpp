#include "bell.h"

#include <windows.h>
#include <mmsystem.h>

#include <cmath>
#include <vector>

namespace bell {
namespace {

std::vector<BYTE> g_wav;

void Put32(std::vector<BYTE>& v, DWORD x) {
    v.push_back(static_cast<BYTE>(x));
    v.push_back(static_cast<BYTE>(x >> 8));
    v.push_back(static_cast<BYTE>(x >> 16));
    v.push_back(static_cast<BYTE>(x >> 24));
}
void Put16(std::vector<BYTE>& v, WORD x) {
    v.push_back(static_cast<BYTE>(x));
    v.push_back(static_cast<BYTE>(x >> 8));
}

/* 两个短音：660 Hz 130ms + 880 Hz 210ms，各带淡入淡出，避免「咔」声 */
void Build() {
    const int rate = 22050;
    std::vector<short> pcm;
    struct Tone { double hz; int ms; };
    const Tone tones[2] = { { 660.0, 130 }, { 880.0, 210 } };
    for (const Tone& t : tones) {
        const int n = rate * t.ms / 1000;
        for (int i = 0; i < n; ++i) {
            const double x = static_cast<double>(i) / n;
            double env = (x < 0.08) ? x / 0.08 : (x > 0.7 ? (1.0 - x) / 0.3 : 1.0);
            if (env < 0) env = 0;
            const double v = sin(2.0 * 3.14159265358979 * t.hz * i / rate) * env * 0.42;
            pcm.push_back(static_cast<short>(v * 32767));
        }
        const int gap = rate * 45 / 1000;
        for (int i = 0; i < gap; ++i) pcm.push_back(0);
    }

    g_wav.clear();
    const DWORD dataBytes = static_cast<DWORD>(pcm.size() * 2);
    g_wav.reserve(44 + dataBytes);
    const char riff[] = "RIFF";
    g_wav.insert(g_wav.end(), riff, riff + 4);
    Put32(g_wav, 36 + dataBytes);
    const char wave[] = "WAVEfmt ";
    g_wav.insert(g_wav.end(), wave, wave + 8);
    Put32(g_wav, 16);
    Put16(g_wav, 1);                       /* PCM */
    Put16(g_wav, 1);                       /* 单声道 */
    Put32(g_wav, rate);
    Put32(g_wav, rate * 2);
    Put16(g_wav, 2);
    Put16(g_wav, 16);
    const char dat[] = "data";
    g_wav.insert(g_wav.end(), dat, dat + 4);
    Put32(g_wav, dataBytes);
    const BYTE* p = reinterpret_cast<const BYTE*>(pcm.data());
    g_wav.insert(g_wav.end(), p, p + dataBytes);
}

}  // namespace

void Ring() {
    if (g_wav.empty()) Build();
    /* SND_MEMORY + ASYNC：缓冲要一直活着，所以放静态 vector */
    PlaySoundW(reinterpret_cast<LPCWSTR>(g_wav.data()), nullptr,
               SND_MEMORY | SND_ASYNC | SND_NODEFAULT);
}

}  // namespace bell

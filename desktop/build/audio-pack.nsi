; ===========================================================================
;  desktop/build/audio-pack.nsi —— 「811 英语听力音频包」安装程序
;  ---------------------------------------------------------------------------
;  为什么单独做一个包：
;    整站 47MB 里有 36MB 是 mp3（听力音频），而网盘免费版单文件只有 100MB；
;    主安装包去掉音频后 ~90MB 才放得下，音频用这个扩展包单独发。
;    以后课内音频更新，重装这个包就行，不用重下整个客户端。
;
;  装到哪：找到「811 套装」的安装目录（Uninstall 注册表里的 InstallLocation，
;          再兜底 %LOCALAPPDATA%\Programs\JinSuper），把 mp3 放进
;          <安装目录>\resources\site\class\data\english\
;          —— 离线副本就是 resources\site，放进去离线也能听。
;
;  编译：用 electron-builder 自带的 makensis（见 desktop/README.md），
;        产物 ..\release\JinSuper-811-AudioPack-<版本>.exe
;        本文件必须是 UTF-8 **带 BOM**（NSIS 3 靠 BOM 认中文界面）。
; ===========================================================================
Unicode true
!include "MUI2.nsh"

!define APP_NAME "811 英语听力音频包"
!define APP_VER "1.0.0"
!define MAIN_EXE "JinSuper.exe"
!define UNINST_KEY "Software\Microsoft\Windows\CurrentVersion\Uninstall\JinSuperAudioPack"

Name "${APP_NAME} ${APP_VER}"
OutFile "..\release\JinSuper-811-AudioPack-${APP_VER}.exe"
RequestExecutionLevel user
SetCompressor /SOLID lzma
InstallDir "$LOCALAPPDATA\Programs\JinSuper"
InstallDirRegKey HKCU "${UNINST_KEY}" "InstallLocation"
ShowInstDetails show
ShowUninstDetails show

!define MUI_ABORTWARNING
!insertmacro MUI_PAGE_WELCOME
!insertmacro MUI_PAGE_DIRECTORY
!insertmacro MUI_PAGE_INSTFILES
!insertmacro MUI_PAGE_FINISH
!insertmacro MUI_UNPAGE_CONFIRM
!insertmacro MUI_UNPAGE_INSTFILES
!insertmacro MUI_LANGUAGE "SimpChinese"

Function .onInit
  ; 先按「哪个程序装了 JinSuper.exe」去卸装表里找一遍安装目录
  StrCpy $R1 0
  loop:
    EnumRegKey $R2 HKCU "Software\Microsoft\Windows\CurrentVersion\Uninstall" $R1
    StrCmp $R2 "" done
    ReadRegStr $R3 HKCU "Software\Microsoft\Windows\CurrentVersion\Uninstall\$R2" "InstallLocation"
    StrCmp $R3 "" next
    IfFileExists "$R3\${MAIN_EXE}" found
  next:
    IntOp $R1 $R1 + 1
    Goto loop
  found:
    StrCpy $INSTDIR "$R3"
  done:
  ; 找不到也不在这里 Abort —— 让「选择安装位置」那一页给用户改，
  ; 真正的校验在安装 Section 里（$INSTDIR\JinSuper.exe 不在就不拷）。
FunctionEnd

Section "英语听力音频" SEC_AUDIO
  IfFileExists "$INSTDIR\${MAIN_EXE}" +3
    MessageBox MB_OK|MB_ICONSTOP "这个目录里没有 811 套装（找不到 ${MAIN_EXE}）。$\r$\n请先装「811 套装」，再装这个音频包。"
    Abort

  SetOutPath "$INSTDIR\resources\site\class\data\english"
  File /r "..\..\jinsuper.rth1.xyz\class\data\english\*.*"

  WriteUninstaller "$INSTDIR\Uninstall-audio.exe"
  WriteRegStr HKCU "${UNINST_KEY}" "DisplayName" "${APP_NAME}"
  WriteRegStr HKCU "${UNINST_KEY}" "DisplayVersion" "${APP_VER}"
  WriteRegStr HKCU "${UNINST_KEY}" "InstallLocation" "$INSTDIR"
  WriteRegStr HKCU "${UNINST_KEY}" "UninstallString" '"$INSTDIR\Uninstall-audio.exe"'
  WriteRegDWORD HKCU "${UNINST_KEY}" "NoModify" 1
  WriteRegDWORD HKCU "${UNINST_KEY}" "NoRepair" 1
SectionEnd

Section "Uninstall"
  RMDir /r "$INSTDIR\resources\site\class\data\english"
  Delete "$INSTDIR\Uninstall-audio.exe"
  DeleteRegKey HKCU "${UNINST_KEY}"
SectionEnd

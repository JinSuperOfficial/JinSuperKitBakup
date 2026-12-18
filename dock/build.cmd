@echo off
rem ===========================================================================
rem  dock/build.cmd -- build smart_dock.exe / random_pick.exe on Windows
rem  ---------------------------------------------------------------------------
rem  MinGW-w64 g++ (x86_64), fully static:
rem      -static -static-libgcc -static-libstdc++
rem  so the exe depends on nothing but Windows itself ("no runtime required").
rem
rem  Why this script copies sources into %TEMP% first:
rem      the repo usually lives in WSL, and g++ on Windows cannot open a
rem      \\wsl.localhost\... path ("Invalid argument"). So: copy -> build -> copy back.
rem
rem  Usage:  build.cmd            (both exes into dock\out\)
rem          build.cmd clean      (delete dock\out\ first)
rem  Needs:  MinGW-w64 g++ + windres on PATH, and Node (to regenerate the data header).
rem  Keep this file pure ASCII -- cmd.exe re-reads batch files by byte offset.
rem ===========================================================================
setlocal enableextensions
set HERE=%~dp0
set OUT=%HERE%out
set TMPB=%TEMP%\jinsuper-dock-build
set GXX=g++
set WINDRES=windres

if /I "%~1"=="clean" if exist "%OUT%" rd /s /q "%OUT%"
if not exist "%OUT%" mkdir "%OUT%"

where %GXX% >nul 2>nul
if errorlevel 1 (
  echo [x] MinGW-w64 g++ not found on PATH.
  echo     Install it ^(e.g. C:\Program Files\mingw64\bin^) and add that folder to PATH.
  exit /b 1
)
where %WINDRES% >nul 2>nul
if errorlevel 1 (
  echo [x] windres not found on PATH ^(it ships with MinGW-w64^).
  exit /b 1
)

echo [1/4] regenerate src\data_gen.h from the site data ...
where node >nul 2>nul
if errorlevel 1 (
  echo     [!] node not found -- reusing the existing src\data_gen.h
) else (
  node "%HERE%gen-data.mjs"
  if errorlevel 1 exit /b 1
)

echo [2/4] stage sources in %TMPB% ...
if exist "%TMPB%" rd /s /q "%TMPB%"
mkdir "%TMPB%"
xcopy /E /I /Y /Q "%HERE%src" "%TMPB%\src" >nul
xcopy /E /I /Y /Q "%HERE%icon" "%TMPB%\icon" >nul
copy /Y "%HERE%web\open-system.html" "%TMPB%\open-system.html" >nul
copy /Y "%HERE%smart_dock.rc" "%TMPB%\" >nul
copy /Y "%HERE%random_pick.rc" "%TMPB%\" >nul
pushd "%TMPB%"

echo [3/4] compile ...
%WINDRES% smart_dock.rc -o res_dock.o
if errorlevel 1 goto :failed
%WINDRES% random_pick.rc -o res_pick.o
if errorlevel 1 goto :failed

%GXX% -std=c++17 -DUNICODE -D_UNICODE -municode -mwindows -O2 -s ^
  -static -static-libgcc -static-libstdc++ ^
  -o smart_dock.exe src\smart_dock.cpp src\ui.cpp src\annotation.cpp src\queue.cpp src\bell.cpp src\pen.cpp src\seewo.cpp src\editor.cpp src\timetable.cpp src\proxy.cpp res_dock.o ^
  -lgdi32 -luser32 -lshell32 -ladvapi32 -lwinhttp -lwinmm -lws2_32 -lcomdlg32
if errorlevel 1 goto :failed

%GXX% -std=c++17 -DUNICODE -D_UNICODE -municode -mwindows -O2 -s ^
  -static -static-libgcc -static-libstdc++ ^
  -o random_pick.exe src\random_pick.cpp src\ui.cpp res_pick.o ^
  -lgdi32 -luser32 -lshell32 -ladvapi32 -lbcrypt
if errorlevel 1 goto :failed

echo [4/4] copy back ...
copy /Y smart_dock.exe "%OUT%\smart_dock.exe" >nul
copy /Y random_pick.exe "%OUT%\random_pick.exe" >nul
popd
echo.
echo OK  %OUT%\smart_dock.exe
echo     %OUT%\random_pick.exe
echo     (release name: rename random_pick.exe to the Chinese name when publishing -- see dock\README.md)
exit /b 0

:failed
popd
echo [x] build failed
exit /b 1

; HARMONIA · 和律 Windows x64 安装程序（NSIS 3 / Unicode）
; 由 scripts/package-win.mjs 调用：makensis /DAPP_DIR=... /DOUT_FILE=... /DAPP_VERSION=... installer.nsi
Unicode true
ManifestDPIAware true
RequestExecutionLevel user
SetCompressor /SOLID lzma

!include "MUI2.nsh"
!include "FileFunc.nsh"
!include "LogicLib.nsh"

!ifndef APP_VERSION
  !define APP_VERSION "2.2.1"
!endif
!ifndef APP_VERSION4
  !define APP_VERSION4 "2.2.1.0"
!endif
!ifndef APP_DIR
  !error "APP_DIR is required"
!endif
!ifndef OUT_FILE
  !error "OUT_FILE is required"
!endif
!ifndef ICON_FILE
  !define ICON_FILE "assets/brand/Harmonia.ico"
!endif

!define APP_NAME "HARMONIA · 和律"
!define APP_EXE "Harmonia.exe"
!define APP_PUBLISHER "HARMONIA"
!define APP_KEY "Software\HARMONIA"
!define APP_UNINSTALL_KEY "Software\Microsoft\Windows\CurrentVersion\Uninstall\HARMONIA"
!define PROGID_TEAMO "HARMONIA.Project.teamo"
!define PROGID_MUSELINE "HARMONIA.Project.museline"

Name "${APP_NAME}"
OutFile "${OUT_FILE}"
InstallDir "$LOCALAPPDATA\Programs\HARMONIA"
InstallDirRegKey HKCU "${APP_KEY}" "InstallDir"
BrandingText "${APP_NAME} ${APP_VERSION} · x64"
ShowInstDetails show
ShowUninstDetails show

!define MUI_ICON "${ICON_FILE}"
!define MUI_UNICON "${ICON_FILE}"
!define MUI_ABORTWARNING
!define MUI_WELCOMEPAGE_TITLE "安装 HARMONIA · 和律 ${APP_VERSION}"
!define MUI_WELCOMEPAGE_TEXT "HARMONIA 是本地优先的作曲、编曲、采样与混音工作站。$\r$\n$\r$\n安装到当前用户目录，不需要管理员权限。新工程使用 .teamo，旧 .museline 工程可继续打开并原位保存。$\r$\n$\r$\n卸载不会删除你的工程、声库、采样与设置。"
!define MUI_FINISHPAGE_RUN "$INSTDIR\${APP_EXE}"
!define MUI_FINISHPAGE_RUN_TEXT "启动 HARMONIA"
!define MUI_FINISHPAGE_TITLE "HARMONIA · 和律 已安装"
!define MUI_FINISHPAGE_TEXT "安装完成。你的工程默认保存在「文档」文件夹，新工程后缀为 .teamo。$\r$\n$\r$\n详细说明见安装目录中的 WINDOWS-README.md。"

!insertmacro MUI_PAGE_WELCOME
!insertmacro MUI_PAGE_COMPONENTS
!insertmacro MUI_PAGE_DIRECTORY
!insertmacro MUI_PAGE_INSTFILES
!insertmacro MUI_PAGE_FINISH

!insertmacro MUI_UNPAGE_CONFIRM
!insertmacro MUI_UNPAGE_INSTFILES

!insertmacro MUI_LANGUAGE "SimpChinese"
!insertmacro MUI_LANGUAGE "English"

; 安装程序自身版本信息
VIProductVersion "${APP_VERSION4}"
VIAddVersionKey /LANG=2052 "ProductName" "${APP_NAME}"
VIAddVersionKey /LANG=2052 "FileDescription" "HARMONIA · 和律 安装程序"
VIAddVersionKey /LANG=2052 "CompanyName" "${APP_PUBLISHER}"
VIAddVersionKey /LANG=2052 "FileVersion" "${APP_VERSION}"
VIAddVersionKey /LANG=2052 "ProductVersion" "${APP_VERSION}"
VIAddVersionKey /LANG=2052 "LegalCopyright" "© 2026 HARMONIA"

LangString DESC_Main ${LANG_SIMPCHINESE} "HARMONIA 主程序、内置音色库与运行所需文件。"
LangString DESC_Main ${LANG_ENGLISH} "HARMONIA application, bundled soundfont and runtime files."
LangString DESC_Desktop ${LANG_SIMPCHINESE} "在桌面创建 HARMONIA 快捷方式。"
LangString DESC_Desktop ${LANG_ENGLISH} "Create a HARMONIA shortcut on the desktop."
LangString DESC_StartMenu ${LANG_SIMPCHINESE} "在开始菜单创建 HARMONIA 快捷方式与卸载入口。"
LangString DESC_StartMenu ${LANG_ENGLISH} "Create Start Menu shortcuts and an uninstall entry."
LangString DESC_Assoc ${LANG_SIMPCHINESE} "把 .teamo 与 .museline 工程关联到 HARMONIA（当前用户）。若系统已有默认程序，安装后可能仍需在「打开方式」里选择一次。"
LangString DESC_Assoc ${LANG_ENGLISH} "Associate .teamo and .museline project files with HARMONIA for the current user."

Function .onInit
  nsExec::ExecToStack 'cmd /C tasklist /FI "IMAGENAME eq ${APP_EXE}" /NH | find /I "${APP_EXE}"'
  Pop $0
  Pop $1
  ${If} $0 == 0
    MessageBox MB_OK|MB_ICONEXCLAMATION "检测到 HARMONIA 正在运行，请先关闭 HARMONIA 后再运行安装程序。" /SD IDOK
    Abort
  ${EndIf}
FunctionEnd

Function un.onInit
  nsExec::ExecToStack 'cmd /C tasklist /FI "IMAGENAME eq ${APP_EXE}" /NH | find /I "${APP_EXE}"'
  Pop $0
  Pop $1
  ${If} $0 == 0
    MessageBox MB_OK|MB_ICONEXCLAMATION "检测到 HARMONIA 正在运行，请先关闭 HARMONIA 后再执行卸载。" /SD IDOK
    Abort
  ${EndIf}
FunctionEnd

Section "HARMONIA 主程序（必需）" SecMain
  SectionIn RO
  SetShellVarContext current
  SetOutPath "$INSTDIR"
  SetOverwrite on
  ; 跨平台编译 NSIS 用 *，不要用 *.*（POSIX 下会漏掉没有扩展名的文件与目录）
  File /r "${APP_DIR}/*"
  WriteUninstaller "$INSTDIR\Uninstall.exe"

  WriteRegStr HKCU "${APP_KEY}" "InstallDir" "$INSTDIR"
  WriteRegStr HKCU "${APP_KEY}" "Version" "${APP_VERSION}"
  WriteRegStr HKCU "Software\Microsoft\Windows\CurrentVersion\App Paths\${APP_EXE}" "" "$INSTDIR\${APP_EXE}"
  WriteRegStr HKCU "Software\Microsoft\Windows\CurrentVersion\App Paths\${APP_EXE}" "Path" "$INSTDIR"

  ${GetSize} "$INSTDIR" "/S=0K" $0 $1 $2
  WriteRegStr HKCU "${APP_UNINSTALL_KEY}" "DisplayName" "${APP_NAME}"
  WriteRegStr HKCU "${APP_UNINSTALL_KEY}" "DisplayVersion" "${APP_VERSION}"
  WriteRegStr HKCU "${APP_UNINSTALL_KEY}" "Publisher" "${APP_PUBLISHER}"
  WriteRegStr HKCU "${APP_UNINSTALL_KEY}" "DisplayIcon" "$INSTDIR\${APP_EXE},0"
  WriteRegStr HKCU "${APP_UNINSTALL_KEY}" "InstallLocation" "$INSTDIR"
  WriteRegStr HKCU "${APP_UNINSTALL_KEY}" "UninstallString" '"$INSTDIR\Uninstall.exe"'
  WriteRegStr HKCU "${APP_UNINSTALL_KEY}" "QuietUninstallString" '"$INSTDIR\Uninstall.exe" /S'
  WriteRegDWORD HKCU "${APP_UNINSTALL_KEY}" "NoModify" 1
  WriteRegDWORD HKCU "${APP_UNINSTALL_KEY}" "NoRepair" 1
  WriteRegDWORD HKCU "${APP_UNINSTALL_KEY}" "EstimatedSize" $0

  WriteRegStr HKCU "Software\Classes\Applications\${APP_EXE}" "FriendlyAppName" "${APP_NAME}"
  WriteRegStr HKCU "Software\Classes\Applications\${APP_EXE}\shell\open\command" "" '"$INSTDIR\${APP_EXE}" "%1"'
SectionEnd

Section "开始菜单快捷方式" SecStartMenu
  SectionIn RO
  SetShellVarContext current
  CreateDirectory "$SMPROGRAMS\HARMONIA"
  CreateShortcut "$SMPROGRAMS\HARMONIA\HARMONIA.lnk" "$INSTDIR\${APP_EXE}" "" "$INSTDIR\${APP_EXE}" 0
  CreateShortcut "$SMPROGRAMS\HARMONIA\卸载 HARMONIA.lnk" "$INSTDIR\Uninstall.exe"
SectionEnd

Section "桌面快捷方式" SecDesktop
  SetShellVarContext current
  CreateShortcut "$DESKTOP\HARMONIA.lnk" "$INSTDIR\${APP_EXE}" "" "$INSTDIR\${APP_EXE}" 0
SectionEnd

Section "关联 .teamo 与 .museline 工程" SecAssoc
  WriteRegStr HKCU "Software\RegisteredApplications" "HARMONIA" "${APP_KEY}\Capabilities"
  WriteRegStr HKCU "${APP_KEY}\Capabilities" "ApplicationName" "${APP_NAME}"
  WriteRegStr HKCU "${APP_KEY}\Capabilities" "ApplicationDescription" "本地优先的作曲、编曲、采样与混音工作站"
  WriteRegStr HKCU "${APP_KEY}\Capabilities\FileAssociations" ".teamo" "${PROGID_TEAMO}"
  WriteRegStr HKCU "${APP_KEY}\Capabilities\FileAssociations" ".museline" "${PROGID_MUSELINE}"
  WriteRegStr HKCU "Software\Classes\Applications\${APP_EXE}\SupportedTypes" ".teamo" ""
  WriteRegStr HKCU "Software\Classes\Applications\${APP_EXE}\SupportedTypes" ".museline" ""

  WriteRegStr HKCU "Software\Classes\${PROGID_TEAMO}" "" "HARMONIA 工程"
  WriteRegStr HKCU "Software\Classes\${PROGID_TEAMO}" "FriendlyTypeName" "HARMONIA 工程"
  WriteRegStr HKCU "Software\Classes\${PROGID_TEAMO}\DefaultIcon" "" "$INSTDIR\${APP_EXE},0"
  WriteRegStr HKCU "Software\Classes\${PROGID_TEAMO}\shell\open\command" "" '"$INSTDIR\${APP_EXE}" "%1"'
  WriteRegStr HKCU "Software\Classes\.teamo" "" "${PROGID_TEAMO}"
  WriteRegStr HKCU "Software\Classes\.teamo" "Content Type" "application/x-kithara-project"

  WriteRegStr HKCU "Software\Classes\${PROGID_MUSELINE}" "" "HARMONIA 工程（旧 .museline）"
  WriteRegStr HKCU "Software\Classes\${PROGID_MUSELINE}" "FriendlyTypeName" "HARMONIA 工程"
  WriteRegStr HKCU "Software\Classes\${PROGID_MUSELINE}\DefaultIcon" "" "$INSTDIR\${APP_EXE},0"
  WriteRegStr HKCU "Software\Classes\${PROGID_MUSELINE}\shell\open\command" "" '"$INSTDIR\${APP_EXE}" "%1"'
  WriteRegStr HKCU "Software\Classes\.museline" "" "${PROGID_MUSELINE}"
  WriteRegStr HKCU "Software\Classes\.museline" "Content Type" "application/x-kithara-project"

  ; 通知 Windows Explorer 立即刷新文件关联图标缓存
  System::Call 'shell32.dll::SHChangeNotify(i 0x08000000, i 0, i 0, i 0)'
SectionEnd

!insertmacro MUI_FUNCTION_DESCRIPTION_BEGIN
  !insertmacro MUI_DESCRIPTION_TEXT ${SecMain} $(DESC_Main)
  !insertmacro MUI_DESCRIPTION_TEXT ${SecStartMenu} $(DESC_StartMenu)
  !insertmacro MUI_DESCRIPTION_TEXT ${SecDesktop} $(DESC_Desktop)
  !insertmacro MUI_DESCRIPTION_TEXT ${SecAssoc} $(DESC_Assoc)
!insertmacro MUI_FUNCTION_DESCRIPTION_END

Section "Uninstall"
  SetShellVarContext current
  Delete "$DESKTOP\HARMONIA.lnk"
  Delete "$SMPROGRAMS\HARMONIA\HARMONIA.lnk"
  Delete "$SMPROGRAMS\HARMONIA\卸载 HARMONIA.lnk"
  RMDir "$SMPROGRAMS\HARMONIA"

  DeleteRegKey HKCU "${APP_UNINSTALL_KEY}"
  DeleteRegKey HKCU "Software\Microsoft\Windows\CurrentVersion\App Paths\${APP_EXE}"
  DeleteRegKey HKCU "Software\Classes\Applications\${APP_EXE}"
  DeleteRegValue HKCU "Software\RegisteredApplications" "HARMONIA"

  ; 只移除仍指向 HARMONIA 的扩展名关联，不抢走用户后来改选的默认程序。
  ReadRegStr $0 HKCU "Software\Classes\.teamo" ""
  ${If} $0 == "${PROGID_TEAMO}"
    DeleteRegKey HKCU "Software\Classes\.teamo"
  ${EndIf}
  ReadRegStr $0 HKCU "Software\Classes\.museline" ""
  ${If} $0 == "${PROGID_MUSELINE}"
    DeleteRegKey HKCU "Software\Classes\.museline"
  ${EndIf}
  DeleteRegKey HKCU "Software\Classes\${PROGID_TEAMO}"
  DeleteRegKey HKCU "Software\Classes\${PROGID_MUSELINE}"
  DeleteRegKey HKCU "${APP_KEY}"
  System::Call 'shell32.dll::SHChangeNotify(i 0x08000000, i 0, i 0, i 0)'

  ; 用户工程、声库、采样与设置保存在 %APPDATA%\Museline 或 %APPDATA%\KITHARA，卸载不删除。
  DetailPrint "保留用户数据：%APPDATA%\Museline 与 %APPDATA%\KITHARA"
  ; 安全卸载：仅删除 HARMONIA 自身子目录与程序文件，绝不递归清空用户可能选择的共享目录。
  ${If} ${FileExists} "$INSTDIR\${APP_EXE}"
    RMDir /r "$INSTDIR\resources"
    RMDir /r "$INSTDIR\locales"
    RMDir /r "$INSTDIR\demos"
    RMDir /r "$INSTDIR\swiftshader"
    Delete "$INSTDIR\${APP_EXE}"
    Delete "$INSTDIR\Uninstall.exe"
    Delete "$INSTDIR\*.dll"
    Delete "$INSTDIR\*.pak"
    Delete "$INSTDIR\*.bin"
    Delete "$INSTDIR\*.dat"
    Delete "$INSTDIR\*.json"
    Delete "$INSTDIR\*.md"
    Delete "$INSTDIR\LICENSE*"
    Delete "$INSTDIR\LICENSES.chromium.html"
    Delete "$INSTDIR\version"
    RMDir "$INSTDIR"
  ${Else}
    DetailPrint "未在 $INSTDIR 检测到 ${APP_EXE}，已跳过目录删除以保护文件。"
  ${EndIf}
SectionEnd

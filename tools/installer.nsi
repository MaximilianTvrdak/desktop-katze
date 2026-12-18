; Desktop-Katze – Windows-Installer (NSIS, ohne Adminrechte)
Unicode true
!include "MUI2.nsh"
!include "LogicLib.nsh"
!define APPNAME "Desktop-Katze"
!define EXE "Desktop-Katze.exe"
!define UNKEY "Software\Microsoft\Windows\CurrentVersion\Uninstall\DesktopKatze"

Name "${APPNAME}"
OutFile "${OUTFILE}"
InstallDir "$LOCALAPPDATA\Programs\${APPNAME}"
RequestExecutionLevel user
SetCompressor /SOLID lzma
SetCompressorDictSize 128
BrandingText "Desktop-Katze ${VERSION}"
VIProductVersion "${VERSION}.0"
VIAddVersionKey /LANG=1031 "ProductName" "Desktop-Katze"
VIAddVersionKey /LANG=1031 "FileDescription" "Desktop-Katze Installation"
VIAddVersionKey /LANG=1031 "FileVersion" "${VERSION}"
VIAddVersionKey /LANG=1031 "LegalCopyright" ""

!define MUI_ICON "${ROOT}/build/icon.ico"
!define MUI_UNICON "${ROOT}/build/icon.ico"
!define MUI_WELCOMEFINISHPAGE_BITMAP "${ROOT}/build/installer-side.bmp"
!define MUI_UNWELCOMEFINISHPAGE_BITMAP "${ROOT}/build/installer-side.bmp"
!define MUI_WELCOMEPAGE_TITLE "Willkommen bei der Desktop-Katze!"
!define MUI_WELCOMEPAGE_TEXT "Gleich zieht eine kleine Pixel-Katze auf deinem Bildschirm ein.$\r$\n$\r$\nSie läuft über die Taskleiste, springt auf deine Fenster, schaut beim Zocken zu und freut sich, wenn du sie streichelst.$\r$\n$\r$\nKlicke auf „Installieren“, um loszulegen."
!define MUI_FINISHPAGE_TITLE "Fertig!"
!define MUI_FINISHPAGE_TEXT "Die Desktop-Katze ist installiert.$\r$\n$\r$\nDu findest sie unten rechts als Katzen-Symbol neben der Uhr. Rechtsklick auf die Katze öffnet ihr Menü."
!define MUI_FINISHPAGE_RUN "$INSTDIR\${EXE}"
!define MUI_FINISHPAGE_RUN_TEXT "Katze jetzt starten"
!define MUI_ABORTWARNING

!insertmacro MUI_PAGE_WELCOME
!insertmacro MUI_PAGE_INSTFILES
!insertmacro MUI_PAGE_FINISH
!insertmacro MUI_UNPAGE_CONFIRM
!insertmacro MUI_UNPAGE_INSTFILES
!insertmacro MUI_LANGUAGE "German"

Section "Installieren"
  ; laufende Katze beenden (bei Update)
  nsExec::Exec 'taskkill /F /IM "${EXE}"'
  Sleep 600
  SetOutPath "$INSTDIR"
  RMDir /r "$INSTDIR\resources"
  File /r "${SRC}/*.*"
  WriteUninstaller "$INSTDIR\Deinstallieren.exe"
  CreateShortCut "$SMPROGRAMS\${APPNAME}.lnk" "$INSTDIR\${EXE}" "" "$INSTDIR\${EXE}" 0
  CreateShortCut "$DESKTOP\${APPNAME}.lnk" "$INSTDIR\${EXE}" "" "$INSTDIR\${EXE}" 0
  WriteRegStr HKCU "${UNKEY}" "DisplayName" "${APPNAME}"
  WriteRegStr HKCU "${UNKEY}" "DisplayVersion" "${VERSION}"
  WriteRegStr HKCU "${UNKEY}" "Publisher" "Desktop-Katze"
  WriteRegStr HKCU "${UNKEY}" "DisplayIcon" "$INSTDIR\${EXE}"
  WriteRegStr HKCU "${UNKEY}" "InstallLocation" "$INSTDIR"
  WriteRegStr HKCU "${UNKEY}" "UninstallString" '"$INSTDIR\Deinstallieren.exe"'
  WriteRegDWORD HKCU "${UNKEY}" "NoModify" 1
  WriteRegDWORD HKCU "${UNKEY}" "NoRepair" 1
  WriteRegDWORD HKCU "${UNKEY}" "EstimatedSize" ${SIZEKB}
SectionEnd

; Nach erfolgreicher Installation:
;  - bei automatischem Update (still): neue Katze direkt starten
;  - die heruntergeladene Setup-Datei löscht sich selbst, damit keine alten Versionen herumliegen
Function .onInstSuccess
  ${If} ${Silent}
    Exec '"$INSTDIR\${EXE}"'
  ${EndIf}
  ExecShell "open" "$SYSDIR\cmd.exe" '/c ping -n 6 127.0.0.1 >nul & del /f /q "$EXEPATH"' SW_HIDE
FunctionEnd

Section "Uninstall"
  nsExec::Exec 'taskkill /F /IM "${EXE}"'
  Sleep 600
  Delete "$SMPROGRAMS\${APPNAME}.lnk"
  Delete "$DESKTOP\${APPNAME}.lnk"
  DeleteRegKey HKCU "${UNKEY}"
  ; Autostart-Einträge entfernen
  DeleteRegValue HKCU "Software\Microsoft\Windows\CurrentVersion\Run" "Desktop-Katze"
  DeleteRegValue HKCU "Software\Microsoft\Windows\CurrentVersion\Run" "electron.app.Desktop-Katze"
  DeleteRegValue HKCU "Software\Microsoft\Windows\CurrentVersion\Run" "de.desktopkatze.app"
  RMDir /r "$INSTDIR"
SectionEnd

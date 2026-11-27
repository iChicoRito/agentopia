; Agentic Office installer hooks (tauri.conf.json bundle.windows.nsis.installerHooks).
; On a real uninstall, remove what Agentic Office put outside its own folders: our Codex hooks and
; OpenCode plugin (the app does it, the same way as Integrations → Remove, with backups), and the
; start-with-Windows entries the autostart plugin wrote.
;
; Not when the uninstall is part of an install. A newer (or the same) setup runs the old uninstaller
; in place (`_?=` the install folder) before it installs, so $EXEDIR is $INSTDIR; Settings → Apps
; runs a copy of the uninstaller from %TEMP%. Such an uninstall counts as an update (/UPDATE), so
; Tauri's own steps also keep the start-with-Windows entry and the shortcuts.
!macro NSIS_HOOK_PREUNINSTALL
  ${If} $EXEDIR == $INSTDIR
    StrCpy $UpdateMode 1
  ${EndIf}
  ${If} $UpdateMode <> 1
    ; first: a Cancel at "the app is running" stops the uninstall before anything is removed
    !insertmacro CheckIfAppIsRunning "$INSTDIR\${MAINBINARYNAME}.exe" "${PRODUCTNAME}"
    ExecWait '"$INSTDIR\agentic-office.exe" --uninstall-cleanup'
    DeleteRegValue HKCU "Software\Microsoft\Windows\CurrentVersion\Run" "${PRODUCTNAME}"
    DeleteRegValue HKCU "Software\Microsoft\Windows\CurrentVersion\Explorer\StartupApproved\Run" "${PRODUCTNAME}"
  ${EndIf}
!macroend

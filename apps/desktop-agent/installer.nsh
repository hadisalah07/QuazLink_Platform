!macro customInit
  ; Terminate any existing or zombie runner processes to ensure clean file replacement
  ExecWait 'taskkill /F /IM "QuazLink Runner.exe" /T'
!macroend

!macro customInstall
  ; Remove old deprecated desktop and start menu shortcuts
  Delete "$DESKTOP\QuazLink Desktop Runner.lnk"
  Delete "$SMPROGRAMS\QuazLink Desktop Runner.lnk"

  ; Clean legacy startup registry keys and register silent auto-launch using Electron's native key name
  DeleteRegValue HKCU "Software\Microsoft\Windows\CurrentVersion\Run" "quazlink-desktop-runner"
  DeleteRegValue HKCU "Software\Microsoft\Windows\CurrentVersion\Run" "QuazLink Runner"
  DeleteRegValue HKCU "Software\Microsoft\Windows\CurrentVersion\Run" "QuazLink Desktop Runner"
  WriteRegStr HKCU "Software\Microsoft\Windows\CurrentVersion\Run" "electron.app.quazlink-desktop-runner" '"$INSTDIR\QuazLink Runner.exe" --hidden'
!macroend

!macro customUnInstall
  ; Clean startup registry entries on uninstall so no orphan boot entries remain
  DeleteRegValue HKCU "Software\Microsoft\Windows\CurrentVersion\Run" "electron.app.quazlink-desktop-runner"
  DeleteRegValue HKCU "Software\Microsoft\Windows\CurrentVersion\Run" "quazlink-desktop-runner"
  DeleteRegValue HKCU "Software\Microsoft\Windows\CurrentVersion\Run" "QuazLink Runner"
  DeleteRegValue HKCU "Software\Microsoft\Windows\CurrentVersion\Run" "QuazLink Desktop Runner"
!macroend

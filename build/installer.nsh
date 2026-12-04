; NSIS cleanup hook for the uninstaller.
; Electron writes the login-item entry to HKCU Run; remove it on uninstall
; so the PC does not try to start a deleted application.
!macro customUnInstall
  DeleteRegValue HKCU "Software\Microsoft\Windows\CurrentVersion\Run" "洛克小助手"
  DeleteRegValue HKCU "Software\Microsoft\Windows\CurrentVersion\Run" "roco-world-pet-assistant"
!macroend

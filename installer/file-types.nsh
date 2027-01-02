; Offers Brightdesk Notes under "Open with" in Windows for the files it can open.
; It never changes which program opens a file that already has one, such as Microsoft Office or another Brightdesk product.
; SHCTX is this person or the whole computer, as chosen in the installer.

!macro offerFor EXT KIND LABEL
  WriteRegStr SHCTX "Software\Classes\Brightdesk.Notes.${KIND}" "" "${LABEL}"
  WriteRegStr SHCTX "Software\Classes\Brightdesk.Notes.${KIND}\DefaultIcon" "" "$INSTDIR\${APP_EXECUTABLE_FILENAME},0"
  WriteRegStr SHCTX "Software\Classes\Brightdesk.Notes.${KIND}\shell\open\command" "" '"$INSTDIR\${APP_EXECUTABLE_FILENAME}" "%1"'
  WriteRegStr SHCTX "Software\Classes\.${EXT}\OpenWithProgids" "Brightdesk.Notes.${KIND}" ""
!macroend

!macro forgetFor EXT KIND
  DeleteRegValue SHCTX "Software\Classes\.${EXT}\OpenWithProgids" "Brightdesk.Notes.${KIND}"
  DeleteRegKey /ifempty SHCTX "Software\Classes\.${EXT}\OpenWithProgids"
  DeleteRegKey /ifempty SHCTX "Software\Classes\.${EXT}"
  DeleteRegKey SHCTX "Software\Classes\Brightdesk.Notes.${KIND}"
!macroend

; Windows looks at the list of file types again.
!macro tellWindowsAboutFileTypes
  System::Call 'shell32::SHChangeNotify(i 0x08000000, i 0, p 0, p 0)'
!macroend

!macro customInstall
  !insertmacro offerFor "txt" "Txt" "Text file"
  !insertmacro offerFor "md" "Md" "Markdown file"
  !insertmacro offerFor "bdesk" "Project" "Brightdesk project"
  !insertmacro tellWindowsAboutFileTypes
!macroend

!macro customUnInstall
  !insertmacro forgetFor "txt" "Txt"
  !insertmacro forgetFor "md" "Md"
  !insertmacro forgetFor "bdesk" "Project"
  !insertmacro tellWindowsAboutFileTypes
!macroend

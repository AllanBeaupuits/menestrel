; Ce que l'installateur Windows ajoute : Ménestrel apparaît dans « Ouvrir avec » et dans la liste
; des applications par défaut, pour les PDF et les EPUB. Il ne remplace jamais un choix déjà fait :
; electron-builder, lui, prendrait la place du lecteur de PDF habituel (d'où ce fichier).

!macro inscrire TYPE DESCRIPTION
  WriteRegStr SHELL_CONTEXT "Software\Classes\Menestrel.${TYPE}" "" "${DESCRIPTION}"
  WriteRegStr SHELL_CONTEXT "Software\Classes\Menestrel.${TYPE}\DefaultIcon" "" "$appExe,0"
  WriteRegStr SHELL_CONTEXT "Software\Classes\Menestrel.${TYPE}\shell\open\command" "" '"$appExe" "%1"'
  WriteRegNone SHELL_CONTEXT "Software\Classes\.${TYPE}\OpenWithProgids" "Menestrel.${TYPE}"
  WriteRegStr SHELL_CONTEXT "Software\Menestrel\Capabilities\FileAssociations" ".${TYPE}" "Menestrel.${TYPE}"
!macroend

!macro desinscrire TYPE
  DeleteRegKey SHELL_CONTEXT "Software\Classes\Menestrel.${TYPE}"
  DeleteRegValue SHELL_CONTEXT "Software\Classes\.${TYPE}\OpenWithProgids" "Menestrel.${TYPE}"
!macroend

!macro customInstall
  !insertmacro inscrire "pdf" "Document PDF"
  !insertmacro inscrire "epub" "Livre EPUB"
  WriteRegStr SHELL_CONTEXT "Software\Menestrel\Capabilities" "ApplicationName" "${PRODUCT_NAME}"
  WriteRegStr SHELL_CONTEXT "Software\Menestrel\Capabilities" "ApplicationDescription" "Lit à voix haute les PDF et les livres EPUB"
  WriteRegStr SHELL_CONTEXT "Software\Menestrel\Capabilities" "ApplicationIcon" "$appExe,0"
  ; Le nom donné à Windows par app/principal.ts pour ouvrir la bonne page de ses réglages.
  WriteRegStr SHELL_CONTEXT "Software\RegisteredApplications" "${PRODUCT_NAME}" "Software\Menestrel\Capabilities"

  ; Rien n'ouvre les EPUB sur un Windows neuf : Ménestrel s'en charge, si personne ne le fait.
  ReadRegStr $R1 HKCR ".epub" ""
  ${if} $R1 == ""
    WriteRegStr SHELL_CONTEXT "Software\Classes\.epub" "" "Menestrel.epub"
  ${endIf}
  ; Prévient l'Explorateur que des types de fichiers ont changé.
  System::Call 'shell32::SHChangeNotify(i, i, i, i) v (0x08000000, 0, 0, 0)'
!macroend

!macro customUnInstall
  !insertmacro desinscrire "pdf"
  !insertmacro desinscrire "epub"
  ReadRegStr $R1 SHELL_CONTEXT "Software\Classes\.epub" ""
  ${if} $R1 == "Menestrel.epub"
    DeleteRegValue SHELL_CONTEXT "Software\Classes\.epub" ""
  ${endIf}
  DeleteRegValue SHELL_CONTEXT "Software\RegisteredApplications" "${PRODUCT_NAME}"
  DeleteRegKey SHELL_CONTEXT "Software\Menestrel"
!macroend

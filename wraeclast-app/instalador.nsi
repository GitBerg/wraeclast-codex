; Instalador do Wraeclast Codex (Electron). Gerado por build.mjs.
Unicode true
!include "MUI2.nsh"
!include "FileFunc.nsh"
!include "LogicLib.nsh"

!define NOME "Wraeclast Codex"
!define EXE "Wraeclast Codex.exe"
!define CHAVE "Software\Microsoft\Windows\CurrentVersion\Uninstall\WraeclastCodex"

Name "${NOME}"
OutFile "${SAIDA}"
InstallDir "$LOCALAPPDATA\Programs\Wraeclast Codex App"
InstallDirRegKey HKCU "Software\WraeclastCodex" "AppDir"
RequestExecutionLevel user
SetCompressor /SOLID lzma
SetCompressorDictSize 64
BrandingText "${NOME} ${VERSAO}"
ManifestDPIAware true

VIProductVersion "${VERSAO}.0"
VIAddVersionKey /LANG=1046 "ProductName" "${NOME}"
VIAddVersionKey /LANG=1046 "FileDescription" "Instalador do ${NOME}"
VIAddVersionKey /LANG=1046 "FileVersion" "${VERSAO}"
VIAddVersionKey /LANG=1046 "ProductVersion" "${VERSAO}"
VIAddVersionKey /LANG=1046 "LegalCopyright" "Projeto de fã, sem vínculo com a Grinding Gear Games"

!define MUI_ICON "assets\icon.ico"
!define MUI_UNICON "assets\icon.ico"
!define MUI_ABORTWARNING
!define MUI_WELCOMEPAGE_TITLE "Wraeclast Codex"
!define MUI_WELCOMEPAGE_TEXT "Seu companheiro de Path of Exile 2:$\r$\n$\r$\n  • Temporada: o que melhorar no seu personagem$\r$\n  • Craft: a rota mais barata, passo a passo$\r$\n  • Mapas: estratégias, atlas, templo e lucro$\r$\n  • Forja: monta uma build do zero$\r$\n$\r$\nTudo vem junto. Não precisa instalar mais nada."
!define MUI_FINISHPAGE_RUN "$INSTDIR\${EXE}"
!define MUI_FINISHPAGE_RUN_TEXT "Abrir o Wraeclast Codex"

!insertmacro MUI_PAGE_WELCOME
!insertmacro MUI_PAGE_DIRECTORY
!insertmacro MUI_PAGE_INSTFILES
!insertmacro MUI_PAGE_FINISH
!insertmacro MUI_UNPAGE_CONFIRM
!insertmacro MUI_UNPAGE_INSTFILES
!insertmacro MUI_LANGUAGE "PortugueseBR"

; Fecha só este programa, pelo nome dele
!macro Fechar
  nsExec::Exec 'taskkill /IM "${EXE}" /F'
  Pop $0
  Sleep 700
!macroend

; O nome da pasta escolhida pode já ter outras coisas: o programa mora sempre numa pasta só dele
Function .onVerifyInstDir
  ${GetFileName} "$INSTDIR" $0
  ${If} $0 == "Program Files"
  ${OrIf} $0 == ""
    Abort
  ${EndIf}
FunctionEnd

Section "Programa"
  !insertmacro Fechar
  ; versão anterior deste aplicativo sai inteira (seus dados ficam em outra pasta)
  ${If} ${FileExists} "$INSTDIR\${EXE}"
    RMDir /r "$INSTDIR\resources"
    RMDir /r "$INSTDIR\locales"
  ${EndIf}
  SetOutPath "$INSTDIR"
  SetOverwrite on
  File /r "${APP}\*.*"
  CreateShortCut "$DESKTOP\${NOME}.lnk" "$INSTDIR\${EXE}"
  CreateShortCut "$SMPROGRAMS\${NOME}.lnk" "$INSTDIR\${EXE}"
  WriteUninstaller "$INSTDIR\Desinstalar.exe"
  WriteRegStr HKCU "Software\WraeclastCodex" "AppDir" "$INSTDIR"
  WriteRegStr HKCU "${CHAVE}App" "DisplayName" "${NOME}"
  WriteRegStr HKCU "${CHAVE}App" "DisplayVersion" "${VERSAO}"
  WriteRegStr HKCU "${CHAVE}App" "Publisher" "Wraeclast Codex"
  WriteRegStr HKCU "${CHAVE}App" "DisplayIcon" "$INSTDIR\${EXE}"
  WriteRegStr HKCU "${CHAVE}App" "InstallLocation" "$INSTDIR"
  WriteRegStr HKCU "${CHAVE}App" "UninstallString" '"$INSTDIR\Desinstalar.exe"'
  WriteRegDWORD HKCU "${CHAVE}App" "NoModify" 1
  WriteRegDWORD HKCU "${CHAVE}App" "NoRepair" 1
  ${GetSize} "$INSTDIR" "/S=0K" $0 $1 $2
  IntFmt $0 "0x%08X" $0
  WriteRegDWORD HKCU "${CHAVE}App" "EstimatedSize" "$0"
SectionEnd

Section "Uninstall"
  !insertmacro Fechar
  Delete "$DESKTOP\${NOME}.lnk"
  Delete "$SMPROGRAMS\${NOME}.lnk"
  DeleteRegKey HKCU "${CHAVE}App"
  DeleteRegValue HKCU "Software\WraeclastCodex" "AppDir"
  ; só os arquivos do programa, um a um: nada que você tenha posto na pasta é apagado
  RMDir /r "$INSTDIR\resources"
  RMDir /r "$INSTDIR\locales"
  Delete "$INSTDIR\*.dll"
  Delete "$INSTDIR\*.pak"
  Delete "$INSTDIR\*.bin"
  Delete "$INSTDIR\icudtl.dat"
  Delete "$INSTDIR\vk_swiftshader_icd.json"
  Delete "$INSTDIR\LICENSE"
  Delete "$INSTDIR\LICENSES.chromium.html"
  Delete "$INSTDIR\version"
  Delete "$INSTDIR\LEIA-ME.txt"
  Delete "$INSTDIR\${EXE}"
  Delete "$INSTDIR\Desinstalar.exe"
  RMDir "$INSTDIR"
  MessageBox MB_YESNO|MB_ICONQUESTION|MB_DEFBUTTON2 "Apagar também os seus dados?$\r$\n$\r$\n(builds, personagem, farm, ajustes e a sessão do trade)$\r$\n$\r$\nEscolha Não para reinstalar depois sem perder nada." /SD IDNO IDNO fim
  RMDir /r "$APPDATA\Wraeclast Codex"
  fim:
SectionEnd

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

; Atualização feita pelo próprio aplicativo, sem telas:
;   /S /PREPARAR          com o aplicativo aberto, deixa a versão nova pronta em "<pasta>-novo"
;   /S /TROCAR /REABRIR   espera o aplicativo fechar, troca as pastas e abre de novo
; Se a troca não der, instala por cima do jeito normal: nunca fica sem programa.
Var Modo
Var Reabrir
Var Trocou
Function .onInit
  StrCpy $Modo ""
  StrCpy $Reabrir "0"
  StrCpy $Trocou "0"
  ${GetParameters} $R0
  ClearErrors
  ${GetOptions} $R0 "/PREPARAR" $R1
  ${IfNot} ${Errors}
    StrCpy $Modo "preparar"
  ${EndIf}
  ClearErrors
  ${GetOptions} $R0 "/TROCAR" $R1
  ${IfNot} ${Errors}
    StrCpy $Modo "trocar"
  ${EndIf}
  ClearErrors
  ${GetOptions} $R0 "/REABRIR" $R1
  ${IfNot} ${Errors}
    StrCpy $Reabrir "1"
  ${EndIf}
  ClearErrors
!ifdef TROCADOR
  ; sem os arquivos dentro, só serve pro próprio Codex
  ${If} $Modo != "trocar"
    MessageBox MB_OK|MB_ICONINFORMATION "Este arquivo é usado pelo próprio Codex ao se atualizar.$\r$\n$\r$\nPra instalar, baixe o Wraeclast-Codex-Setup." /SD IDOK
    Abort
  ${EndIf}
!endif
FunctionEnd

; Fecha só este programa, pelo nome dele
!macro Fechar
  nsExec::Exec 'taskkill /IM "${EXE}" /F'
  Pop $0
  Sleep 700
!macroend

!macro ApagarPrograma PASTA
  Delete "${PASTA}\*.dll"
  Delete "${PASTA}\*.pak"
  Delete "${PASTA}\*.bin"
  Delete "${PASTA}\icudtl.dat"
  Delete "${PASTA}\vk_swiftshader_icd.json"
  Delete "${PASTA}\LICENSE"
  Delete "${PASTA}\LICENSES.chromium.html"
  Delete "${PASTA}\version"
  Delete "${PASTA}\LEIA-ME.txt"
  Delete "${PASTA}\${EXE}"
  Delete "${PASTA}\Desinstalar.exe"
!macroend

; O nome da pasta escolhida pode já ter outras coisas: o programa mora sempre numa pasta só dele
Function .onVerifyInstDir
  ${GetFileName} "$INSTDIR" $0
  ${If} $0 == "Program Files"
  ${OrIf} $0 == ""
    Abort
  ${EndIf}
FunctionEnd

Function Trocar
  SetOutPath "$TEMP" ; senão esta própria janela segura a pasta
  ${IfNot} ${FileExists} "$INSTDIR-novo\pronto-${VERSAO}.txt"
    Return
  ${EndIf}
  RMDir /r "$INSTDIR-antigo"
  StrCpy $R2 0
  ${Do}
    ClearErrors
    Rename "$INSTDIR" "$INSTDIR-antigo"
    ${IfNot} ${Errors}
      ${ExitDo}
    ${EndIf}
    IntOp $R2 $R2 + 1
    ${If} $R2 == 25 ; 5 s: o aplicativo não fechou sozinho
      !insertmacro Fechar
    ${EndIf}
    ${If} $R2 >= 50
      Return
    ${EndIf}
    Sleep 200
  ${Loop}
  ClearErrors
  Rename "$INSTDIR-novo" "$INSTDIR"
  ${If} ${Errors}
    Rename "$INSTDIR-antigo" "$INSTDIR"
    Return
  ${EndIf}
  Delete "$INSTDIR\pronto-${VERSAO}.txt"
  StrCpy $Trocou "1"
FunctionEnd

Section "Programa"
!ifndef TROCADOR
  ${If} $Modo == "preparar"
    RMDir /r "$INSTDIR-novo"
    StrCpy $R3 "$INSTDIR"
    StrCpy $INSTDIR "$INSTDIR-novo"
    Goto copiar
  ${EndIf}
!endif
  ${If} $Modo == "trocar"
    Call Trocar
    ${If} $Trocou == "1"
      Goto registro
    ${EndIf}
  ${EndIf}
!ifdef TROCADOR
  ; não trocou: a versão de sempre continua inteira, só abre de novo
  ${If} $Reabrir == "1"
  ${AndIf} ${FileExists} "$INSTDIR\${EXE}"
    SetOutPath "$INSTDIR"
    Exec '"$INSTDIR\${EXE}"'
    SetOutPath "$TEMP"
  ${EndIf}
  Goto fim
!else
  !insertmacro Fechar
  ; versão anterior deste aplicativo sai inteira (seus dados ficam em outra pasta)
  ${If} ${FileExists} "$INSTDIR\${EXE}"
    RMDir /r "$INSTDIR\resources"
    RMDir /r "$INSTDIR\locales"
  ${EndIf}
  copiar:
  SetOutPath "$INSTDIR"
  SetOverwrite on
  ClearErrors
  File /r "${APP}\*.*"
  WriteUninstaller "$INSTDIR\Desinstalar.exe"
  ${If} $Modo == "preparar"
    ${If} ${Errors}
      SetErrorLevel 3
    ${Else}
      FileOpen $R4 "$INSTDIR\pronto-${VERSAO}.txt" w
      FileWrite $R4 "${VERSAO}"
      FileClose $R4
    ${EndIf}
    StrCpy $INSTDIR "$R3"
    Goto fim
  ${EndIf}
!endif
  registro:
!ifdef TROCADOR
  WriteUninstaller "$INSTDIR\Desinstalar.exe"
!endif
  ; numa atualização, o atalho que a pessoa apagou da área de trabalho continua apagado
  ${If} $Modo == ""
  ${OrIf} ${FileExists} "$DESKTOP\${NOME}.lnk"
    CreateShortCut "$DESKTOP\${NOME}.lnk" "$INSTDIR\${EXE}"
  ${EndIf}
  CreateShortCut "$SMPROGRAMS\${NOME}.lnk" "$INSTDIR\${EXE}"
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
  ${If} $Reabrir == "1"
    SetOutPath "$INSTDIR"
    Exec '"$INSTDIR\${EXE}"'
    SetOutPath "$TEMP"
  ${EndIf}
  ${If} $Trocou == "1"
    ; arquivo seu que estava na pasta do programa volta pra ela
    RMDir /r "$INSTDIR-antigo\resources"
    RMDir /r "$INSTDIR-antigo\locales"
    !insertmacro ApagarPrograma "$INSTDIR-antigo"
    RMDir "$INSTDIR-antigo"
    ${If} ${FileExists} "$INSTDIR-antigo\*.*"
      CopyFiles /SILENT "$INSTDIR-antigo\*.*" "$INSTDIR"
      RMDir /r "$INSTDIR-antigo"
    ${EndIf}
  ${EndIf}
  fim:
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
  !insertmacro ApagarPrograma "$INSTDIR"
  RMDir /r "$INSTDIR-novo"
  RMDir /r "$INSTDIR-antigo"
  RMDir "$INSTDIR"
  MessageBox MB_YESNO|MB_ICONQUESTION|MB_DEFBUTTON2 "Apagar também os seus dados?$\r$\n$\r$\n(builds, personagem, farm, ajustes e a sessão do trade)$\r$\n$\r$\nEscolha Não para reinstalar depois sem perder nada." /SD IDNO IDNO acabou
  RMDir /r "$APPDATA\Wraeclast Codex"
  acabou:
SectionEnd

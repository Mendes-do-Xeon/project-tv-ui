[Setup]
AppId={{8E74A4D1-9C2F-4B73-91D5-52E1A7C03740}
AppName=Project TV UI
AppVersion=3.0.0
AppPublisher=Project TV UI
DefaultDirName={autopf}\Project TV UI
DefaultGroupName=Project TV UI
DisableProgramGroupPage=yes
DisableDirPage=no
OutputDir=..\dist
OutputBaseFilename=ProjectTVUI-Setup-v3.0
SetupIconFile=..\project-tv-ui.ico
UninstallDisplayIcon={app}\ProjectTVUI.exe
Compression=lzma2/max
SolidCompression=yes
WizardStyle=modern
PrivilegesRequired=admin
ArchitecturesAllowed=x64compatible
ArchitecturesInstallIn64BitMode=x64compatible

[Languages]
Name: "brazilianportuguese"; MessagesFile: "compiler:Languages\BrazilianPortuguese.isl"

[Tasks]
Name: "desktopicon"; Description: "Criar atalho na Área de Trabalho"; GroupDescription: "Atalhos:"; Flags: checkedonce

[Files]
Source: "..\staging\*"; DestDir: "{app}"; Flags: ignoreversion recursesubdirs createallsubdirs

[Icons]
Name: "{group}\Project TV UI"; Filename: "{app}\ProjectTVUI.exe"; IconFilename: "{app}\ProjectTVUI.exe"
Name: "{group}\Desinstalar Project TV UI"; Filename: "{uninstallexe}"
Name: "{autodesktop}\Project TV UI"; Filename: "{app}\ProjectTVUI.exe"; IconFilename: "{app}\ProjectTVUI.exe"; Tasks: desktopicon

[Run]
Filename: "netsh"; Parameters: "advfirewall firewall delete rule name=""Project TV UI (TCP 3740)"""; Flags: runhidden; StatusMsg: "Configurando Firewall do Windows..."
Filename: "netsh"; Parameters: "advfirewall firewall add rule name=""Project TV UI (TCP 3740)"" dir=in action=allow protocol=TCP localport=3740 profile=any"; Flags: runhidden
Filename: "netsh"; Parameters: "advfirewall firewall delete rule name=""Project TV UI (UDP 3741)"""; Flags: runhidden
Filename: "netsh"; Parameters: "advfirewall firewall add rule name=""Project TV UI (UDP 3741)"" dir=in action=allow protocol=UDP localport=3741 profile=any"; Flags: runhidden
Filename: "{app}\ProjectTVUI.exe"; Description: "Iniciar Project TV UI agora"; Flags: nowait postinstall skipifsilent

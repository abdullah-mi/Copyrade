#define BuildRoot "..\..\..\out"
#define UninstallKey "Software\Microsoft\Windows\CurrentVersion\Uninstall\CopyradeWindows_is1"

[Setup]
AppId=CopyradeWindows
AppName=Copyrade
AppVersion={#VersionNumber}
VersionInfoVersion={#VersionNumber}
AppPublisher=Abdullah Ijaz
DefaultDirName={localappdata}\Programs\Copyrade
PrivilegesRequired=lowest
ArchitecturesAllowed=x64compatible
ArchitecturesInstallIn64BitMode=x64compatible
DisableDirPage=auto
UsePreviousAppDir=yes
WizardStyle=modern
SetupIconFile=..\assets\copyrade.ico
UninstallDisplayIcon={app}\Copyrade.exe
OutputDir={#BuildRoot}\make\windows\x64
OutputBaseFilename=Copyrade-{#VersionNumber}.Setup
Compression=lzma2/fast
SolidCompression=yes
RestartApplications=no
CloseApplications=no

[Tasks]
Name: desktopicon; Description: "Create a desktop shortcut"; Flags: unchecked

[Files]
Source: "{#BuildRoot}\Copyrade-win32-x64\*"; DestDir: "{app}"; Flags: ignoreversion recursesubdirs createallsubdirs

[Icons]
Name: "{userprograms}\Copyrade"; Filename: "{app}\Copyrade.exe"
Name: "{userdesktop}\Copyrade"; Filename: "{app}\Copyrade.exe"; Tasks: desktopicon

[Run]
Filename: "{app}\Copyrade.exe"; Description: "Open Copyrade"; Flags: nowait postinstall skipifsilent
Filename: "{app}\Copyrade.exe"; Flags: nowait; Check: RestartRequested

[Code]
var
  ExistingDir, ExistingVersion: String;

function RestartRequested: Boolean;
begin
  Result := WizardSilent and (ExpandConstant('{param:RESTARTCOPYRADE|0}') = '1');
end;

function InitializeSetup: Boolean;
var
  Action: String;
  Current, Target: Int64;
  ErrorCode: Integer;
begin
  Result := False;
  if RegKeyExists(HKCU, 'Software\Microsoft\Windows\CurrentVersion\Uninstall\Copyrade') then
  begin
    if SuppressibleMsgBox('An older Copyrade installer is registered. Quit Copyrade from the tray, uninstall the old version, then run setup again. Open Installed apps?', mbConfirmation, MB_YESNO, IDNO) = IDYES then
      ShellExec('open', 'ms-settings:appsfeatures', '', '', SW_SHOWNORMAL, ewNoWait, ErrorCode);
    Exit;
  end;
  if RegQueryStringValue(HKCU, '{#UninstallKey}', 'InstallLocation', ExistingDir) then
  begin
    if not RegQueryStringValue(HKCU, '{#UninstallKey}', 'DisplayVersion', ExistingVersion) then Exit;
    if not StrToVersion(ExistingVersion, Current) or not StrToVersion('{#VersionNumber}', Target) then Exit;
    if ComparePackedVersion(Current, Target) > 0 then
    begin
      SuppressibleMsgBox('A newer version of Copyrade is already installed.', mbError, MB_OK, IDOK);
      Exit;
    end;
    if Current = Target then Action := 'Repair Copyrade ' + ExistingVersion
    else Action := 'Upgrade Copyrade from ' + ExistingVersion + ' to {#VersionNumber}';
    if not RestartRequested and (SuppressibleMsgBox(Action + ' in ' + ExistingDir + '?', mbConfirmation, MB_YESNO, IDYES) <> IDYES) then Exit;
  end;
  Result := True;
end;

function DirIsEmpty(Path: String): Boolean;
var
  Entry: TFindRec;
begin
  Result := True;
  if FindFirst(AddBackslash(Path) + '*', Entry) then
  begin
    repeat
      if (Entry.Name <> '.') and (Entry.Name <> '..') then
      begin
        Result := False;
        Break;
      end;
    until not FindNext(Entry);
    FindClose(Entry);
  end;
end;

function PrepareToInstall(var NeedsRestart: Boolean): String;
begin
  Result := '';
  if (ExistingDir <> '') and (CompareText(RemoveBackslash(ExistingDir), RemoveBackslash(WizardDirValue)) <> 0) then
    Result := 'Uninstall Copyrade before changing its location.'
  else if (ExistingDir = '') and DirExists(WizardDirValue) and not DirIsEmpty(WizardDirValue) then
    Result := 'Choose an empty folder for Copyrade.';
end;

procedure CurUninstallStepChanged(Step: TUninstallStep);
var
  Command: String;
begin
  if Step = usUninstall then
    if RegQueryStringValue(HKCU, 'Software\Microsoft\Windows\CurrentVersion\Run', 'Copyrade', Command) then
      if CompareText(Command, ExpandConstant('"{app}\Copyrade.exe" --hidden')) = 0 then
        RegDeleteValue(HKCU, 'Software\Microsoft\Windows\CurrentVersion\Run', 'Copyrade');
end;

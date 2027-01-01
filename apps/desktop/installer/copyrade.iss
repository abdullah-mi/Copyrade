#define BuildRoot "..\..\..\out"
#define UninstallKey "Software\Microsoft\Windows\CurrentVersion\Uninstall\CopyradeWindows_is1"

#define LegacyKey "Software\Microsoft\Windows\CurrentVersion\Uninstall\Copyrade"
#define RunKey "Software\Microsoft\Windows\CurrentVersion\Run"

[Setup]
AppId=CopyradeWindows
AppName=Copyrade
AppVersion={#VersionNumber}
VersionInfoVersion={#NumericVersion}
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
Name: startup; Description: "Start Copyrade with Windows"; Flags: unchecked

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
  Legacy: Boolean;

function RestartRequested: Boolean;
begin
  Result := WizardSilent and (ExpandConstant('{param:RESTARTCOPYRADE|0}') = '1');
end;

function InstalledVersion(Value: String; var PackedValue: Int64): Boolean;
var
  Marker, Revision: Integer;
  Suffix: String;
begin
  Result := False;
  Marker := Pos('-rc.', Value);
  if Marker > 0 then
  begin
    Suffix := Copy(Value, Marker + 4, Length(Value));
    Revision := StrToIntDef(Suffix, 0);
    if (Revision < 1) or (Revision >= 65535) or (IntToStr(Revision) <> Suffix) then Exit;
    Value := Copy(Value, 1, Marker - 1) + '.' + Suffix;
  end
  else Value := Value + '.65535';
  Result := StrToVersion(Value, PackedValue);
end;

function InitializeSetup: Boolean;
var
  Action, Detail: String;
  Current, Target: Int64;
begin
  Result := False;
  Legacy := RegKeyExists(HKCU, '{#LegacyKey}');
  if Legacy then
  begin
    if RegKeyExists(HKCU, '{#UninstallKey}') or IsAdmin then
    begin
      SuppressibleMsgBox('Cannot safely replace the older installation. Run setup as the original Windows user without elevation.', mbError, MB_OK, IDOK);
      Exit;
    end;
    if not RegQueryStringValue(HKCU, '{#LegacyKey}', 'DisplayVersion', ExistingVersion) then Exit;
  end
  else if not RegQueryStringValue(HKCU, '{#UninstallKey}', 'InstallLocation', ExistingDir) then
  begin
    Result := True;
    Exit;
  end
  else if not RegQueryStringValue(HKCU, '{#UninstallKey}', 'DisplayVersion', ExistingVersion) then Exit;

  if not InstalledVersion(ExistingVersion, Current) or not StrToVersion('{#NumericVersion}', Target) then Exit;
  if ComparePackedVersion(Current, Target) > 0 then
  begin
    SuppressibleMsgBox('A newer version of Copyrade is already installed.', mbError, MB_OK, IDOK);
    Exit;
  end;
  if Current = Target then
  begin
    Action := 'Repair';
    Detail := 'Reinstall program files and keep your settings.';
  end
  else
  begin
    Action := 'Upgrade';
    Detail := 'Update to Copyrade {#VersionNumber} and keep your settings.';
  end;
  if Legacy then Detail := Detail + ' Setup will remove the older installation automatically.';
  if WizardSilent then Result := not Legacy
  else Result := TaskDialogMsgBox('Copyrade ' + ExistingVersion + ' is already installed',
    Detail, mbConfirmation, MB_OKCANCEL, [Action, 'Cancel'], 0) = IDOK;
end;

function OwnStartupEntry: Boolean;
var
  Command: String;
begin
  Result := False;
  if not RegQueryStringValue(HKCU, '{#RunKey}', 'Copyrade', Command) then Exit;
  if Legacy then
    Result := CompareText(Command, ExpandConstant('"{localappdata}\Copyrade\app-') + ExistingVersion + '\Copyrade.exe" --hidden') = 0
  else if ExistingDir <> '' then
    Result := CompareText(Command, '"' + AddBackslash(ExistingDir) + 'Copyrade.exe" --hidden') = 0;
end;

procedure InitializeWizard;
begin
  if not WizardSilent or (ExistingDir <> '') then
  begin
    if OwnStartupEntry then WizardSelectTasks('startup')
    else WizardSelectTasks('!startup');
  end;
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
var
  Updater, LegacyDir: String;
  Status: Integer;
begin
  Result := '';
  if (ExistingDir <> '') and (CompareText(RemoveBackslash(ExistingDir), RemoveBackslash(WizardDirValue)) <> 0) then
    Result := 'Uninstall Copyrade before changing its location.'
  else if (ExistingDir = '') and DirExists(WizardDirValue) and not DirIsEmpty(WizardDirValue) then
    Result := 'Choose an empty folder for Copyrade.';
  if (Result <> '') or not Legacy then Exit;

  LegacyDir := ExpandConstant('{localappdata}\Copyrade');
  Updater := LegacyDir + '\Update.exe';
  if Pos(Lowercase(AddBackslash(LegacyDir)), Lowercase(AddBackslash(WizardDirValue))) = 1 then
    Result := 'Choose a folder outside the old Copyrade installation.'
  else if not FileExists(Updater) or
    not FileExists(LegacyDir + '\app-' + ExistingVersion + '\Copyrade.exe') then
    Result := 'The older Copyrade installation is incomplete. Setup cannot replace it safely.'
  else if not Exec(Updater, '--uninstall -s', LegacyDir, SW_HIDE, ewWaitUntilTerminated, Status)
    or (Status <> 0) or RegKeyExists(HKCU, '{#LegacyKey}') then
    Result := 'Could not remove the older installation. Quit Copyrade and retry.'
  else Legacy := False;
end;

procedure CurStepChanged(Step: TSetupStep);
begin
  if (Step <> ssPostInstall) or RestartRequested then Exit;
  if WizardIsTaskSelected('startup') then
    RegWriteStringValue(HKCU, '{#RunKey}', 'Copyrade', ExpandConstant('"{app}\Copyrade.exe" --hidden'))
  else if OwnStartupEntry then
    RegDeleteValue(HKCU, '{#RunKey}', 'Copyrade');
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

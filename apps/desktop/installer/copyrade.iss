#define BuildRoot "..\..\..\out"
#define UninstallKey "Software\Microsoft\Windows\CurrentVersion\Uninstall\CopyradeWindows_is1"

#define LegacyKey "Software\Microsoft\Windows\CurrentVersion\Uninstall\Copyrade"
#define RunKey "Software\Microsoft\Windows\CurrentVersion\Run"

[Setup]
AppId=CopyradeWindows
AppName=Copyrade
UninstallDisplayName=Copyrade
AppVersion={#VersionNumber}
VersionInfoVersion={#NumericVersion}
AppPublisher=Abdullah Ijaz
DefaultDirName={localappdata}\Programs\Copyrade
PrivilegesRequired=lowest
ArchitecturesAllowed=x64compatible
ArchitecturesInstallIn64BitMode=x64compatible
DisableDirPage=auto
DisableProgramGroupPage=yes
DirExistsWarning=no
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
Name: desktopicon; Description: "Create a desktop shortcut"
Name: startup; Description: "Start Copyrade with Windows"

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
  RemoveProfile: Boolean;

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

function ShouldSkipPage(PageID: Integer): Boolean;
begin
  Result := (ExistingVersion <> '') and
    ((PageID = wpSelectDir) or (PageID = wpSelectTasks) or (PageID = wpReady));
end;

procedure InitializeWizard;
begin
  if ExistingVersion <> '' then
  begin
    if OwnStartupEntry then WizardSelectTasks('startup')
    else WizardSelectTasks('!startup');
    if FileExists(ExpandConstant('{userdesktop}\Copyrade.lnk')) then WizardSelectTasks('desktopicon')
    else WizardSelectTasks('!desktopicon');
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

function IsNormalDirectory(Dir: String): Boolean;
var
  Entry: TFindRec;
begin
  Result := FindFirst(Dir, Entry);
  if Result then
  begin
    Result := ((Entry.Attributes and $410) = $10);
    FindClose(Entry);
  end;
end;

// RC1 could leave the running Electron image and its loaded libraries behind.
function IsInterruptedUninstall(Dir: String): Boolean;
var
  Entry: TFindRec;
  Name: String;
begin
  Result := False;
  if CompareText(RemoveBackslash(Dir), ExpandConstant('{localappdata}\Programs\Copyrade')) <> 0 then Exit;
  if not IsNormalDirectory(RemoveBackslash(Dir)) or
     not IsNormalDirectory(AddBackslash(Dir) + 'resources') then Exit;
  if not FileExists(AddBackslash(Dir) + 'Copyrade.exe') or
     not FileExists(AddBackslash(Dir) + 'resources\app.asar') then Exit;
  if not FindFirst(AddBackslash(Dir) + 'resources\*', Entry) then Exit;
  try
    repeat
      if (Entry.Name <> '.') and (Entry.Name <> '..') then
        if (Lowercase(Entry.Name) <> 'app.asar') or ((Entry.Attributes and $410) <> 0) then Exit;
    until not FindNext(Entry);
  finally
    FindClose(Entry);
  end;
  if not FindFirst(AddBackslash(Dir) + '*', Entry) then Exit;
  try
    repeat
      Name := Lowercase(Entry.Name);
      if (Entry.Attributes and $400) <> 0 then Exit;
      if ((Entry.Attributes and $10) <> 0) and (Name <> '.') and (Name <> '..') and
        (Name <> 'resources') then Exit;
      if (Name <> '.') and (Name <> '..') and (Name <> 'copyrade.exe') and
         (Name <> 'resources') and (Name <> 'd3dcompiler_47.dll') and
         (Name <> 'dxcompiler.dll') and (Name <> 'dxil.dll') and
         (Name <> 'ffmpeg.dll') and (Name <> 'vk_swiftshader.dll') then Exit;
    until not FindNext(Entry);
  finally
    FindClose(Entry);
  end;
  Result := True;
end;

// Opening for exclusive read/write never truncates or modifies the executable.
function AppReleased(Dir: String): Boolean;
var
  Handle: TFileStream;
  Exe: String;
begin
  Exe := AddBackslash(Dir) + 'Copyrade.exe';
  Result := True;
  if not FileExists(Exe) then Exit;
  try
    Handle := TFileStream.Create(Exe, 2);
    Handle.Free;
  except
    Result := False;
  end;
end;

function WaitForExit(Dir: String): Boolean;
var
  Attempt: Integer;
begin
  Result := True;
  for Attempt := 1 to 20 do
  begin
    if AppReleased(Dir) then Exit;
    Sleep(150);
  end;
  Result := False;
end;

function NextButtonClick(CurPageID: Integer): Boolean;
var
  Dir: String;
begin
  Result := True;
  if (CurPageID <> wpSelectDir) or (ExistingDir <> '') or WizardSilent then Exit;
  Dir := WizardDirValue;
  if not DirExists(Dir) or DirIsEmpty(Dir) then Exit;
  if IsInterruptedUninstall(Dir) then
    Result := TaskDialogMsgBox('Restore Copyrade?',
      'A previous uninstall left Copyrade files in this folder. Setup can replace them and keep your sign-in and settings.',
      mbConfirmation, MB_OKCANCEL, ['Restore Copyrade', 'Back'], 0) = IDOK
  else
  begin
    MsgBox('This folder contains other files. Choose an empty folder for Copyrade.', mbInformation, MB_OK);
    Result := False;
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
  else if (ExistingDir = '') and DirExists(WizardDirValue) and not DirIsEmpty(WizardDirValue)
    and not IsInterruptedUninstall(WizardDirValue) then
    Result := 'Choose an empty folder for Copyrade.'
  else if not WaitForExit(WizardDirValue) then
    Result := 'Quit Copyrade from the notification area, then retry setup.';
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

function InitializeUninstall: Boolean;
begin
  Result := False;
  while not WaitForExit(ExpandConstant('{app}')) do
  begin
    if UninstallSilent then Exit;
    if MsgBox('Copyrade is still running or in use. Quit Copyrade from the notification area, then retry.',
      mbInformation, MB_RETRYCANCEL) <> IDRETRY then Exit;
  end;
  Result := True;
end;

procedure InitializeUninstallProgressForm;
var
  Options: TSetupForm;
  Keep: TNewCheckBox;
  Detail: TNewStaticText;
  ContinueButton: TNewButton;
begin
  RemoveProfile := False;
  if UninstallSilent then Exit;
#if Ver >= EncodeVer(6, 6, 0)
  Options := CreateCustomForm(420, 155, True, True);
#else
  Options := CreateCustomForm;
  Options.ClientWidth := ScaleX(420);
  Options.ClientHeight := ScaleY(155);
#endif
  try
    Options.Caption := 'Copyrade';
    Keep := TNewCheckBox.Create(Options);
    Keep.Parent := Options;
    Keep.SetBounds(ScaleX(20), ScaleY(18), ScaleX(385), ScaleY(24));
    Keep.Caption := 'Keep my sign-in and settings on this PC';
    Keep.Checked := True;
    Detail := TNewStaticText.Create(Options);
    Detail.Parent := Options;
    Detail.AutoSize := False;
    Detail.WordWrap := True;
    Detail.SetBounds(ScaleX(20), ScaleY(50), ScaleX(380), ScaleY(52));
    Detail.Caption := 'Clear this option to start fresh next time. Saved photos and your Copyrade account will stay intact.';
    ContinueButton := TNewButton.Create(Options);
    ContinueButton.Parent := Options;
    ContinueButton.SetBounds(ScaleX(300), ScaleY(110), ScaleX(100), ScaleY(28));
    ContinueButton.Caption := 'Continue';
    ContinueButton.Default := True;
    ContinueButton.ModalResult := mrOk;
    if Options.ShowModal = mrOk then RemoveProfile := not Keep.Checked;
  finally
    Options.Free;
  end;
end;

procedure ClearLocalSettings;
var
  Profile, Storage, Database: String;
  Failed: Boolean;
begin
  Profile := ExpandConstant('{userappdata}\Copyrade');
  Storage := Profile + '\Local Storage';
  Database := Storage + '\leveldb';
  if not DirExists(Profile) then Exit;
  Failed := not IsNormalDirectory(Profile);
  if not Failed then
  begin
    if FileExists(Profile + '\device-credential.enc') then
      if not DeleteFile(Profile + '\device-credential.enc') then Failed := True;
    if FileExists(Profile + '\save-folder.json') then
      if not DeleteFile(Profile + '\save-folder.json') then Failed := True;
    if DirExists(Database) then
    begin
      if not IsNormalDirectory(Storage) or not IsNormalDirectory(Database) then Failed := True
      else if not DelTree(Database, True, True, False) then Failed := True;
    end;
  end;
  if Failed then MsgBox('Some local sign-in or settings data could not be removed. Remove this PC from Devices in the web app to revoke its access.', mbError, MB_OK);
end;

procedure CurUninstallStepChanged(Step: TUninstallStep);
var
  Command: String;
begin
  if (Step = usPostUninstall) and RemoveProfile then ClearLocalSettings;
  if Step = usUninstall then
    if RegQueryStringValue(HKCU, 'Software\Microsoft\Windows\CurrentVersion\Run', 'Copyrade', Command) then
      if CompareText(Command, ExpandConstant('"{app}\Copyrade.exe" --hidden')) = 0 then
        RegDeleteValue(HKCU, 'Software\Microsoft\Windows\CurrentVersion\Run', 'Copyrade');
end;

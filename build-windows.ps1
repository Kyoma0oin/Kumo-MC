param([string]$Target="$PSScriptRoot\dist",[switch]$Personal)
$ErrorActionPreference='Stop'
New-Item -ItemType Directory -Force $Target,"$PSScriptRoot\build" | Out-Null
$Target=(Resolve-Path $Target).Path
$archive=Join-Path $PSScriptRoot ("build\"+[guid]::NewGuid().ToString("N")+".zip")
if($Personal){node.exe "$PSScriptRoot\windows\bundle.js" $archive --personal}else{node.exe "$PSScriptRoot\windows\bundle.js" $archive}
if($LASTEXITCODE -ne 0){throw 'Archivio non creato'}
& "$env:WINDIR\Microsoft.NET\Framework64\v4.0.30319\csc.exe" /nologo /target:winexe /platform:x64 /optimize+ /codepage:65001 "/win32icon:$PSScriptRoot\windows\kumo.ico" /reference:System.Drawing.dll /reference:System.Windows.Forms.dll /reference:System.IO.Compression.dll /reference:System.IO.Compression.FileSystem.dll /reference:System.Web.Extensions.dll "/resource:$archive,bundle" "/out:$Target\Kumo.exe" "$PSScriptRoot\windows\Kumo.cs"
if($LASTEXITCODE -ne 0){throw 'Compilazione EXE non riuscita'}
Get-Item "$Target\Kumo.exe" | Select-Object Name,Length

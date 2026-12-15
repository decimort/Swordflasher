param([string]$Name = ('Supernova_' + (Get-Date -Format 'yyyyMMdd_HHmmss') + '.c3p'))
$ErrorActionPreference = 'Stop'
if ([IO.Path]::GetFileName($Name) -ne $Name -or [IO.Path]::GetExtension($Name) -ne '.c3p') {
    throw 'Name must be a plain .c3p filename.'
}
$projectRoot = Split-Path $PSScriptRoot -Parent
$source = Join-Path $projectRoot 'game'
$destination = $projectRoot
New-Item -ItemType Directory -Force -Path $destination | Out-Null
$target = Join-Path $destination $Name
if (Test-Path -LiteralPath $target) { throw "Already exists: $target. Choose another name." }
Add-Type -AssemblyName System.IO.Compression.FileSystem
[IO.Compression.ZipFile]::CreateFromDirectory($source, $target)
Write-Output $target

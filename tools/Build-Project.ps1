param([string]$Name = ('Swordflasher_' + (Get-Date -Format 'yyyyMMdd_HHmmss') + '.c3p'))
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
foreach ($layout in Get-ChildItem -LiteralPath (Join-Path $source 'layouts') -Filter '*.json' -File) {
    if ($layout.Name -like '*.uistate.json') { continue }
    if ((Get-Content -LiteralPath $layout.FullName -Raw -Encoding UTF8 | ConvertFrom-Json).layers.Count -gt 2) {
        throw "Free edition layer limit exceeded in $($layout.Name)"
    }
}
foreach ($archive in Get-ChildItem -LiteralPath $projectRoot -File -Filter 'Swordflasher_*.c3p') {
    if ($archive.Name -match '^Swordflasher_\d{8}_\d{6}\.c3p$' -and $archive.DirectoryName -eq $projectRoot) {
        Remove-Item -LiteralPath $archive.FullName
    }
}
[IO.Compression.ZipFile]::CreateFromDirectory($source, $target)
Write-Output $target

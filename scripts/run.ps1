$ErrorActionPreference = 'Stop'

$root = Split-Path -Parent $PSScriptRoot
$candidates = @(
    "$root\dist\云笺.exe",
    "$root\src-tauri\target\release\yunjian-desktop.exe",
    "$root\src-tauri\target\debug\yunjian-desktop.exe"
)

$exe = $candidates | Where-Object { Test-Path $_ } | Select-Object -First 1
if (-not $exe) {
    throw '还没有构建桌面程序，请先运行 scripts/build.ps1'
}

Write-Host "启动 $exe"
Start-Process -FilePath $exe -WorkingDirectory (Split-Path $exe)

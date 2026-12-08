$ErrorActionPreference = 'Stop'

$root = Split-Path -Parent $PSScriptRoot
$mingw = 'E:\msys64\mingw64\bin'
if (Test-Path $mingw) {
    $env:PATH = "$mingw;$env:USERPROFILE\.cargo\bin;$env:PATH"
}

$cargo = (Get-Command cargo -ErrorAction SilentlyContinue).Source
if (-not $cargo) { $cargo = "$env:USERPROFILE\.cargo\bin\cargo.exe" }

if (-not (Test-Path "$root\frontend\node_modules")) {
    Write-Host '安装前端依赖…'
    npm install --prefix "$root\frontend"
}

Write-Host '构建前端…'
Push-Location "$root\frontend"
npm run build
Pop-Location
if ($LASTEXITCODE -ne 0) { throw '前端构建失败' }

Write-Host '构建后端（release）…'
& $cargo build --release --manifest-path "$root\backend\Cargo.toml"
if ($LASTEXITCODE -ne 0) { throw '后端构建失败' }

Write-Host '构建桌面程序（release，可能需要几分钟）…'
& $cargo build --release --manifest-path "$root\src-tauri\Cargo.toml"
if ($LASTEXITCODE -ne 0) { throw '桌面程序构建失败' }

$releaseDir = "$root\src-tauri\target\release"
$distDir = "$root\dist"
New-Item -ItemType Directory -Force -Path $distDir | Out-Null

$desktopExe = Join-Path $releaseDir 'yunjian-desktop.exe'
if (-not (Test-Path $desktopExe)) { throw "未找到桌面程序：$desktopExe" }

Copy-Item $desktopExe (Join-Path $distDir '云笺.exe') -Force
$loader = Join-Path $releaseDir 'WebView2Loader.dll'
if (Test-Path $loader) {
    Copy-Item $loader (Join-Path $distDir 'WebView2Loader.dll') -Force
}

Write-Host ''
Write-Host '构建完成：'
Get-ChildItem $distDir | ForEach-Object { Write-Host ("  " + $_.FullName) }

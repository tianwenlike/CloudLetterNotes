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

Write-Host '编译后端…'
& $cargo build --manifest-path "$root\backend\Cargo.toml"
if ($LASTEXITCODE -ne 0) { throw '后端编译失败' }

$server = "$root\backend\target\debug\yunjian-server.exe"
$backend = Start-Process -FilePath $server -ArgumentList @('--port', '37821') -WorkingDirectory "$root\backend" -PassThru -WindowStyle Hidden

try {
    $ready = $false
    for ($i = 0; $i -lt 40; $i++) {
        try {
            Invoke-RestMethod 'http://127.0.0.1:37821/api/health' -TimeoutSec 1 | Out-Null
            $ready = $true
            break
        } catch {
            Start-Sleep -Milliseconds 400
        }
    }
    if (-not $ready) { throw '后端未能在预期时间内启动' }

    Write-Host '后端已就绪：http://127.0.0.1:37821'
    Write-Host '启动 Vite 开发服务器：http://localhost:5173'
    Push-Location "$root\frontend"
    npm run dev
    Pop-Location
} finally {
    if ($backend -and -not $backend.HasExited) {
        Stop-Process -Id $backend.Id -Force -ErrorAction SilentlyContinue
    }
}

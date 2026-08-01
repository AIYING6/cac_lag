# 启动 LAG GUI（CAC Web）
$root = Split-Path -Parent $PSScriptRoot
Set-Location $root

Write-Host "LAG root: $root"
Write-Host "Backend: http://localhost:8000  Frontend: http://localhost:3001"

if (-not (Test-Path "gui/backend/.env")) {
    Copy-Item "gui/backend/.env.example" "gui/backend/.env"
}

Start-Process powershell -ArgumentList "-NoExit", "-Command", "Set-Location '$root/gui/backend'; python main.py"
Start-Sleep -Seconds 2
Start-Process powershell -ArgumentList "-NoExit", "-Command", "Set-Location '$root/gui/frontend'; npm run dev"

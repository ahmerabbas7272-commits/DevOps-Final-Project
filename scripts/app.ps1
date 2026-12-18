# Starts or stops SUSMS. Uses Docker Desktop when it is installed, otherwise Docker inside WSL.
param([ValidateSet('start', 'stop')][string]$Action = 'start', [switch]$Build)
$ErrorActionPreference = 'Stop'
$env:WSL_UTF8 = '1'
$root = Split-Path -Parent $PSScriptRoot
Set-Location $root

$distro = $null
if (-not (Get-Command docker -ErrorAction SilentlyContinue)) {
    $names = @()
    if (Get-Command wsl.exe -ErrorAction SilentlyContinue) {
        $names = @(wsl.exe --list --quiet | ForEach-Object { $_.Trim() } | Where-Object { $_ })
    }
    if (-not $names) {
        Write-Host 'Docker was not found. Install Docker Desktop (README, section 9).' -ForegroundColor Red
        exit 1
    }
    # susms-recovery is the WSL copy that already holds this application and its data.
    $distro = if ($names -contains 'susms-recovery') { 'susms-recovery' } else { $names[0] }
}

function Invoke-Compose {
    if ($distro) { wsl.exe -d $distro --cd $root -- bash scripts/compose.sh @args }
    else { docker compose @args }
}

# WSL shuts down when nothing uses it, which would stop the site. This hidden process keeps it awake.
$awake = "-d $distro --exec sleep infinity"
function Get-KeepAwake {
    Get-CimInstance Win32_Process -Filter "Name='wsl.exe'" | Where-Object { $_.CommandLine -and $_.CommandLine.TrimEnd().EndsWith($awake) }
}

if ($Action -eq 'stop') {
    Invoke-Compose stop
    $code = $LASTEXITCODE
    if ($distro) { Get-KeepAwake | ForEach-Object { Stop-Process -Id $_.ProcessId -Force -ErrorAction SilentlyContinue } }
    if ($code -eq 0) { Write-Host 'SUSMS is stopped. Your data is kept.' -ForegroundColor Green }
    exit $code
}

if (-not (Test-Path '.env')) { & (Join-Path $PSScriptRoot 'setup-env.ps1') }
if ($distro -and -not (Get-KeepAwake)) { Start-Process wsl.exe -ArgumentList $awake -WindowStyle Hidden }

Write-Host 'Starting SUSMS. The first start takes a few minutes.'
$up = @('up', '-d')
if ($Build) { $up += '--build' }
Invoke-Compose @up
if ($LASTEXITCODE -ne 0) {
    Write-Host 'SUSMS could not start. The reason is shown above.' -ForegroundColor Red
    exit 1
}

$port = '3000'
$line = Select-String -Path '.env' -Pattern '^FRONTEND_PORT=(\d+)' | Select-Object -First 1
if ($line) { $port = $line.Matches[0].Groups[1].Value }
$url = "http://localhost:$port"
for ($i = 0; $i -lt 60; $i++) {
    try {
        if ((Invoke-RestMethod "$url/api/health" -TimeoutSec 3).status -eq 'ok') {
            Write-Host "SUSMS is running at $url" -ForegroundColor Green
            Start-Process $url
            exit 0
        }
    } catch { Start-Sleep 1 }
}
Write-Host "The containers started, but $url does not answer." -ForegroundColor Red
exit 1

# Creates .env from .env.example with random passwords. An existing .env is left alone.
$ErrorActionPreference = 'Stop'
$root = Split-Path -Parent $PSScriptRoot
$target = Join-Path $root '.env'

if (Test-Path $target) {
    Write-Host '.env already exists, so nothing was changed.'
    exit 0
}

function New-Secret([int]$Bytes) {
    $buffer = New-Object byte[] $Bytes
    $rng = [System.Security.Cryptography.RandomNumberGenerator]::Create()
    $rng.GetBytes($buffer)
    $rng.Dispose()
    return -join ($buffer | ForEach-Object { $_.ToString('x2') })
}

$content = [System.IO.File]::ReadAllText((Join-Path $root '.env.example'))
$content = $content.Replace('change-me-app-password', (New-Secret 16))
$content = $content.Replace('change-me-root-password', (New-Secret 16))
$content = $content.Replace('change-me-to-a-long-random-value-of-32-plus-characters', (New-Secret 32))
[System.IO.File]::WriteAllText($target, $content)
Write-Host 'Created .env with random secrets.'
